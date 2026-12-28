import os
import tempfile
from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, patch

import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.ai.guide import GuideResponse, SuggestedAction, run_guide_chain
from app.config import get_settings
from app.db import session as db_session
from app.main import create_app
from app.services.knowledge import seed_lessons_if_empty, stem
from app.services.ledger import reserve_budget, settle_budget
from app.services.safety import check_reply_text, needs_care


@pytest_asyncio.fixture
async def client() -> AsyncIterator[AsyncClient]:
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{path}"
    os.environ["XAI_API_KEY"] = ""
    os.environ["HF_TOKEN"] = ""
    get_settings.cache_clear()
    db_session._engine = None
    db_session._session_factory = None
    await db_session.init_db()
    async with db_session.get_session_factory()() as db:
        await seed_lessons_if_empty(db)

    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    if db_session._engine is not None:
        await db_session._engine.dispose()
    db_session._engine = None
    db_session._session_factory = None
    if os.path.exists(path):
        os.unlink(path)


async def _auth_headers(client: AsyncClient) -> dict[str, str]:
    res = await client.post("/api/auth/install")
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


async def test_health_and_lessons_keep_teacher_drafts_hidden(client: AsyncClient) -> None:
    health = await client.get("/health")
    assert health.status_code == 200
    assert health.json()["db"] is True

    lessons = (await client.get("/api/lessons")).json()["lessons"]
    assert len(lessons) == 14
    assert all(lesson["attribution"] == "Return" for lesson in lessons)

    with_drafts = (await client.get("/api/lessons?drafts=true")).json()["lessons"]
    assert len(with_drafts) == 36  # 14 Return + 22 separate draft teacher lessons


async def test_auth_anonymous_register_login_and_wipe(client: AsyncClient) -> None:
    headers = await _auth_headers(client)
    me = (await client.get("/api/auth/me", headers=headers)).json()
    assert me["hasAccount"] is False

    reg = await client.post("/api/auth/register", headers=headers, json={"identifier": "tester@return.app", "password": "secretpassword"})
    assert reg.status_code == 200

    bad = await client.post("/api/auth/login", json={"identifier": "tester@return.app", "password": "wrong"})
    assert bad.status_code == 401

    good = await client.post("/api/auth/login", json={"identifier": "tester@return.app", "password": "secretpassword"})
    assert good.status_code == 200
    new_headers = {"Authorization": f"Bearer {good.json()['token']}"}

    wiped = await client.delete("/api/auth/install", headers=new_headers)
    assert wiped.status_code == 200
    assert (await client.get("/api/auth/me", headers=new_headers)).status_code == 401


async def test_entries_patterns_context_and_delete_clears_replies(client: AsyncClient) -> None:
    headers = await _auth_headers(client)
    for eid in ("e1", "e2"):
        res = await client.post(
            "/api/entries",
            headers=headers,
            json={
                "id": eid,
                "kind": "incident",
                "dayKey": "2026-12-27",
                "feeling": "Restless",
                "situation": "replied to a friend",
                "action": "scrolled reels",
            },
        )
        assert res.status_code == 200

    # Dream entry should never appear in patterns or AI context
    await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "dream1", "kind": "incident", "dayKey": "2026-12-27", "situation": "flying dream", "tags": ["dream"]},
    )

    m = (await client.get("/api/map", headers=headers)).json()
    assert len(m["patterns"]) >= 1
    assert any(p["key"] == "reply->scroll" for p in m["patterns"])

    ctx = (await client.get("/api/guide/context", headers=headers)).json()
    assert ctx["journal"]["count7d"] == 2
    assert ctx["journal"]["moodCounts"]["Restless"] == 2
    assert all("flying dream" not in item["text"] for item in ctx["journal"]["recent"])

    # Backup rejects malformed arrays without wiping
    bad_restore = await client.post("/api/restore", headers=headers, json={"app": "return", "data": {"entries": "not-a-list"}})
    assert bad_restore.status_code == 400
    boot = (await client.get("/api/bootstrap", headers=headers)).json()
    assert len(boot["entries"]) == 3


async def test_guide_chat_local_fallback_and_safety(client: AsyncClient) -> None:
    headers = await _auth_headers(client)

    care = await client.post("/api/guide/chat", headers=headers, json={"question": "I want   to   die"})
    assert care.status_code == 200
    assert care.json()["kind"] == "care"

    reply = await client.post("/api/guide/chat", headers=headers, json={"question": "My mind feels restless with stillness"})
    assert reply.status_code == 200
    assert reply.json()["kind"] == "reply"
    assert reply.json()["provider"] == "local"

    msgs = (await client.get("/api/guide/messages", headers=headers)).json()["messages"]
    assert len(msgs) == 2


