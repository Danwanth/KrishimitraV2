# KrishiMitra v2 Build Plan: 06 Module 1, Plantation Intelligence (Phase 5)

Read `00-overview.md` first. Steps up to W-07 must be done. This file delivers: the missing `POST /api/advisory` (crop recommendation), the per-farm rule-based advisory adjusted by live weather, the scheme recommender (`GET /api/schemes/recommend`), scheme administration, and the periodic scheme refresh. Treatment advice for diseases comes from `disease_catalog` and is wired in `07-module3-monitoring.md`.

## 1. Design

### 1.1 Two advisory functions

| Function | Endpoint | Input | Output |
|---|---|---|---|
| Crop suitability ("what should I plant here?") | `POST /api/advisory` | soil type, annual rainfall, altitude | crops ranked by `match_quality` 0 to 100. Keeps the exact response shape the existing `AdvisoryResults.jsx` expects. |
| Farm advisory ("what should I do on my farm now?") | `GET /api/farms/{farm_id}/advisory` | the farm (crop, altitude, area), the month, the live weather context, the risk level | list of rule messages with severity; stored in `advisories` |

### 1.2 Crop suitability scoring

Data file `crop_requirements.json` gives, per crop, a tolerable range (`min`, `max`) and an ideal range (`ideal_min`, `ideal_max`) for altitude and annual rainfall, plus preferred and tolerated soils.

```
range_score(v) = 0                                     if v < min or v > max
               = (v - min) / (ideal_min - min)         if v < ideal_min
               = (max - v) / (max - ideal_max)         if v > ideal_max
               = 1                                     otherwise
soil_score     = 1.0 preferred, 0.6 tolerated, 0.2 any other soil
match_quality  = round(100 * (0.40 * altitude_score + 0.35 * rainfall_score + 0.25 * soil_score))
```
A crop is left out when altitude or rainfall is outside the tolerable range, or when `match_quality` is below 40. Results are sorted by `match_quality` descending.

### 1.3 Rule base format (`advisory_rules.json`)

```json
{"id": "PEP-02", "crop": "pepper", "type": "weather", "months": [],
 "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "..."}
```

| Field | Meaning |
|---|---|
| `id` | unique, `<CROP 3 letters>-<number>`; `GEN-` for rules that apply to every crop |
| `crop` | one crop key, or `"all"` |
| `type` | `crop_care` (calendar work) or `weather` (triggered by conditions) |
| `months` | list of month numbers 1 to 12 when the rule may fire; empty list = any month |
| `when` | conditions that must **all** be true; empty object = no condition |
| `severity` | `info`, `warning`, `critical` |
| `message` | the text shown to the farmer |

Condition keys are `<context field>_<operator>`. Operators: `gte` (value is at least), `lte` (value is at most), `in` (value is one of a list). Context fields:

| Field | Source |
|---|---|
| `rain_1d_mm` | largest one-day rain in the next 3 days |
| `rain_3d_mm` | rain in the next 3 days |
| `rain_7d_mm` | rain in the next 7 days |
| `tmax_c`, `tmin_c` | highest maximum and lowest minimum in the next 3 days |
| `humidity_pct` | mean humidity of the next 3 days |
| `wind_kmh` | highest wind in the next 3 days |
| `altitude_m`, `area_ha` | the farm |
| `risk_level` | result of the risk engine |

A condition on a field that is unknown (for example weather is unavailable) is false, so weather rules stay silent and calendar rules still fire. The file ships with 30 rules: 5 general and 3 or 4 for each of the 7 crops.

To add a rule later: append one object to `rules`, keep the `id` unique, use only the fields and operators above. No code change is needed.

**HUMAN TASK H-05:** the rule messages and the crop requirement numbers are a draft from general agronomy knowledge. A team member must check them against the KAU Package of Practices and the commodity boards (the deck names these as the rule source) and correct the JSON before the evaluation.

### 1.4 Scheme recommender (content-based filtering + cosine similarity)

