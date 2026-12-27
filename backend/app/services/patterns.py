import re
from typing import Any

# EN + TA vocabulary mirrored from src/domain/patterns.ts
_TAMIL: dict[str, re.Pattern[str]] = {
    "scroll": re.compile(r"ஸ்க்ரோல|ரீல்ஸ|இன்ஸ்டா|யூடியூப|ஃபீட"),
    "reply": re.compile(r"பதில(?!ா)|செய்தி|மெசேஜ|அனுப்பி"),
    "work": re.compile(r"வேலை|அலுவலக|சிக்கி|திட்டப்பணி"),
    "friend": re.compile(r"நண்ப|தோழ|குடும்ப|மனைவி|கணவ|அம்மா|அப்பா"),
    "bored": re.compile(r"சலிப்ப|போர் ?அடி|சும்மா"),
    "restless": re.compile(r"அமைதியின்|படபடப்ப"),
    "tense": re.compile(r"இறுக்க|பதற்ற|டென்ஷன"),
    "phone": re.compile(r"ஃபோன|போனை|போனில|போன்(?!ற)|மொபைல|செயலிய?"),
    "interrupt": re.compile(r"குறுக்கிட"),
    "avoid": re.compile(r"தள்ளிப் ?போ|ஒத்தி ?வை"),
    "fear": re.compile(r"பயம்|பயந்|பயமா|கவலை"),
    "urge": re.compile(r"உந்துதல|ஆசை"),
    "talk": re.compile(r"பேசி|பேசு|பேச்ச|உரையாட"),
    "thought": re.compile(r"எண்ணங்க|எண்ணம்|யோசி|சிந்தி|கற்பனை"),
    "anger": re.compile(r"கோப|எரிச்சல"),
    "judge": re.compile(r"ஒப்பிட்ட|ஒப்பிடு|குறை சொ|தீர்ப்ப"),
    "still": re.compile(r"மௌன|நிசப்த"),
    "sit": re.compile(r"தியான"),
}

_VOCAB: list[tuple[str, re.Pattern[str]]] = [
    (tag, re.compile(r"(?:^|[^a-z])(?:" + "|".join(w.replace(" ", r"\s+") for w in words) + r")(?:[^a-z]|$)"))
    for tag, words in [
        ("scroll", ["scroll", "scrolled", "scrolling", "feed", "reels", "reel", "instagram", "tiktok", "youtube", "shorts"]),
        ("reply", ["reply", "replied", "replying", "send", "sent", "message", "messages", "text", "texted"]),
        ("work", ["work", "task", "stuck", "deadline", "project", "report"]),
        ("friend", ["friend", "friends", "partner", "colleague", "family", "someone"]),
        ("bored", ["bored", "boredom", "empty", "nothing"]),
        ("restless", ["restless", "fidget", "fidgety", "agitated", "antsy"]),
        ("tense", ["tense", "tight", "clench", "clenched", "anxious", "anxiety"]),
        ("phone", ["phone", "screen", "app", "apps"]),
        ("interrupt", ["interrupt", "interrupted", "interrupting", "cut off"]),
        ("avoid", ["avoid", "avoided", "avoiding", "procrastinate", "postpone", "delayed"]),
        ("fear", ["fear", "afraid", "worried", "worry"]),
        ("urge", ["urge", "craving", "wanted to", "impulse"]),
        ("talk", ["talking", "talked", "conversation", "conversations", "argument", "argued", "listening", "listened"]),
        ("thought", ["thinking", "overthinking", "daydream", "daydreaming", "imagining", "lost in thought", "thoughts"]),
        ("anger", ["angry", "anger", "irritated", "irritation", "annoyed", "furious"]),
        ("judge", ["judged", "judging", "judgement", "comparing", "compared", "criticised", "criticising"]),
        ("still", ["stillness", "silence", "silent"]),
        ("sit", ["meditation", "meditated", "meditating"]),
    ]
]