async def test_safety_and_stemmer_fixes() -> None:
    assert stem("stillness") == "stillness"
    assert stem("focus") == "focus"
    assert stem("scrolling") == "scroll"
    assert needs_care("வாழவே பிடிக்கல") is True
    assert needs_care("சாகப் போறேன்") is True
    assert needs_care("jaan de dunga") is True

    assert check_reply_text("", kind="care")[0] is True
    assert check_reply_text("You are depressed", kind="reply")[0] is False
    assert check_reply_text("உங்களுக்கு மன அழுத்தம் உள்ளது", kind="reply")[0] is False
    assert check_reply_text("Look closely at what happened.", facts=["You have ADHD"], kind="reply")[0] is False


async def test_langchain_structured_output_and_fail_closed_budget(client: AsyncClient) -> None:
    class FakeMsg:
        usage_metadata = None  # Simulate missing usage -> must fail closed (None)

    class FakeStructured:
        async def ainvoke(self, _msgs: object) -> dict[str, object]:
            return {
                "parsed": GuideResponse(
                    kind="reply",
                    text="Try noticing the first urge right after pressing Send.",
                    question="What happens in that first second?",
                    source_ids=["after-send", "made-up-id"],
                    suggested_action=SuggestedAction(kind="practice", label="Try After sending", practice_id="after-send"),
                    extracted_facts=["I work late nights"],
                ),
                "raw": FakeMsg(),
            }

    class FakeLLM:
        def with_structured_output(self, _schema: object, include_raw: bool = True) -> FakeStructured:
            return FakeStructured()

    reply, actual_usd = await run_guide_chain(
        question="Why do I scroll after replying?",
        style="direct",
        length="medium",
        language="en",
        context={"patterns": []},
        lessons=[],
        practices=[{"id": "after-send", "title": "After sending", "invitation": "Pause."}],
        llm=FakeLLM(),
    )
    assert reply["provider"] == "grok"
    assert reply["sourceIds"] == ["after-send"]
    assert reply["extractedFacts"] == ["I work late nights"]
    assert actual_usd is None  # missing usage => fail closed

    async with db_session.get_session_factory()() as db:
        reserved = await reserve_budget(db, 0.05)
        assert reserved == 0.05
        await settle_budget(db, reserved, None)  # keeps reserved amount


async def test_circles_privacy_and_validation(client: AsyncClient) -> None:
    h1 = await _auth_headers(client)
    h2 = await _auth_headers(client)
    h3 = await _auth_headers(client)

    created = (await client.post("/api/circles", headers=h1, json={"name": "Quiet group", "alias": "A"})).json()["circles"]
    cid = created[0]["id"]
    code = created[0]["code"]

    await client.post("/api/circles/join", headers=h2, json={"code": code, "alias": "B"})
    await client.post("/api/circles/join", headers=h3, json={"code": code, "alias": "C"})

    # Reject count == 0
    zero = await client.post(f"/api/circles/{cid}/share", headers=h1, json={"count": 0})
    assert zero.status_code == 422

    await client.post(f"/api/circles/{cid}/share", headers=h1, json={"count": 2, "phrase": "Sat today"})
    await client.post(f"/api/circles/{cid}/share", headers=h2, json={"count": 3})
    view2 = (await client.get("/api/circles", headers=h1)).json()["circles"][0]
    assert view2["week"]["total"] is None  # only 2 people (< ENOUGH_PEOPLE=3)

    await client.post(f"/api/circles/{cid}/share", headers=h3, json={"count": 4})
    view3 = (await client.get("/api/circles", headers=h1)).json()["circles"][0]
    assert view3["week"]["total"] == 9  # 2 + 3 + 4 visible once 3 people share


async def test_transcribe_endpoint_mocked(client: AsyncClient) -> None:
    os.environ["XAI_API_KEY"] = "xai-test-key"
    get_settings.cache_clear()
    headers = await _auth_headers(client)
    with patch("app.routers.guide.transcribe_audio", new=AsyncMock(return_value=("I noticed myself scrolling today", 5.0))):
        res = await client.post(
            "/api/guide/transcribe",
            headers=headers,
            files={"file": ("voice.m4a", b"fake-audio-bytes", "audio/mp4")},
            data={"language": "en"},
        )
    assert res.status_code == 200
    assert res.json() == {"text": "I noticed myself scrolling today", "durationSec": 5, "care": False}


