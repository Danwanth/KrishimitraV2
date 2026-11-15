"""Content-based scheme recommender: TF-IDF vectors + cosine similarity.

Farmers often type vague or misspelt needs ("need money", "aana destroyed my crop", "insurence").
Before ranking, the query is (1) spell-corrected against the scheme vocabulary and (2) expanded with
need synonyms, including common Malayalam words written in English letters.
"""
import difflib
import re

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

W_TEXT, W_CROP, W_DISTRICT = 0.55, 0.30, 0.15
# When the farmer types a need, what they asked for matters more than their farm profile.
W_TEXT_Q, W_CROP_Q, W_DISTRICT_Q = 0.75, 0.15, 0.10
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

_MONEY = ["subsidy", "financial assistance", "income support", "loan", "compensation"]
_LOAN = ["loan", "credit", "kisan credit card", "interest", "bank"]
_INSURANCE = ["insurance", "crop insurance", "premium", "claim", "compensation"]
_LOSS = ["compensation", "crop loss", "relief", "insurance", "damage"]
_CALAMITY = ["natural calamity", "flood", "landslide", "drought", "weather", "relief", "insurance"]
_WILD = ["wild animal", "wildlife", "elephant", "wild boar", "forest", "compensation"]
_WATER = ["irrigation", "drip", "sprinkler", "water", "pond", "tank", "well"]
_MACHINE = ["machinery", "mechanisation", "machine", "equipment", "tractor"]
_PENSION = ["pension", "old age", "welfare"]
_PLANTING = ["replanting", "planting", "seedlings", "planting material", "rejuvenation", "area expansion"]
_SELL = ["market", "price", "sell", "processing", "value addition"]
_STORE = ["storage", "warehouse", "dryer", "processing", "infrastructure"]

# need word -> scheme terms. Keys are single lower-case words; Malayalam words are transliterated.
NEED_SYNONYMS = {
    "money": _MONEY, "cash": _MONEY, "fund": _MONEY, "funds": _MONEY, "financial": _MONEY, "panam": _MONEY,
    "paisa": _MONEY, "rupees": _MONEY, "help": ["assistance", "support", "subsidy", "compensation"],
    "support": ["assistance", "subsidy"], "sahayam": ["assistance", "subsidy"], "free": ["subsidy", "assistance"],
    "loan": _LOAN, "loans": _LOAN, "borrow": _LOAN, "credit": _LOAN, "vaypa": _LOAN, "kadam": _LOAN + ["debt"],
    "debt": ["debt relief", "loan", "credit"], "repay": ["debt relief", "loan"],
    "insurance": _INSURANCE, "insure": _INSURANCE, "bima": _INSURANCE, "inshurance": _INSURANCE, "claim": _INSURANCE,
    "loss": _LOSS, "lost": _LOSS, "damage": _LOSS, "damaged": _LOSS, "destroyed": _LOSS, "died": _LOSS,
    "dead": _LOSS, "nashtam": _LOSS, "nashtapariharam": _LOSS, "compensation": _LOSS,
    "flood": _CALAMITY, "rain": _CALAMITY, "mazha": _CALAMITY, "landslide": _CALAMITY, "storm": _CALAMITY,
    "wind": _CALAMITY, "drought": _CALAMITY, "calamity": _CALAMITY, "disaster": _CALAMITY, "weather": _CALAMITY,
    "elephant": _WILD, "aana": _WILD, "ana": _WILD, "kaattana": _WILD, "boar": _WILD, "pig": _WILD,
    "pigs": _WILD, "panni": _WILD, "kaattupanni": _WILD, "monkey": _WILD, "kurangu": _WILD, "animal": _WILD,
    "animals": _WILD, "wildlife": _WILD, "deer": _WILD, "peacock": _WILD,
    "water": _WATER, "vellam": _WATER, "irrigation": _WATER, "dry": _WATER, "summer": _WATER, "drip": _WATER,
    "sprinkler": _WATER, "well": _WATER, "pond": _WATER, "nana": _WATER,
    "machine": _MACHINE, "machines": _MACHINE, "tractor": _MACHINE, "tiller": _MACHINE, "yantram": _MACHINE,
    "equipment": _MACHINE, "labour": _MACHINE + ["custom hiring"], "workers": _MACHINE,
    "pension": _PENSION, "old": _PENSION + ["replanting"], "age": _PENSION, "retirement": _PENSION,
    "vardhakya": _PENSION, "elderly": _PENSION,
    "replant": _PLANTING, "replanting": _PLANTING, "plant": _PLANTING, "planting": _PLANTING,
    "saplings": _PLANTING, "seedling": _PLANTING, "seedlings": _PLANTING, "yield": _PLANTING,
    "organic": ["organic", "certification"], "jaiva": ["organic", "certification"], "chemical": ["organic"],
    "solar": ["solar", "pump", "energy"], "electricity": ["solar", "pump", "energy"], "current": ["solar", "energy"],
    "power": ["solar", "energy"], "motor": ["solar", "pump"], "pump": ["solar", "pump", "irrigation"],
    "sell": _SELL, "price": _SELL, "prices": _SELL, "market": _SELL, "vila": _SELL, "chantha": _SELL,
    "business": _SELL + ["enterprise"], "brand": _SELL,
    "storage": _STORE, "warehouse": _STORE, "godown": _STORE, "dryer": _STORE, "drying": _STORE,
    "factory": _STORE, "processing": _STORE,
    "soil": ["soil", "fertiliser", "nutrient"], "mannu": ["soil"], "fertiliser": ["soil", "fertiliser"],
    "fertilizer": ["soil", "fertiliser"], "manure": ["soil", "fertiliser", "organic"], "valam": ["soil", "fertiliser"],
    "accident": ["accident", "insurance", "climber"], "climber": ["climber", "accident", "coconut"],
    "thengu": ["coconut"], "kurumulaku": ["pepper"], "elakka": ["cardamom"], "elam": ["cardamom"],
    "kappi": ["coffee"], "jathikka": ["nutmeg"], "chaya": ["tea"], "thaeyila": ["tea"],
    "vazha": ["banana"], "nellu": ["paddy"], "kappa": ["tapioca"], "maram": ["tree"], "krishi": ["farming"],
}