1. **Scheme document** = name + description + department + category + benefit + eligibility + crops + districts, joined as one text.
2. **Farmer profile text** = the search query + the farm's crop words twice (for example `pepper black pepper pepper black pepper`) + district + farmer category + a size phrase (`marginal farmer small holding` below 1 ha, `small farmer small holding` up to 2 ha, else `grower plantation estate`).
3. Both are turned into TF-IDF vectors (`TfidfVectorizer`, lower-case, English stop words, 1- and 2-word terms, sublinear term frequency). `text_similarity` = cosine similarity between the profile vector and each scheme vector.
4. Structured matches: `crop_match` = 1 if the scheme lists the farm's crop, 0.5 if the scheme lists no crop or `All crops` or no farm is given, else 0. `district_match` = 1 if the scheme lists the district or `All districts of Kerala`, 0.5 if the scheme lists no district or no district is known, else 0.
5. `score = 100 * (0.55 * text_similarity + 0.30 * crop_match + 0.15 * district_match)`. If a farm crop is given and `crop_match` is 0 the score is multiplied by 0.3.
6. Sort by score descending, return the top `top_n` with `score`, `text_similarity` and human-readable `reasons`.

### 1.5 Keeping schemes current (deck mitigation "admin-updatable database with periodic refresh")

- Officers and admins create, edit and deactivate schemes in the app (`POST/PATCH/DELETE /api/schemes/...`, page `/app/officer/schemes`). Every edit sets `last_verified` to today.
- The weekly job `scheme_sync` (already in `alert_jobs.py`) opens each active scheme's `source_url`. A page that answers sets `link_status = "ok"` and `last_verified` to today. A page that fails sets `link_status = "broken"` and notifies admins once per week.
- The job does **not** scrape scheme text from government sites (assumption A4): page layouts differ and change, and wrong benefit amounts would be worse than old ones. A human edits the content.

---

## 2. Steps

### Step A-01: Crop data, rule base and the rule engine

- **Files (NEW):** `backend/app/data/crop_requirements.json`, `backend/app/data/advisory_rules.json`, `backend/app/services/advisory_engine.py`, `backend/tests/test_advisory_engine.py`.
- **Do:** create `backend/app/data/crop_requirements.json`:

