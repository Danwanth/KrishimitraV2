"""Rule-based expert system for Module 1 (no ML, no network)."""
import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
_CROPS = json.loads((DATA_DIR / "crop_requirements.json").read_text(encoding="utf-8"))
_RULES = json.loads((DATA_DIR / "advisory_rules.json").read_text(encoding="utf-8"))["rules"]

CROP_KEYS = [c["key"] for c in _CROPS["crops"]]
SOIL_TYPES = ["laterite", "loamy", "clay", "sandy"]
SEVERITY_ORDER = {"critical": 0, "warning": 1, "info": 2}


def _range_score(value: float, r: dict) -> float:
    """1.0 inside [ideal_min, ideal_max]; falls linearly to 0.0 at min / max."""
    if value < r["min"] or value > r["max"]:
        return 0.0
    if value < r["ideal_min"]:
        return (value - r["min"]) / (r["ideal_min"] - r["min"])
    if value > r["ideal_max"]:
        return (r["max"] - value) / (r["max"] - r["ideal_max"])
    return 1.0


def _soil_score(soil_type: str, soils: dict) -> float:
    if soil_type in soils["preferred"]:
        return 1.0
    if soil_type in soils["tolerated"]:
        return 0.6
    return 0.2


def recommend_crops(soil_type: str, rainfall: float, altitude: float) -> list[dict]:
    """Return crops ranked by match_quality (0-100). Used by POST /api/advisory."""
    w = _CROPS["weights"]
    out = []
    for c in _CROPS["crops"]:
        alt = _range_score(altitude, c["altitude_m"])
        rain = _range_score(rainfall, c["rainfall_mm"])
        soil = _soil_score(soil_type, c["soils"])
        if alt == 0.0 or rain == 0.0:
            continue  # outside the tolerable range: never recommend
        quality = round(100 * (w["altitude"] * alt + w["rainfall"] * rain + w["soil"] * soil))
        if quality < _CROPS["min_match_quality"]:
            continue
        limits = []
        if alt < 1.0:
            limits.append("altitude is outside the ideal %d-%d m band" % (c["altitude_m"]["ideal_min"], c["altitude_m"]["ideal_max"]))
        if rain < 1.0:
            limits.append("rainfall is outside the ideal %d-%d mm band" % (c["rainfall_mm"]["ideal_min"], c["rainfall_mm"]["ideal_max"]))
        if soil < 1.0:
            limits.append("%s soil is not the preferred soil" % soil_type)
        notes = c["notes"]
        if limits:
            notes += " Limiting factors: " + "; ".join(limits) + "."
        out.append({
            "crop": c["crop"],
            "crop_key": c["key"],
            "match_quality": quality,
            "suitability_notes": notes,
            "recommended_varieties": c["recommended_varieties"],
        })
    out.sort(key=lambda x: (-x["match_quality"], x["crop"]))
    return out


def _condition_ok(key: str, expected, ctx: dict) -> bool:
    """Condition keys look like '<ctx_field>_<op>' where op is gte, lte or in."""
    field, _, op = key.rpartition("_")
    actual = ctx.get(field)
    if actual is None:
        return False  # unknown value never fires a rule
    if op == "gte":
        return actual >= expected
    if op == "lte":
        return actual <= expected
    if op == "in":
        return actual in expected
    raise ValueError("Unknown rule operator in key: " + key)


def evaluate_rules(crop_type: str, month: int, ctx: dict) -> list[dict]:
    """Return every rule that fires for this crop, month (1-12) and context.

    ctx keys: rain_1d_mm, rain_3d_mm, rain_7d_mm, tmax_c, tmin_c, humidity_pct,
    wind_kmh, altitude_m, area_ha, risk_level. Missing keys may be omitted or None.
    """
    fired = []
    for rule in _RULES:
        if rule["crop"] not in ("all", crop_type):
            continue
        if rule["months"] and month not in rule["months"]:
            continue
        if all(_condition_ok(k, v, ctx) for k, v in rule["when"].items()):
            fired.append({
                "rule_id": rule["id"],
                "type": rule["type"],
                "severity": rule["severity"],
                "message": rule["message"],
            })
    fired.sort(key=lambda r: (SEVERITY_ORDER[r["severity"]], r["rule_id"]))
    return fired
