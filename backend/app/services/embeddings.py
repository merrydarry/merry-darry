"""임베딩 (dim 1024).

- VOYAGE_API_KEY가 있으면 Voyage AI(`voyage-4`)를 HTTP로 호출한다.
- 없으면 순수 파이썬 로컬 폴백: 글자 2·3-gram + 어절을 부호 있는 feature hashing으로 1024차원에 뿌리고 L2 정규화.
  의미 임베딩은 아니지만 한국어 키워드 겹침은 꽤 잘 잡아서 키 없이도 pgvector 검색이 동작한다.
"""
from __future__ import annotations

import json
import logging
import math
import re
import urllib.error
import urllib.request
import zlib
from typing import Literal

from ..config import settings
from ..models import EMBED_DIM

log = logging.getLogger("merrydarry.embeddings")

InputType = Literal["document", "query"]
LOCAL_NAME = "local-hash-v1"
_EMPTY = "(내용 없음)"


def active_embedder() -> str:
    """DB에 저장된 벡터가 어떤 임베더로 만들어졌는지 구분하는 이름."""
    if settings.voyage_api_key:
        return f"voyage:{settings.voyage_model}"
    return LOCAL_NAME


def provider() -> str:
    return "voyage" if settings.voyage_api_key else "local"


# ── 로컬 해싱 임베딩 ─────────────────────────────────────────────────────────

_WS = re.compile(r"\s+")
_PUNCT = re.compile(r"[^\w\s가-힣]", re.UNICODE)


def _features(text: str) -> list[tuple[str, float]]:
    clean = _PUNCT.sub(" ", text.lower())
    tokens = [t for t in _WS.split(clean) if t]
    feats: list[tuple[str, float]] = []
    for tok in tokens:
        feats.append(("w:" + tok, 1.5))
        padded = f"^{tok}$"
        for n, weight in ((2, 1.0), (3, 1.2)):
            for i in range(len(padded) - n + 1):
                feats.append((f"{n}:{padded[i:i + n]}", weight))
    return feats


def local_embed(text: str) -> list[float]:
    vec = [0.0] * EMBED_DIM
    for feat, weight in _features(text or _EMPTY):
        raw = feat.encode("utf-8")
        idx = zlib.crc32(raw) % EMBED_DIM
        sign = 1.0 if zlib.adler32(raw) & 1 else -1.0
        vec[idx] += sign * weight
    # 자주 나오는 gram이 지배하지 않도록 sub-linear 스케일링 후 정규화
    vec = [math.copysign(math.sqrt(abs(v)), v) for v in vec]
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0:
        vec[0] = 1.0
        return vec
    return [v / norm for v in vec]


# ── Voyage AI ───────────────────────────────────────────────────────────────


def _voyage_embed(texts: list[str], input_type: InputType) -> list[list[float]]:
    # voyage-4 계열의 기본 출력 차원이 1024라 output_dimension은 보내지 않는다 (아래에서 차원 검증).
    body = json.dumps({"input": texts, "model": settings.voyage_model, "input_type": input_type}).encode("utf-8")
    req = urllib.request.Request(
        f"{settings.voyage_base_url}/embeddings",
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {settings.voyage_api_key}"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    rows = sorted(payload["data"], key=lambda row: row["index"])
    vectors = [row["embedding"] for row in rows]
    if len(vectors) != len(texts) or any(len(v) != EMBED_DIM for v in vectors):
        raise ValueError("Voyage 응답의 벡터 개수/차원이 예상과 다릅니다")
    return vectors


def embed(texts: list[str], input_type: InputType = "document") -> list[list[float]]:
    texts = [t if (t and t.strip()) else _EMPTY for t in texts]
    if not texts:
        return []
    if settings.voyage_api_key:
        try:
            out: list[list[float]] = []
            for i in range(0, len(texts), 64):
                out.extend(_voyage_embed(texts[i:i + 64], input_type))
            return out
        except (urllib.error.URLError, urllib.error.HTTPError, ValueError, KeyError, TimeoutError) as exc:
            # 같은 컬럼에 다른 공간의 벡터가 섞이지만, 데모가 죽는 것보다는 낫다.
            log.warning("Voyage embedding failed, falling back to local hashing: %s", exc)
    return [local_embed(t) for t in texts]


def embed_documents(texts: list[str]) -> list[list[float]]:
    return embed(texts, "document")


def embed_query(text: str) -> list[float]:
    return embed([text], "query")[0]