```json
{
  "weights": {"altitude": 0.40, "rainfall": 0.35, "soil": 0.25},
  "min_match_quality": 40,
  "crops": [
    {"key": "rubber", "crop": "Rubber",
     "altitude_m": {"min": 0, "ideal_min": 0, "ideal_max": 450, "max": 700},
     "rainfall_mm": {"min": 1500, "ideal_min": 2000, "ideal_max": 4000, "max": 5000},
     "soils": {"preferred": ["laterite", "loamy"], "tolerated": ["clay"]},
     "recommended_varieties": ["RRII 105", "RRII 414", "RRII 430"],
     "notes": "Low-elevation crop of the midlands and foothills; needs well-drained soil and evenly spread rain."},
    {"key": "pepper", "crop": "Black Pepper",
     "altitude_m": {"min": 0, "ideal_min": 0, "ideal_max": 1200, "max": 1500},
     "rainfall_mm": {"min": 1250, "ideal_min": 2000, "ideal_max": 3000, "max": 4500},
     "soils": {"preferred": ["laterite", "loamy"], "tolerated": ["clay"]},
     "recommended_varieties": ["Panniyur 1", "Panniyur 5", "Karimunda", "IISR Thevam"],
     "notes": "Grows from sea level to the high ranges; needs live standards for support and good drainage to avoid foot rot."},
    {"key": "cardamom", "crop": "Cardamom",
     "altitude_m": {"min": 500, "ideal_min": 600, "ideal_max": 1500, "max": 1800},
     "rainfall_mm": {"min": 1500, "ideal_min": 2000, "ideal_max": 4000, "max": 5000},
     "soils": {"preferred": ["loamy"], "tolerated": ["laterite", "clay"]},
     "recommended_varieties": ["Njallani Green Gold", "ICRI 1", "ICRI 2", "PV 1"],
     "notes": "High-range shade crop; needs forest loam rich in humus, 40-60% shade and no waterlogging."},
    {"key": "coffee", "crop": "Coffee",
     "altitude_m": {"min": 400, "ideal_min": 500, "ideal_max": 1500, "max": 1800},
     "rainfall_mm": {"min": 1000, "ideal_min": 1500, "ideal_max": 2500, "max": 3500},
     "soils": {"preferred": ["loamy", "laterite"], "tolerated": ["clay"]},
     "recommended_varieties": ["Robusta CxR (500-1000 m)", "Robusta S.274 (500-1000 m)", "Arabica Chandragiri (above 1000 m)", "Arabica Selection 9 (above 1000 m)"],
     "notes": "Robusta suits 500-1000 m, Arabica suits 1000-1500 m; needs two-tier shade and blossom showers in February-April."},
    {"key": "tea", "crop": "Tea",
     "altitude_m": {"min": 600, "ideal_min": 1000, "ideal_max": 2200, "max": 2500},
     "rainfall_mm": {"min": 1250, "ideal_min": 1500, "ideal_max": 4000, "max": 5500},
     "soils": {"preferred": ["loamy"], "tolerated": ["laterite"]},
     "recommended_varieties": ["UPASI 3", "UPASI 9", "UPASI 17"],
     "notes": "High-elevation crop; needs deep, acidic, well-drained soil and well-distributed rain."},
    {"key": "nutmeg", "crop": "Nutmeg",
     "altitude_m": {"min": 0, "ideal_min": 0, "ideal_max": 900, "max": 1300},
     "rainfall_mm": {"min": 1500, "ideal_min": 2000, "ideal_max": 3500, "max": 4500},
     "soils": {"preferred": ["loamy", "clay"], "tolerated": ["laterite", "sandy"]},
     "recommended_varieties": ["IISR Viswashree", "Keralashree", "Konkan Sugandha"],
     "notes": "Humid lowland and valley crop; needs partial shade when young, summer irrigation and shelter from wind."},
    {"key": "coconut", "crop": "Coconut",
     "altitude_m": {"min": 0, "ideal_min": 0, "ideal_max": 600, "max": 1000},
     "rainfall_mm": {"min": 1000, "ideal_min": 1300, "ideal_max": 3000, "max": 4000},
     "soils": {"preferred": ["sandy", "loamy", "laterite"], "tolerated": ["clay"]},
     "recommended_varieties": ["West Coast Tall", "Kerasree", "Chandrasankara", "Chowghat Orange Dwarf"],
     "notes": "Coastal and midland crop; tolerates many soils if drainage is good; needs summer irrigation for steady yield."}
  ]
}
```

  Create `backend/app/data/advisory_rules.json`:

