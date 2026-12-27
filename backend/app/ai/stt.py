import httpx

from app.config import get_settings


async def transcribe_audio(
    audio_bytes: bytes,
    filename: str = "voice.m4a",
    content_type: str = "audio/mp4",
    language: str | None = None,
) -> tuple[str, float]:
    """Transcribe speech using xAI Grok Voice Transcribe (POST https://api.x.ai/v1/stt).

    Returns (transcript_text, duration_seconds). Never logs or stores the audio bytes.
    """
    settings = get_settings()
    if not settings.stt_enabled:
        raise RuntimeError("stt_off")

    data: dict[str, str] = {"model": settings.return_stt_model}
    if language in ("en", "ta"):
        data["language"] = language

    async with httpx.AsyncClient(timeout=40.0) as client:
        res = await client.post(
            "https://api.x.ai/v1/stt",
            headers={"Authorization": f"Bearer {settings.xai_api_key}"},
            data=data,
            files={"file": (filename, audio_bytes, content_type)},
        )
        if res.status_code >= 400:
            raise RuntimeError(f"stt_http_{res.status_code}")
        body = res.json()
        text = str(body.get("text") or "").strip()
        duration = float(body.get("duration") or max(1.0, len(audio_bytes) / 8000.0))
        return text, duration
