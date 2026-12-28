import logging
import math
from typing import Literal

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 1024
BATCH_SIZE = 20
EmbedRole = Literal["query", "passage"]


def cloudflare_embedding_url(account_id: str, model: str) -> str:
    return f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"


def hf_embedding_url(model: str) -> str:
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
    if isinstance(item, list) and item and isinstance(item[0], list) and len(item[0]) == EMBEDDING_DIM:
        pooled = [sum(float(row[i]) for row in item) / len(item) for i in range(EMBEDDING_DIM)]
        return _normalize_vector(pooled)
    return None


async def _embed_cloudflare(inputs: list[str], account_id: str, api_token: str, model: str) -> list[list[float] | None]:
    url = cloudflare_embedding_url(account_id, model)
    out: list[list[float] | None] = [None] * len(inputs)
    async with httpx.AsyncClient(timeout=30.0) as client:
        for start in range(0, len(inputs), BATCH_SIZE):
            chunk = inputs[start : start + BATCH_SIZE]
            res = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_token}", "Content-Type": "application/json"},
                json={"text": chunk},
            )
            if res.status_code != 200:
                logger.warning("Cloudflare embeddings API returned %s: %s", res.status_code, res.text[:220])
                continue
            body = res.json()
            data = (body.get("result") or {}).get("data") if isinstance(body, dict) else None
            if isinstance(data, list):
                for offset, item in enumerate(data):
                    if start + offset < len(out):
                        out[start + offset] = _parse_single_vector(item)
    return out


async def _embed_huggingface(inputs: list[str], token: str, model: str) -> list[list[float] | None]:
    url = hf_embedding_url(model)
    out: list[list[float] | None] = [None] * len(inputs)
    async with httpx.AsyncClient(timeout=25.0) as client:
        res = await client.post(
            url,
            headers={"Authorization": f"Bearer {token}"},
            json={"inputs": inputs},
        )
        if res.status_code != 200:
            logger.warning("HF embeddings API returned %s: %s", res.status_code, res.text[:220])
            return out
        body = res.json()
        if isinstance(body, list):
            if len(inputs) == 1 and body and isinstance(body[0], (int, float)):
                out[0] = _parse_single_vector(body)
                return out
            for idx, item in enumerate(body):
                if idx < len(out):
                    out[idx] = _parse_single_vector(item)
    return out


async def embed_texts(texts: list[str], role: EmbedRole = "passage") -> list[list[float] | None]:
    """Batch 1024-dim multilingual embeddings via Cloudflare Workers AI (@cf/baai/bge-m3).

    Falls back to Hugging Face Inference API if only HF_TOKEN is configured.
    Zero model weights run locally or on Render's 512 MB RAM tier.
    """
    settings = get_settings()
    if not texts or not settings.embeddings_enabled:
        return [None] * len(texts)

    valid_indices = [i for i, t in enumerate(texts) if t and t.strip()]
    results: list[list[float] | None] = [None] * len(texts)
    if not valid_indices:
        return results

    payload_inputs = [_format_input(texts[i], settings.return_embed_model, role) for i in valid_indices]
    try:
        if settings.cloudflare_embeddings_enabled:
            vecs = await _embed_cloudflare(
                payload_inputs,
                settings.cf_account_id.strip(),
                settings.cf_api_token.strip(),
                settings.return_embed_model,
            )
        else:
            vecs = await _embed_huggingface(
                payload_inputs,
                settings.hf_token.strip(),
                settings.return_embed_model,
            )
        for idx, vec in zip(valid_indices, vecs, strict=False):
            results[idx] = vec
        return results
    except Exception as exc:
        logger.warning("Embeddings request failed (%s): %s", settings.embed_provider, exc)
        return results


async def embed_text(text: str, role: EmbedRole = "passage") -> list[float] | None:
    """Embed a single query or passage string into a normalized 1024-dim vector."""
    if not text or not text.strip():
        return None
    vectors = await embed_texts([text], role=role)
    return vectors[0] if vectors else None