```json
{
  "version": 1,
  "rules": [
    {"id": "GEN-01", "crop": "all", "type": "weather", "months": [], "when": {"rain_1d_mm_gte": 115.6}, "severity": "critical", "message": "Very heavy rain is forecast. Postpone fertiliser and pesticide application, clear drainage channels and move harvested produce and inputs to a dry, raised place."},
    {"id": "GEN-02", "crop": "all", "type": "weather", "months": [], "when": {"risk_level_in": ["high", "severe"]}, "severity": "critical", "message": "Flood or landslide risk for this farm is high. Avoid working near streams and steep slopes and follow KSDMA and district administration instructions."},
    {"id": "GEN-03", "crop": "all", "type": "weather", "months": [], "when": {"tmax_c_gte": 37}, "severity": "warning", "message": "Very hot days ahead. Irrigate early in the morning or in the evening, mulch plant basins and avoid field work between 11 am and 3 pm."},
    {"id": "GEN-04", "crop": "all", "type": "weather", "months": [], "when": {"wind_kmh_gte": 50}, "severity": "warning", "message": "Strong wind is forecast. Prop up young plants and heavily bearing trees and secure shade nets and nursery sheds."},
    {"id": "GEN-05", "crop": "all", "type": "weather", "months": [], "when": {"altitude_m_gte": 600, "rain_3d_mm_gte": 200}, "severity": "critical", "message": "Very heavy rain on hilly land: watch for cracks, new springs and tilting trees, which are landslide warning signs. Keep contour drains open."},

    {"id": "RUB-01", "crop": "rubber", "type": "crop_care", "months": [4, 5], "when": {}, "severity": "info", "message": "Finish pre-monsoon prophylactic spraying against abnormal leaf fall (Phytophthora) before the south-west monsoon starts, following the Rubber Board schedule."},
    {"id": "RUB-02", "crop": "rubber", "type": "weather", "months": [6, 7, 8, 9], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Continuous heavy rain expected. Tap only rain-guarded trees; tapping wet panels spreads black stripe and bark rot. Apply panel protectant as recommended."},
    {"id": "RUB-03", "crop": "rubber", "type": "crop_care", "months": [1, 2, 3], "when": {}, "severity": "info", "message": "Trees are refoliating after wintering. Check tender leaves for powdery mildew; sulphur dusting is the usual Rubber Board recommendation."},
    {"id": "RUB-04", "crop": "rubber", "type": "weather", "months": [], "when": {"tmax_c_gte": 36}, "severity": "info", "message": "Protect young rubber from sun scorch: whitewash the brown bark of the stem and mulch the plant basin."},

    {"id": "PEP-01", "crop": "pepper", "type": "crop_care", "months": [5, 6], "when": {}, "severity": "info", "message": "With the onset of monsoon, spray 1% Bordeaux mixture and drench vine basins with copper oxychloride to protect against foot rot (quick wilt)."},
    {"id": "PEP-02", "crop": "pepper", "type": "weather", "months": [], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Heavy rain expected. Open drains so that water does not stand at the vine base; stagnant water spreads Phytophthora foot rot. Remove and burn badly affected vines."},
    {"id": "PEP-03", "crop": "pepper", "type": "weather", "months": [2, 3, 4, 5], "when": {"rain_7d_mm_lte": 5}, "severity": "info", "message": "Dry spell: mulch the basins, shade young vines and irrigate if water is available."},
    {"id": "PEP-04", "crop": "pepper", "type": "crop_care", "months": [11, 12, 1], "when": {}, "severity": "info", "message": "Harvest season: pick spikes when one or two berries on the spike turn orange-red."},

    {"id": "CAR-01", "crop": "cardamom", "type": "crop_care", "months": [5, 6], "when": {}, "severity": "info", "message": "Before the monsoon, trash and clean the clumps, regulate shade, open drains and spray 1% Bordeaux mixture against capsule rot (azhukal)."},
    {"id": "CAR-02", "crop": "cardamom", "type": "weather", "months": [6, 7, 8, 9], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Heavy rain favours capsule rot (azhukal) and rhizome rot. Do not allow water to stand around clumps and remove infected capsules and tillers."},
    {"id": "CAR-03", "crop": "cardamom", "type": "weather", "months": [1, 2, 3, 4], "when": {"rain_7d_mm_lte": 5}, "severity": "info", "message": "Summer dry spell: irrigate at 10-15 day intervals, mulch the base and keep 40-60% shade."},
    {"id": "CAR-04", "crop": "cardamom", "type": "weather", "months": [], "when": {"wind_kmh_gte": 40}, "severity": "info", "message": "Windy weather: stake tall tillers and check shade trees for weak branches."},

    {"id": "COF-01", "crop": "coffee", "type": "crop_care", "months": [5, 6], "when": {}, "severity": "info", "message": "Give the pre-monsoon 0.5% Bordeaux mixture spray against leaf rust, following the Coffee Board schedule."},
    {"id": "COF-02", "crop": "coffee", "type": "weather", "months": [2, 3, 4], "when": {"rain_7d_mm_lte": 5}, "severity": "warning", "message": "No blossom showers expected this week. Where water is available, give sprinkler irrigation to bring on and back up flowering."},
    {"id": "COF-03", "crop": "coffee", "type": "weather", "months": [6, 7, 8, 9], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Prolonged wet weather favours black rot and stalk rot. Thin dense shade, remove affected leaves and berries and keep drains open."},
    {"id": "COF-04", "crop": "coffee", "type": "crop_care", "months": [11, 12, 1, 2], "when": {}, "severity": "info", "message": "Harvest season: pick only ripe red cherries and dry or pulp them the same day."},

    {"id": "TEA-01", "crop": "tea", "type": "weather", "months": [6, 7, 8, 9, 10, 11], "when": {"humidity_pct_gte": 90}, "severity": "warning", "message": "Cool, misty, humid weather favours blister blight on young shoots. Follow the UPASI spray schedule and shorten the plucking round."},
    {"id": "TEA-02", "crop": "tea", "type": "weather", "months": [1, 2, 3, 4], "when": {"rain_7d_mm_lte": 5}, "severity": "info", "message": "Dry weather: mulch young tea, irrigate where possible and scout for red spider mite on older leaves."},
    {"id": "TEA-03", "crop": "tea", "type": "weather", "months": [12, 1, 2], "when": {"tmin_c_lte": 5}, "severity": "warning", "message": "Frost risk in valley bottoms. Cover young plants and avoid pruning low-lying fields now."},

    {"id": "NUT-01", "crop": "nutmeg", "type": "weather", "months": [1, 2, 3, 4, 5], "when": {"rain_7d_mm_lte": 5}, "severity": "info", "message": "Nutmeg is sensitive to drought. Irrigate regularly through summer and mulch the basins thickly."},
    {"id": "NUT-02", "crop": "nutmeg", "type": "weather", "months": [6, 7, 8, 9], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Wet weather favours fruit rot and leaf fall. Spray 1% Bordeaux mixture and collect and destroy fallen infected fruits."},
    {"id": "NUT-03", "crop": "nutmeg", "type": "weather", "months": [], "when": {"wind_kmh_gte": 50}, "severity": "warning", "message": "Nutmeg is shallow rooted. Support heavily bearing trees and check windbreaks before the strong wind arrives."},

    {"id": "COC-01", "crop": "coconut", "type": "crop_care", "months": [5, 6], "when": {}, "severity": "info", "message": "With the first monsoon rains, clean the crowns and apply the first split of fertiliser in the basins."},
    {"id": "COC-02", "crop": "coconut", "type": "weather", "months": [6, 7, 8, 9, 10], "when": {"rain_3d_mm_gte": 100}, "severity": "warning", "message": "Continuous rain favours bud rot. Inspect the spindle leaf; where rot is seen, clean the infected tissue and apply Bordeaux paste."},
    {"id": "COC-03", "crop": "coconut", "type": "weather", "months": [1, 2, 3, 4, 5], "when": {"rain_7d_mm_lte": 5}, "severity": "info", "message": "Dry spell: irrigate the basins, mulch with coconut leaves or husk and shade newly planted seedlings."}
  ]
}
```

  Create `backend/app/services/advisory_engine.py`:

```python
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
```

  Create `backend/tests/test_advisory_engine.py`:

```python
from app.services import advisory_engine as ae


def test_recommend_crops_low_altitude():
    out = ae.recommend_crops("laterite", 2500, 100)
    names = [c["crop"] for c in out]
    assert names[0] in ("Rubber", "Black Pepper")
    assert "Tea" not in names and "Cardamom" not in names
    assert all(set(c) >= {"crop", "match_quality", "suitability_notes", "recommended_varieties"} for c in out)


def test_recommend_crops_high_altitude():
    names = [c["crop"] for c in ae.recommend_crops("loamy", 3000, 1200)]
    assert "Rubber" not in names and {"Tea", "Cardamom", "Coffee"} <= set(names)


def test_rules_fire_and_skip():
    fired = ae.evaluate_rules("pepper", 6, {"rain_3d_mm": 150, "rain_1d_mm": 80})
    ids = [r["rule_id"] for r in fired]
    assert "PEP-01" in ids and "PEP-02" in ids and "GEN-01" not in ids
    assert not any(i.startswith("RUB") for i in ids)
    assert ae.evaluate_rules("pepper", 6, {}) and "PEP-02" not in [r["rule_id"] for r in ae.evaluate_rules("pepper", 6, {})]
```

- **Verify:** `python -m pytest -q tests/test_advisory_engine.py` prints `3 passed`.