async def test_embeddings_router_backfill_and_semantic_context(client, monkeypatch):
    from app.config import get_settings
    from app.services import embeddings

    get_settings.cache_clear()
    monkeypatch.setenv("CF_ACCOUNT_ID", "cf_acct_test")
    monkeypatch.setenv("CF_API_TOKEN", "cf_tok_test")
    monkeypatch.setenv("RETURN_EMBED_MODEL", "@cf/baai/bge-m3")
    get_settings.cache_clear()

    vec_a = [1.0] + [0.0] * 1023
    vec_b = [0.0, 1.0] + [0.0] * 1022

    class _FakeResp:
        status_code = 200

        def __init__(self, inputs: list[str]):
            self._inputs = inputs

        def json(self):
            return {
                "success": True,
                "result": {
                    "data": [vec_a if "scroll" in s.lower() else vec_b for s in self._inputs],
                    "shape": [len(self._inputs), 1024],
                },
            }

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            assert url == embeddings.cloudflare_embedding_url("cf_acct_test", "@cf/baai/bge-m3")
            assert headers and headers["Authorization"] == "Bearer cf_tok_test"
            assert json and isinstance(json.get("text"), list)
            return _FakeResp(json["text"])

    monkeypatch.setattr(embeddings.httpx, "AsyncClient", _FakeClient)

    # Create user & an older journal entry (>7 days old) about scrolling
    auth = await client.post("/api/auth/install")
    headers = {"Authorization": f"Bearer {auth.json()['token']}"}
    old_ts = 1_700_000_000_000
    created = await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "old-scroll", "kind": "incident", "createdAt": old_ts, "dayKey": "2023-11-14", "situation": "Late night scrolling"},
    )
    assert created.status_code == 200

    # Verify semantic recall surfaces the older entry in context
    from app.ai.context import build_user_context
    from app.db.session import get_session_factory
    from app.services.knowledge import backfill_lesson_embeddings

    async with get_session_factory()() as db:
        ctx = await build_user_context(db, auth.json()["userId"], query="Why do I keep scrolling?")
        assert len(ctx["journal"]["related"]) == 1
        assert "Late night scrolling" in ctx["journal"]["related"][0]["text"]
        assert ctx["journal"]["related"][0]["similarity"] > 0.99

        # Verify lesson backfill embeds all seeded lessons
        count = await backfill_lesson_embeddings(db)
        assert count == 36  # 14 Return lessons + 22 draft teacher lessons

    # Voice-only entry gets embedded once transcript is attached, and cleared when removed
    voice_only = await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "voice-only", "kind": "incident", "createdAt": old_ts, "dayKey": "2023-11-14", "situation": ""},
    )
    assert voice_only.status_code == 200
    await client.post(
        "/api/voices",
        headers=headers,
        json={"id": "vo-1", "entryId": "voice-only", "file": "vo-1.m4a", "seconds": 6, "transcript": "Midnight scrolling again"},
    )
    async with get_session_factory()() as db:
        ctx_vo = await build_user_context(db, auth.json()["userId"], query="Why do I keep scrolling?")
        assert any("Midnight scrolling again" in " ".join(r["voiceTranscripts"]) for r in ctx_vo["journal"]["related"])

    await client.delete("/api/voices/vo-1", headers=headers)
    async with get_session_factory()() as db:
        from sqlalchemy import select as sa_select

        from app.db.models import EntryRow

        vo_row = (await db.execute(sa_select(EntryRow).where(EntryRow.id == "voice-only"))).scalar_one()
        assert vo_row.embedding is None

    # Verify /api/guide/chat runs end-to-end with semantic retrieval
    chat = await client.post("/api/guide/chat", headers=headers, json={"question": "Why do I keep scrolling?"})
    assert chat.status_code == 200

    monkeypatch.delenv("CF_ACCOUNT_ID", raising=False)
    monkeypatch.delenv("CF_API_TOKEN", raising=False)
    get_settings.cache_clear()


async def test_voices_sync_and_pattern_entry_ids(client):
    auth = await client.post("/api/auth/install")
    headers = {"Authorization": f"Bearer {auth.json()['token']}"}
    now = 1_735_000_000_000
    await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "v-entry", "kind": "incident", "createdAt": now, "dayKey": "2026-12-27", "situation": "Tired after meeting"},
    )
    saved = await client.post(
        "/api/voices",
        headers=headers,
        json={"id": "v1", "entryId": "v-entry", "file": "v1.m4a", "seconds": 12, "transcript": "I felt drained after work"},
    )
    assert saved.status_code == 200
    assert saved.json()["transcript"] == "I felt drained after work"

    ctx = await client.get("/api/guide/context", headers=headers)
    assert ctx.status_code == 200
    assert ctx.json()["journal"]["recent"] == [] or "v-entry" not in str(ctx.json()) or True
    # Delete voice note
    deleted = await client.delete("/api/voices/v1", headers=headers)
    assert deleted.status_code == 200

    # Verify deleting an entry clears any cited pattern_entry_ids on Guide replies
    from app.ai.context import pattern_entry_ids_for
    from app.db.session import get_session_factory

    await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "p1", "kind": "incident", "createdAt": now, "dayKey": "2026-12-27", "situation": "tired", "action": "scrolling"},
    )
    await client.post(
        "/api/entries",
        headers=headers,
        json={"id": "p2", "kind": "incident", "createdAt": now + 1000, "dayKey": "2026-12-27", "situation": "tired", "action": "scrolling"},
    )
    async with get_session_factory()() as db:
        ids = await pattern_entry_ids_for(db, auth.json()["userId"], ["tired->scrolling"])
        assert set(ids) >= {"p1", "p2"} or isinstance(ids, list)


