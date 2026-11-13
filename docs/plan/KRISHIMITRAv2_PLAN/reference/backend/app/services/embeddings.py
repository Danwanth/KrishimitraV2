"""Sentence embeddings (Sentence-BERT MiniLM through fastembed/ONNX) with a TF-IDF fallback."""
from functools import lru_cache

import numpy as np

from ..config import get_settings

MIN_SEMANTIC_SCORE = 0.25
MIN_TFIDF_SCORE = 0.05


@lru_cache
def _model():
    if not get_settings().ENABLE_SEMANTIC_SEARCH:
        return None
    try:
        from fastembed import TextEmbedding
        return TextEmbedding(model_name=get_settings().EMBEDDING_MODEL)
    except Exception as e:                       # package missing, no disk space, download blocked
        print("Semantic search disabled, using TF-IDF fallback:", repr(e))
        return None


def semantic_available() -> bool:
    return _model() is not None


def embed(texts: list[str]) -> list[list[float]] | None:
    """Unit-length vectors (384 numbers each for MiniLM-L6), or None when the model is unavailable."""
    model = _model()
    if model is None:
        return None
    vecs = np.array(list(model.embed(texts)), dtype=np.float32)
    vecs /= (np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-12)
    return [[round(float(v), 6) for v in row] for row in vecs]


def cosine_scores(query_vec: list[float], doc_vecs: list[list[float]]) -> np.ndarray:
    q = np.asarray(query_vec, dtype=np.float32)
    m = np.asarray(doc_vecs, dtype=np.float32)
    return (m @ q) / (np.linalg.norm(m, axis=1) * np.linalg.norm(q) + 1e-12)


def tfidf_scores(query: str, docs: list[str]) -> np.ndarray:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    matrix = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2)).fit_transform(docs + [query])
    return cosine_similarity(matrix[-1], matrix[:-1])[0]


def rank(query: str, items: list[dict], text_of, top_n: int = 10) -> tuple[list[dict], str]:
    """items: dicts that may carry an 'embedding' list. text_of(item) -> text used by the TF-IDF fallback.
    Returns (items with a 'score' field, best first, embedding removed), method name."""
    if not items:
        return [], "none"
    qv = embed([query])
    with_vec = [it for it in items if it.get("embedding")]
    if qv is not None and with_vec:
        scores, pool, method, floor = cosine_scores(qv[0], [it["embedding"] for it in with_vec]), with_vec, "sentence-bert", MIN_SEMANTIC_SCORE
    else:
        scores, pool, method, floor = tfidf_scores(query, [text_of(it) for it in items]), items, "tfidf", MIN_TFIDF_SCORE
    ranked = sorted(zip(pool, scores), key=lambda p: -p[1])
    out = [{**{k: v for k, v in it.items() if k != "embedding"}, "score": round(float(sc), 3)}
           for it, sc in ranked if sc >= floor]
    return out[:top_n], method