### Step A-02: Advisory router (fixes the broken Crop Recommendation call)

- **Files (NEW):** `backend/app/routers/advisory.py`, `backend/tests/test_advisory_api.py`.
- **Do:** create `backend/app/routers/advisory.py`:

```python
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import advisory_engine, farm_context, weather_client

router = APIRouter(prefix="/api", tags=["Advisory"])


class CropAdvisoryRequest(BaseModel):
    soil_type: Literal["laterite", "loamy", "clay", "sandy"]
    rainfall: float = Field(ge=0, le=10000, description="Annual rainfall in mm")
    altitude: float = Field(ge=0, le=2700, description="Metres above sea level")


@router.post("/advisory")
def crop_recommendation(body: CropAdvisoryRequest, _: CurrentUser = Depends(get_current_user)):
    advisories = advisory_engine.recommend_crops(body.soil_type, body.rainfall, body.altitude)
    return {"success": True, "count": len(advisories), "advisories": advisories}


@router.get("/farms/{farm_id}/advisory")
def farm_advisory(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    """Evaluate the rule base for this farm now, save what fired (once per rule per day) and return it."""
    farm = get_farm_or_404(farm_id, user)
    weather = risk = None
    try:
        weather = farm_context.farm_weather(farm)
        risk = farm_context.farm_risk(farm, weather)
    except Exception as e:
        print("advisory without weather:", repr(e))
    now = datetime.now(weather_client.IST)
    ctx = farm_context.rule_context(farm, weather, risk)
    fired = advisory_engine.evaluate_rules(farm["crop_type"], now.month, ctx)
    if fired and farm["user_id"] == user.id:
        rows = [{"farm_id": farm_id, "type": r["type"], "severity": r["severity"], "message": r["message"],
                 "rule_id": r["rule_id"], "dedupe_key": "%s:%s:%s" % (farm_id, r["rule_id"], now.date().isoformat())}
                for r in fired]
        get_db().table("advisories").upsert(rows, on_conflict="dedupe_key", ignore_duplicates=True).execute()
    return {"success": True, "farm_id": farm_id, "crop_type": farm["crop_type"], "month": now.month,
            "weather_available": weather is not None, "weather_stale": bool(weather and weather["stale"]),
            "context": ctx, "count": len(fired), "advisories": fired}


@router.get("/farms/{farm_id}/advisories")
def advisory_history(farm_id: str, limit: int = Query(default=50, ge=1, le=200), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("advisories").select("id,type,severity,message,rule_id,created_at").eq("farm_id", farm_id).order("created_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "advisories": rows}
```

  Create `backend/tests/test_advisory_api.py`:

```python
from tests.conftest import FARMER


def test_crop_recommendation_shape(client, as_user):
    as_user(FARMER)
    r = client.post("/api/advisory", json={"soil_type": "laterite", "rainfall": 2500, "altitude": 400})
    assert r.status_code == 200
    first = r.json()["advisories"][0]
    assert {"crop", "match_quality", "suitability_notes", "recommended_varieties"} <= set(first)


def test_farm_advisory_saved_once(client, fake_db, farm):
    url = "/api/farms/%s/advisory" % farm["id"]
    body = client.get(url).json()
    assert body["weather_available"] and "PEP-02" in [a["rule_id"] for a in body["advisories"]]
    client.get(url)
    assert len(fake_db.tables["advisories"]) == body["count"]
```