def _lower_list(values) -> list[str]:
    return [str(v).strip().lower() for v in (values or [])]


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z]+", (text or "").lower())


def scheme_text(s: dict) -> str:
    keywords = " ".join(s.get("keywords") or [])
    parts = [s.get("name"), s.get("description"), s.get("purpose"), s.get("department"), s.get("category"),
             s.get("level"), s.get("benefit"), s.get("eligibility"), keywords, keywords,   # keywords count twice
             " ".join(s.get("crops") or []), " ".join(s.get("districts") or [])]
    return " ".join(p for p in parts if p)


def interpret_query(query: str, schemes: list[dict]) -> dict:
    """Spell-correct query words against the scheme vocabulary and add need synonyms.

    Returns {"text": expanded query text, "corrected": {typo: word}, "added": [terms added]}.
    """
    words = [w for w in _tokens(query) if w not in ENGLISH_STOP_WORDS]
    vocab = {w for s in schemes for w in _tokens(scheme_text(s))} | set(NEED_SYNONYMS)
    corrected, out = {}, []
    for w in words:
        if w not in vocab and len(w) >= 4:
            # same first letter keeps Malayalam words apart, e.g. "vazha" (banana) is not "mazha" (rain)
            match = difflib.get_close_matches(w, [v for v in vocab if v[0] == w[0]], n=1, cutoff=0.75)
            if match:
                corrected[w] = match[0]
                w = match[0]
        out.append(w)
    added = []
    for w in out:
        for term in NEED_SYNONYMS.get(w, []):
            if term not in added and term not in out:
                added.append(term)
    return {"text": " ".join(out + added), "corrected": corrected, "added": added}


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
    expanded = interpret_query(query, schemes)["text"] if (query or "").strip() else ""
    vec = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
    if expanded:
        # Score the typed need on its own (relative to the best match) so farm-profile words cannot drown it.
        matrix = vec.fit_transform(docs + [expanded])
        sims = cosine_similarity(matrix[-1], matrix[:-1])[0]
        best = float(max(sims)) or 1.0
        relevance = [float(s) / best for s in sims]
        weights = (W_TEXT_Q, W_CROP_Q, W_DISTRICT_Q)
    else:
        q = profile_text(profile, "")
        if q.strip():
            matrix = vec.fit_transform(docs + [q])
            sims = cosine_similarity(matrix[-1], matrix[:-1])[0]
        else:
            sims = [0.0] * len(schemes)
        relevance = [float(s) for s in sims]
        weights = (W_TEXT, W_CROP, W_DISTRICT)
    crop = profile.get("crop_type") or ""
    district = profile.get("district") or ""
    w_text, w_crop, w_district = weights
    ranked = []
    for s, sim, rel in zip(schemes, sims, relevance):
        cm, dm = _crop_match(s, crop), _district_match(s, district)
        score = w_text * rel + w_crop * cm + w_district * dm
        reasons = []
        if expanded and rel >= 0.5 and sim > 0:
            reasons.append("Matches what you searched for")
        if cm == 1.0:
            reasons.append("Covers your crop")
        if dm == 1.0:
            reasons.append("Available in your district")
        if not expanded and sim >= 0.15:
            reasons.append("Matches your farm profile")
        if crop and cm == 0.0:
            score *= CROP_MISMATCH_PENALTY
            reasons.append("Meant for other crops")
        ranked.append({**s, "score": round(100 * score, 1), "text_similarity": round(float(sim), 3), "reasons": reasons})
    ranked.sort(key=lambda r: (-r["score"], r.get("id") or 0))
    return ranked[:top_n]