LABELS: dict[str, str] = {
    "scroll": "scrolling",
    "reply": "replying",
    "work": "work",
    "friend": "a friend",
    "bored": "boredom",
    "restless": "restlessness",
    "tense": "tension",
    "phone": "the phone",
    "interrupt": "interrupting",
    "avoid": "avoidance",
    "fear": "fear",
    "urge": "an urge",
    "talk": "a conversation",
    "thought": "being in thought",
    "anger": "anger",
    "judge": "judging or comparing",
    "still": "stillness",
    "sit": "meditation",
}

MIN_SUPPORT = 2


def derive_tags(text: str) -> list[str]:
    lower = text.lower()
    found: set[str] = set()
    for tag, pat in _VOCAB:
        ta_pat = _TAMIL.get(tag)
        if (ta_pat and ta_pat.search(lower)) or pat.search(lower):
            found.add(tag)
    return sorted(found)


def _context_tags(e: dict[str, Any]) -> list[str]:
    muted = set(e.get("mutedTags") or [])
    raw = " ".join(str(e.get(k) or "") for k in ("situation", "feeling", "thought", "intention"))
    tags = set(derive_tags(raw)) | set(e.get("tags") or [])
    return [t for t in tags if t not in muted]


def _behaviour_tags(e: dict[str, Any]) -> list[str]:
    muted = set(e.get("mutedTags") or [])
    raw = " ".join(str(e.get(k) or "") for k in ("action", "consequence", "nextPlace"))
    return [t for t in derive_tags(raw) if t not in muted]


def derive_patterns(entries: list[dict[str, Any]], decisions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    recorded = [
        e for e in entries
        if not e.get("deleted") and e.get("kind") != "screen_time" and "dream" not in (e.get("tags") or [])
    ]
    live = [e for e in recorded if not e.get("planned")]
    planned = [e for e in recorded if e.get("planned")]
    decision_by_key = {d["key"]: d for d in decisions}

    pairs: dict[str, tuple[str, str, list[str]]] = {}
    for e in live:
        ctx = _context_tags(e)
        beh = _behaviour_tags(e)
        for c in ctx:
            for b in beh:
                if c == b:
                    continue
                key = f"{c}->{b}"
                if key not in pairs:
                    pairs[key] = (c, b, [])
                pairs[key][2].append(e["id"])

    cards: list[dict[str, Any]] = []
    for key, (c, b, matched_raw) in pairs.items():
        d = decision_by_key.get(key)
        if d and d.get("status") == "rejected":
            continue
        added = [e["id"] for e in live if e["id"] in (d.get("exceptionIds") or [])] if d else []
        matched = [eid for eid in dict.fromkeys(matched_raw) if eid not in added]
        if len(matched) < MIN_SUPPORT:
            continue
        ctx_ids = list(dict.fromkeys([e["id"] for e in live if c in _context_tags(e)] + added))
        wording = (d.get("wording") or "").strip() if d else ""
        sentence = wording or (
            f'In {len(matched)} of the {len(ctx_ids)} moments that mention "{LABELS.get(c, c)}", '
            f'"{LABELS.get(b, b)}" also appears. This is an observation, not a cause.'
        )
        cards.append({
            "key": key,
            "context": c,
            "behaviour": b,
            "contextCount": len(ctx_ids),
            "matchCount": len(matched),
            "exceptionEntryIds": [eid for eid in ctx_ids if eid not in matched],
            "plannedEntryIds": [e["id"] for e in planned if c in _context_tags(e)],
            "exampleEntryIds": matched,
            "status": d.get("status", "suggested") if d else "suggested",
            "firstMoment": d.get("firstMoment") if d else None,
            "reworded": bool(wording),
            "sentence": sentence,
        })

    cards.sort(key=lambda x: (-(x["matchCount"] / max(1, x["contextCount"])), -x["matchCount"]))
    return cards