- **Verify:** `python -m pytest -q` prints `9 passed`. Live, with `$token`:
  ```powershell
  '{"soil_type":"laterite","rainfall":2500,"altitude":400}' | Set-Content -Encoding ascii body.json
  curl.exe -s -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "@body.json" http://localhost:8000/api/advisory
  Remove-Item body.json
  curl.exe -s -H "Authorization: Bearer $token" http://localhost:8000/api/farms/FARM_ID/advisory
  ```
  Expected: a list whose first item is Rubber or Black Pepper with `match_quality` 100; then a JSON with `"weather_available":true` and an `advisories` list.

### Step A-03: Advisory pages

- Do steps **P-05** (Crop Recommendation) and **P-06** (Farm Advisory) in `10-frontend.md`.

### Step A-04: Scheme recommender service

- **Files (NEW):** `backend/app/services/scheme_recommender.py`, `backend/tests/test_scheme_recommender.py`.
- **Do:** create `backend/app/services/scheme_recommender.py`:

```python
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
```

  Create `backend/tests/test_scheme_recommender.py`:

```python
from app.services import scheme_recommender as sr


SCHEMES = [
    {"id": 1, "name": "Rubber Replanting Subsidy", "description": "Assistance for replanting rubber", "crops": ["Rubber"], "districts": ["Kottayam", "Idukki"], "benefit": "Rs 25000 per ha", "eligibility": "small growers"},
    {"id": 2, "name": "Pepper Rehabilitation", "description": "Support for black pepper vines affected by foot rot", "crops": ["Black Pepper"], "districts": ["All districts of Kerala"], "benefit": "planting material", "eligibility": "all farmers"},
    {"id": 3, "name": "Crop Insurance", "description": "Insurance cover against flood and wild animal damage", "crops": [], "districts": ["All districts of Kerala"], "benefit": "compensation", "eligibility": "all farmers"},
]


def test_rank_schemes():
    out = sr.rank_schemes(SCHEMES, {"crop_type": "pepper", "district": "Wayanad", "area_ha": 0.8}, "foot rot help", 3)
    assert [s["id"] for s in out][0] == 2
    assert out[-1]["id"] == 1 and "Meant for other crops" in out[-1]["reasons"]
    assert sr.rank_schemes(SCHEMES, {}, "", 2)[0]["score"] >= 0
```

- **Verify:** `python -m pytest -q tests/test_scheme_recommender.py` prints `1 passed`.

### Step A-05: Schemes router

- **Goal:** restore the three old endpoints with the same paths and response shapes, add `recommend` and the staff endpoints. Fixes known issues 2, 18 and 19.
- **Files (NEW):** `backend/app/routers/schemes.py`, `backend/tests/test_schemes_api.py`.
- **Do:** create `backend/app/routers/schemes.py`. Keep the order of the route functions exactly as given: `/recommend` and `/by-crop/{crop}` must be declared before `/{scheme_id}`.

