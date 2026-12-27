import logging
import math
from typing import Literal

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 384
EmbedRole = Literal["query", "passage"]


def embedding_url(model: str) -> str:
    return f"https://router.huggingface.co/hf-inference/models/{model}/pipeline/feature-extraction"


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


def _parse_single_vector(item: object) -> list[float] | None:
    if isinstance(item, list) and len(item) == EMBEDDING_DIM and all(isinstance(x, (int, float)) for x in item):
        return _normalize_vector([float(x) for x in item])
    # Mean-pool 2D token embeddings if returned
    if isinstance(item, list) and item and isinstance(item[0], list) and len(item[0]) == EMBEDDING_DIM:
        pooled = [sum(float(row[i]) for row in item) / len(item) for i in range(EMBEDDING_DIM)]
        return _normalize_vector(pooled)
    return None


async def embed_texts(texts: list[str], role: EmbedRole = "passage") -> list[list[float] | None]:
    """Batch 384-dim multilingual embeddings via Hugging Face Inference API (hf-inference).

    Zero model weights run locally or on Render's 512 MB RAM tier. Returns None per item
    when HF_TOKEN is missing or upstream billing/network fails.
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
    url = embedding_url(settings.return_embed_model)
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            res = await client.post(
                url,
                headers={"Authorization": f"Bearer {token}"},
                json={"inputs": payload_inputs},
            )
            if res.status_code != 200:
                logger.warning("HF embeddings API returned %s: %s", res.status_code, res.text[:220])
                return results
            body = res.json()
            if isinstance(body, list):
                # Single vector case (1 input)
                if len(valid_indices) == 1 and body and isinstance(body[0], (int, float)):
                    results[valid_indices[0]] = _parse_single_vector(body)
                    return results
                for idx, item in zip(valid_indices, body, strict=False):
                    results[idx] = _parse_single_vector(item)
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
