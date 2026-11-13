"""Content-based scheme recommender: TF-IDF vectors + cosine similarity."""
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

W_TEXT, W_CROP, W_DISTRICT = 0.55, 0.30, 0.15
CROP_MISMATCH_PENALTY = 0.3
ALL_DISTRICTS = "all districts of kerala"
CROP_ALIASES = {
    "rubber": ["rubber"],
    "pepper": ["pepper", "black pepper"],
    "cardamom": ["cardamom"],
    "coffee": ["coffee"],
    "tea": ["tea"],
    "nutmeg": ["nutmeg"],
    "coconut": ["coconut"],
}


def _lower_list(values) -> list[str]:
    return [str(v).strip().lower() for v in (values or [])]


def scheme_text(s: dict) -> str:
    parts = [s.get("name"), s.get("description"), s.get("department"), s.get("category"),
             s.get("benefit"), s.get("eligibility"),
             " ".join(s.get("crops") or []), " ".join(s.get("districts") or [])]
    return " ".join(p for p in parts if p)


def profile_text(profile: dict, query: str) -> str:
    crop = profile.get("crop_type") or ""
    words = [query or ""]
    words += CROP_ALIASES.get(crop, [crop]) * 2          # repeat crop terms to weight them
    words += [profile.get("district") or "", profile.get("farmer_category") or ""]
    area = profile.get("area_ha")
    if area is not None:
        words.append("marginal farmer small holding" if area < 1 else
                     "small farmer small holding" if area <= 2 else "grower plantation estate")
    return " ".join(w for w in words if w)


def _crop_match(scheme: dict, crop: str) -> float:
    crops = _lower_list(scheme.get("crops"))
    if not crops or "all crops" in crops:
        return 0.5
    if not crop:
        return 0.5
    return 1.0 if any(a in crops for a in CROP_ALIASES.get(crop, [crop])) else 0.0


def _district_match(scheme: dict, district: str) -> float:
    districts = _lower_list(scheme.get("districts"))
    if not districts or not district:
        return 0.5
    return 1.0 if (district.lower() in districts or ALL_DISTRICTS in districts) else 0.0


def rank_schemes(schemes: list[dict], profile: dict, query: str = "", top_n: int = 10) -> list[dict]:
    """profile keys: crop_type, district, farmer_category, area_ha (all optional)."""
    if not schemes:
        return []
    docs = [scheme_text(s) for s in schemes]
    q = profile_text(profile, query)
    if q.strip():
        vec = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
        matrix = vec.fit_transform(docs + [q])
        sims = cosine_similarity(matrix[-1], matrix[:-1])[0]
    else:
        sims = [0.0] * len(schemes)
    crop = profile.get("crop_type") or ""
    district = profile.get("district") or ""
    ranked = []
    for s, sim in zip(schemes, sims):
        cm, dm = _crop_match(s, crop), _district_match(s, district)
        score = W_TEXT * float(sim) + W_CROP * cm + W_DISTRICT * dm
        reasons = []
        if cm == 1.0:
            reasons.append("Covers your crop")
        if dm == 1.0:
            reasons.append("Available in your district")
        if sim >= 0.15:
            reasons.append("Matches your search and profile text")
        if crop and cm == 0.0:
            score *= CROP_MISMATCH_PENALTY
            reasons.append("Meant for other crops")
        ranked.append({**s, "score": round(100 * score, 1), "text_similarity": round(float(sim), 3), "reasons": reasons})
    ranked.sort(key=lambda r: (-r["score"], r.get("id") or 0))
    return ranked[:top_n]
