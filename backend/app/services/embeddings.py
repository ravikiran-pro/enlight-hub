import logging
import math
from typing import Literal

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 384
EMBEDDING_URL = "https://router.huggingface.co/v1/embeddings"
EmbedRole = Literal["query", "passage"]


def _normalize_vector(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    if norm == 0:
        return vec
    return [x / norm for x in vec]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _format_input(text: str, model: str, role: EmbedRole) -> str:
    clipped = " ".join(text.split())[:2000]
    if "e5" in model.lower():
        return f"{role}: {clipped}"
    return clipped


async def embed_texts(texts: list[str], role: EmbedRole = "passage") -> list[list[float] | None]:
    """Batch 384-dim multilingual embeddings via Hugging Face Inference Providers router.

    Uses https://router.huggingface.co/v1/embeddings (OpenAI-compatible) so zero model
    weights run locally or on Render's 512 MB RAM tier. Returns None per item when
    HF_TOKEN is missing or the upstream call fails.
    """
    settings = get_settings()
    token = settings.hf_token.strip()
    if not texts or not token:
        return [None] * len(texts)

    valid_indices = [i for i, t in enumerate(texts) if t and t.strip()]
    results: list[list[float] | None] = [None] * len(texts)
    if not valid_indices:
        return results

    payload_inputs = [_format_input(texts[i], settings.return_embed_model, role) for i in valid_indices]
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                EMBEDDING_URL,
                headers={"Authorization": f"Bearer {token}"},
                json={"model": settings.return_embed_model, "input": payload_inputs},
            )
            if res.status_code != 200:
                logger.warning("HF embeddings API returned %s: %s", res.status_code, res.text[:200])
                return results
            body = res.json()
            data = body.get("data") if isinstance(body, dict) else None
            if not isinstance(data, list):
                return results
            for pos, item in enumerate(sorted(data, key=lambda x: x.get("index", 0))):
                if pos >= len(valid_indices):
                    break
                vec = item.get("embedding")
                if isinstance(vec, list) and len(vec) == EMBEDDING_DIM:
                    results[valid_indices[pos]] = _normalize_vector([float(x) for x in vec])
            return results
    except Exception as exc:
        logger.warning("HF embeddings request failed: %s", exc)
        return results


async def embed_text(text: str, role: EmbedRole = "passage") -> list[float] | None:
    """Embed a single query or passage string into a normalized 384-dim vector."""
    if not text or not text.strip():
        return None
    vectors = await embed_texts([text], role=role)
    return vectors[0] if vectors else None