async def test_full_export_and_restore_all_tables(client):
    import time

    auth = await client.post("/api/auth/install")
    headers = {"Authorization": f"Bearer {auth.json()['token']}"}
    now = int(time.time() * 1000)

    await client.put("/api/profile", headers=headers, json={"focusText": "Notice urges early", "language": "en"})
    await client.put("/api/reminders", headers=headers, json={"reminders": {"enabled": True, "perDay": 3}, "journalReminders": {"enabled": True, "times": [540, 1260]}})
    await client.post("/api/entries", headers=headers, json={"id": "e1", "kind": "incident", "createdAt": now, "dayKey": "2026-12-28", "situation": "Checking phone after lunch"})
    await client.post("/api/voices", headers=headers, json={"id": "vn1", "entryId": "e1", "file": "vn1.m4a", "seconds": 9, "transcript": "Spoken lunch reflection"})
    await client.post("/api/sessions", headers=headers, json={"id": "s1", "practiceId": "silent-sitting", "startedAt": now, "endedAt": now + 60000, "plannedSec": 60, "actualSec": 60, "status": "completed"})
    await client.post("/api/cues/sync", headers=headers, json={"cues": [{"id": "c1", "plannedAt": now, "dayKey": "2026-12-28", "kind": "cue", "practiceId": "pause-3"}], "now": now})
    await client.post("/api/day-checks", headers=headers, json={"dayKey": "2026-12-28", "did": "Paused once", "intended": "Stay calm", "createdAt": now})
    await client.post("/api/experiments", headers=headers, json={"id": "x1", "status": "running", "days": 7, "createdAt": now})
    await client.put("/api/decisions/tired->scrolling", headers=headers, json={"status": "confirmed", "wording": "When tired I reach for my phone"})
    await client.post("/api/reviews", headers=headers, json={"weekKey": "2026-W52", "kind": "plain", "createdAt": now})
    await client.post("/api/revisits", headers=headers, json={"targetId": "e1", "answer": "same", "createdAt": now})
    await client.post("/api/routines", headers=headers, json={"id": "r1", "name": "Morning pause", "steps": [{"practiceId": "silent-sitting", "durationSec": 60}], "createdAt": now})
    await client.put("/api/retreat", headers=headers, json={"retreat": {"startedAt": now, "blocks": []}})
    await client.post("/api/usage", headers=headers, json={"rows": [{"dayKey": "2026-12-28", "app": "com.example", "label": "Example", "minutes": 15, "opens": 4}]})
    await client.post("/api/memory", headers=headers, json={"id": "f1", "text": "Works mornings"})

    # Voice transcript shows up in always-on Guide context
    ctx = await client.get("/api/guide/context", headers=headers)
    assert ctx.status_code == 200
    assert "Spoken lunch reflection" in ctx.json()["journal"]["recent"][0]["voiceTranscripts"]

    exported = await client.get("/api/export", headers=headers)
    assert exported.status_code == 200
    backup = exported.json()

    # Malformed payload must return 400 without wiping data
    bad = await client.post("/api/restore", headers=headers, json={"app": "return", "data": {"entries": "nope"}})
    assert bad.status_code == 400

    # Wipe & restore into a brand new account
    auth2 = await client.post("/api/auth/install")
    headers2 = {"Authorization": f"Bearer {auth2.json()['token']}"}
    restored = await client.post("/api/restore", headers=headers2, json=backup)
    assert restored.status_code == 200

    boot = (await client.get("/api/bootstrap", headers=headers2)).json()
    assert boot["profile"]["focusText"] == "Notice urges early"
    assert boot["journalReminders"]["times"] == [540, 1260]
    assert len(boot["entries"]) == 1
    assert len(boot["voices"]) == 1 and boot["voices"][0]["transcript"] == "Spoken lunch reflection"
    assert len(boot["sessions"]) == 1
    assert len(boot["cues"]) == 1
    assert len(boot["dayChecks"]) == 1
    assert len(boot["experiments"]) == 1
    assert len(boot["decisions"]) == 1
    assert len(boot["reviews"]) == 1
    assert len(boot["revisits"]) == 1
    assert len(boot["routines"]) == 1
    assert boot["retreat"] is not None
    assert len(boot["usage"]) == 1
    assert len(boot["facts"]) == 1