```python
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user, require_role
from ..common import get_farm_or_404
from ..db import get_db
from ..services import scheme_recommender

router = APIRouter(prefix="/api/schemes", tags=["Government Schemes"])
TABLE = "government_schemes"


class SchemeIn(BaseModel):
    name: str = Field(min_length=3, max_length=300)
    description: str | None = None
    department: str | None = None
    category: str | None = None
    benefit: str | None = None
    eligibility: str | None = None
    crops: list[str] = []
    districts: list[str] = []
    documents: list[str] = []
    application_url: str | None = None
    source_url: str | None = None
    is_active: bool = True


class SchemeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=300)
    description: str | None = None
    department: str | None = None
    category: str | None = None
    benefit: str | None = None
    eligibility: str | None = None
    crops: list[str] | None = None
    districts: list[str] | None = None
    documents: list[str] | None = None
    application_url: str | None = None
    source_url: str | None = None
    is_active: bool | None = None


def _active() -> list[dict]:
    return get_db().table(TABLE).select("*").eq("is_active", True).order("id").execute().data


@router.get("/")
def get_schemes():
    schemes = _active()
    return {"success": True, "count": len(schemes), "schemes": schemes}


# IMPORTANT: this route must stay ABOVE "/{scheme_id}". Otherwise FastAPI tries to read
# "recommend" as an integer id and answers 422.
@router.get("/recommend")
def recommend_schemes(query: str = Query(default="", max_length=300), farm_id: str | None = None,
                      top_n: int = Query(default=10, ge=1, le=50), user: CurrentUser = Depends(get_current_user)):
    profile = {"district": user.district, "farmer_category": user.farmer_category}
    if farm_id:
        farm = get_farm_or_404(farm_id, user)
        profile.update({"crop_type": farm["crop_type"], "district": farm["district"], "area_ha": farm["area_ha"]})
    ranked = scheme_recommender.rank_schemes(_active(), profile, query, top_n)
    return {"success": True, "count": len(ranked), "profile_used": profile, "query": query, "schemes": ranked}


@router.get("/by-crop/{crop}")
def get_schemes_by_crop(crop: str):
    wanted = scheme_recommender.CROP_ALIASES.get(crop.lower(), [crop.lower()])
    schemes = [s for s in _active() if any(c.lower() in wanted for c in (s.get("crops") or []))]
    return {"success": True, "count": len(schemes), "schemes": schemes}


@router.get("/{scheme_id}")
def get_scheme(scheme_id: int):
    rows = get_db().table(TABLE).select("*").eq("id", scheme_id).eq("is_active", True).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "scheme": rows[0]}


@router.post("/", status_code=201)
def create_scheme(body: SchemeIn, _: CurrentUser = Depends(require_role("officer", "admin"))):
    row = {**body.model_dump(), "last_verified": date.today().isoformat()}
    return {"success": True, "scheme": get_db().table(TABLE).insert(row).execute().data[0]}


@router.patch("/{scheme_id}")
def update_scheme(scheme_id: int, body: SchemeUpdate, _: CurrentUser = Depends(require_role("officer", "admin"))):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    changes["last_verified"] = date.today().isoformat()
    data = get_db().table(TABLE).update(changes).eq("id", scheme_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "scheme": data[0]}


@router.delete("/{scheme_id}")
def deactivate_scheme(scheme_id: int, _: CurrentUser = Depends(require_role("officer", "admin"))):
    data = get_db().table(TABLE).update({"is_active": False}).eq("id", scheme_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "deactivated_id": scheme_id}
```

  Create `backend/tests/test_schemes_api.py`:

```python
def test_scheme_recommend_route_and_ranking(client, fake_db, farm):
    for s in [{"name": "Rubber Replanting Subsidy", "description": "replanting rubber", "crops": ["Rubber"], "districts": ["Kottayam"]},
              {"name": "Pepper Rehabilitation", "description": "black pepper foot rot support", "crops": ["Black Pepper"], "districts": ["All districts of Kerala"]}]:
        fake_db.table("government_schemes").insert(s).execute()
    r = client.get("/api/schemes/recommend", params={"farm_id": farm["id"], "query": "foot rot", "top_n": 5})
    assert r.status_code == 200 and r.json()["schemes"][0]["name"] == "Pepper Rehabilitation"
    assert client.get("/api/schemes/by-crop/pepper").json()["count"] == 1
    assert client.get("/api/schemes/999").status_code == 404
    assert client.post("/api/schemes/", json={"name": "New scheme"}).status_code == 403
```

- **Verify:** `python -m pytest -q` prints `11 passed`. Live:
  ```powershell
  curl.exe -s http://localhost:8000/api/schemes/
  curl.exe -s -H "Authorization: Bearer $token" "http://localhost:8000/api/schemes/recommend?farm_id=FARM_ID&query=subsidy&top_n=3"
  curl.exe -s http://localhost:8000/api/schemes/by-crop/rubber
  ```
  Expected: the same schemes the old backend returned; three ranked schemes each with `score` and `reasons`; rubber schemes even though the stored value is `Rubber`.

### Step A-06: Schemes page with recommendations

- Do step **P-07** in `10-frontend.md`.

### Step A-07: Manage Schemes page (officer and admin)

- Do step **P-08** in `10-frontend.md`.
- The job `scheme_sync` is exposed in step S-07. Nothing else to build here.
