# KrishiMitra v2 Build Plan: 05 Module 2, Weather and Risk Intelligence (Phase 4)

Read `00-overview.md` first. Steps up to B-10 (and F-01 to F-08, P-01 to P-03 on the frontend) must be done. Module 2 is built before Module 1 because the advisory engine uses the weather context built here.

What this file delivers: live forecast with cache, retry and fallback provider; forecast blended with the LSTM and a confidence value per day; flood and monsoon risk per farm (Random Forest with a rule fallback); weather alerts stored in `weather_alerts` and delivered as notifications; the weather page.

## 1. Design

### 1.1 Providers and resilience (deck risk "API downtime")

`weather_client.get_weather(lat, lon)` does, in this order:

1. Read `weather_cache` for key `"<lat 2 dp>,<lon 2 dp>"`. If it is younger than `WEATHER_CACHE_MINUTES` (60), return it with `stale: false`. This also keeps the app far below Open-Meteo's free limits, because farms that share a rounded location share one call per hour.
2. Call **Open-Meteo** `https://api.open-meteo.com/v1/forecast` (no key) with 30 past days and 7 forecast days. Up to 3 tries, waiting 1.5 s, 3 s, 4.5 s. An HTTP 400 is not retried; instead the request is repeated once without the daily humidity variable.
3. If that fails, call **MET Norway** `https://api.met.no/weatherapi/locationforecast/2.0/compact` (no key, needs a `User-Agent`, taken from `WEATHER_USER_AGENT`). Up to 2 tries. It has no past days, so the past days of the last cached answer are kept.
4. If both fail and a cached answer exists, return it with `stale: true`. The UI shows a yellow banner.
5. If nothing exists, raise `WeatherUnavailable`; the API answers 503.

Free limits of Open-Meteo (from its terms page, checked 2026-11-11): non-commercial use only, fewer than 10,000 calls per day, 5,000 per hour, 600 per minute; data licence CC BY 4.0, so the weather page shows the credit line "Weather data by Open-Meteo.com". The plan could not call the API from the build environment; the request format follows the public documentation and must be confirmed in step W-02's live check.

### 1.2 Normalised weather object

Every provider is converted to this shape (stored in `weather_cache.payload`):

```json
{
  "provider": "open-meteo",
  "latitude": 9.85, "longitude": 76.97,
  "current": {"temperature_c": 25.0, "humidity_pct": 92, "rain_mm": 2.0, "wind_kmh": 12.0, "weather_code": 63},
  "daily":      [ {"date": "2026-11-11", "rain_mm": 150.0, "rain_probability_pct": 90, "tmax_c": 29.0, "tmin_c": 22.0,
                   "humidity_pct": 92, "wind_kmh": 25.0, "weather_code": 63} ],
  "past_daily": [ "same shape, 30 days, oldest first" ]
}
```
`daily` holds 7 items starting today (India time). `get_weather` adds `fetched_at` and `stale` when returning.

### 1.3 Alert thresholds (exact values)

| Alert type | Input | moderate | high | severe |
|---|---|---|---|---|
| `heavy_rain` | rain on one forecast day (mm) | 64.5 or more | 115.6 or more | 204.5 or more |
| `flood` | rain summed over 3 consecutive forecast days (mm) | 120 or more | 200 or more | 300 or more |
| `heat` | daily maximum temperature (C) | 37 or more | 40 or more | not used |
| `wind` | daily maximum wind (km/h) | 50 or more | 70 or more | not used |
| `dry_spell` | consecutive days below 2.5 mm, counting the last 14 past days plus the 7 forecast days | 15 days or more | not used | not used |

The one-day rain limits are the India Meteorological Department categories "heavy", "very heavy" and "extremely heavy" rain. The other limits are the plan's assumptions (A9); change them only in `risk_engine.py`.

One alert per type per day; for `flood` only the first 3-day window that crosses a limit creates an alert.

### 1.4 Risk features and the rule fallback

Features (order is fixed and shared with the notebook, `FEATURE_ORDER`):

| Feature | Meaning |
|---|---|
| `rain_1d_max_next3` | largest one-day rain in the next 3 days (mm) |
| `rain_3d_sum_next` | rain in the next 3 days (mm) |
| `rain_7d_sum_next` | rain in the next 7 days (mm) |
| `rain_past_7d` | rain in the last 7 days (mm) |
| `rain_past_30d` | rain in the last 30 days (mm) |
| `altitude_m` | farm altitude |
| `flood_prone_index` | 0 to 1, from `districts.json` |
| `month` | 1 to 12 |

Rule score (0 to 100), used when `flood_rf.onnx` is absent and always returned as `risk_score`:

```
score  = min(40, rain_3d_sum_next / 300 * 40)
       + min(20, rain_1d_max_next3 / 204.5 * 20)
       + min(20, rain_past_7d / 400 * 20)
       + min(10, rain_past_30d / 1000 * 10)
score  = score * (0.6 + 0.4 * flood_prone_index)
score += 10  if altitude_m >= 600 and rain_3d_sum_next >= 200     (landslide)
level  = severe if score >= 75, high if >= 50, moderate if >= 25, else low
```

### 1.5 Forecast blending and confidence (deck mitigation "combine API data with LSTM; show confidence")

For forecast day `i` (0 = today):

```
horizon_conf = max(0.35, 0.90 - 0.07 * i)
if the LSTM gave a value for day i:
    agreement  = 1 - |api_mm - lstm_mm| / max(api_mm, lstm_mm, 10)
    confidence = 0.5 * horizon_conf + 0.5 * agreement
    blended_mm = 0.7 * api_mm + 0.3 * lstm_mm
else:
    confidence = horizon_conf ;  blended_mm = api_mm
label = high if confidence >= 0.70, medium if >= 0.45, else low
```

### 1.6 Alert generation, escalation and de-duplication

`alert_jobs.save_weather_alerts(farm, weather)`:

1. Compute alerts from the forecast.
2. For each alert build `dedupe_key = "<farm_id>:<alert_type>:<valid_for>"`.
3. No row with that key: insert into `weather_alerts`, then `notify(...)` with key `"<dedupe_key>:<risk_level>"`.
4. Row exists with the same or a higher level: do nothing.
5. Row exists with a lower level: update the row to the new level and notify again (the notification key contains the level, so the escalation is a new notification and a repeat is not).

It runs (a) every 3 hours for all farms in the job `weather_alerts`, and (b) whenever the owner opens the risk endpoint for a farm.

---

## 2. Steps

### Step W-01: Risk engine

- **Files (NEW):** `backend/app/services/risk_engine.py`, `backend/tests/test_risk_engine.py`.
- **Do:** create `backend/app/services/risk_engine.py`:

```python
"""Weather alert thresholds, risk features and the rule-based risk fallback."""
RISK_LEVELS = ["low", "moderate", "high", "severe"]

# IMD 24-hour rainfall categories (mm): heavy, very heavy, extremely heavy
RAIN_1D = [(204.5, "severe"), (115.6, "high"), (64.5, "moderate")]
RAIN_3D = [(300.0, "severe"), (200.0, "high"), (120.0, "moderate")]
HEAT = [(40.0, "high"), (37.0, "moderate")]
WIND = [(70.0, "high"), (50.0, "moderate")]
DRY_SPELL_DAYS, DRY_DAY_MM = 15, 2.5

FEATURE_ORDER = ["rain_1d_max_next3", "rain_3d_sum_next", "rain_7d_sum_next",
                 "rain_past_7d", "rain_past_30d", "altitude_m", "flood_prone_index", "month"]


def _level(value: float, table) -> str | None:
    for threshold, level in table:
        if value >= threshold:
            return level
    return None


def build_features(past_rain: list[float], next_rain: list[float], altitude_m: float,
                   flood_prone_index: float, month: int) -> dict:
    """past_rain: daily mm, oldest first (up to 30 values). next_rain: daily mm for the next 7 days."""
    nxt = (list(next_rain) + [0.0] * 7)[:7]
    return {
        "rain_1d_max_next3": max(nxt[:3]),
        "rain_3d_sum_next": sum(nxt[:3]),
        "rain_7d_sum_next": sum(nxt),
        "rain_past_7d": sum(past_rain[-7:]),
        "rain_past_30d": sum(past_rain[-30:]),
        "altitude_m": float(altitude_m or 0),
        "flood_prone_index": float(flood_prone_index),
        "month": int(month),
    }


def rule_risk(f: dict) -> dict:
    """Fallback used when the Random Forest model file is missing. Score 0-100."""
    score, reasons = 0.0, []
    score += min(40.0, f["rain_3d_sum_next"] / 300.0 * 40.0)
    score += min(20.0, f["rain_1d_max_next3"] / 204.5 * 20.0)
    score += min(20.0, f["rain_past_7d"] / 400.0 * 20.0)      # soil already saturated
    score += min(10.0, f["rain_past_30d"] / 1000.0 * 10.0)
    score *= 0.6 + 0.4 * f["flood_prone_index"]                 # 0.6x .. 1.0x
    if f["altitude_m"] >= 600 and f["rain_3d_sum_next"] >= 200:
        score += 10.0
        reasons.append("Hilly terrain with very heavy rain: landslide risk")
    if f["rain_3d_sum_next"] >= 120:
        reasons.append("%.0f mm of rain expected in the next 3 days" % f["rain_3d_sum_next"])
    if f["rain_past_7d"] >= 200:
        reasons.append("Ground already saturated (%.0f mm in the last 7 days)" % f["rain_past_7d"])
    if f["flood_prone_index"] >= 0.8:
        reasons.append("District is flood prone")
    score = round(float(min(100.0, score)), 1)
    level = "severe" if score >= 75 else "high" if score >= 50 else "moderate" if score >= 25 else "low"
    return {"risk_level": level, "risk_score": score, "reasons": reasons, "method": "rules"}


def alerts_from_forecast(daily: list[dict], past_rain: list[float]) -> list[dict]:
    """daily: [{date, rain_mm, tmax_c, tmin_c, wind_kmh}] for the next 7 days.
    Returns alert dicts {alert_type, risk_level, valid_for, message}; at most one per type per day."""
    alerts = []
    for i, d in enumerate(daily):
        lvl = _level(d.get("rain_mm") or 0.0, RAIN_1D)
        if lvl:
            alerts.append({"alert_type": "heavy_rain", "risk_level": lvl, "valid_for": d["date"],
                           "message": "%.0f mm of rain forecast on %s." % (d["rain_mm"], d["date"])})
        lvl = _level(d.get("tmax_c") or 0.0, HEAT)
        if lvl:
            alerts.append({"alert_type": "heat", "risk_level": lvl, "valid_for": d["date"],
                           "message": "Maximum temperature of %.0f C forecast on %s." % (d["tmax_c"], d["date"])})
        lvl = _level(d.get("wind_kmh") or 0.0, WIND)
        if lvl:
            alerts.append({"alert_type": "wind", "risk_level": lvl, "valid_for": d["date"],
                           "message": "Wind up to %.0f km/h forecast on %s." % (d["wind_kmh"], d["date"])})
        if i + 2 < len(daily):
            total = sum((x.get("rain_mm") or 0.0) for x in daily[i:i + 3])
            lvl = _level(total, RAIN_3D)
            if lvl and not any(a["alert_type"] == "flood" for a in alerts):
                alerts.append({"alert_type": "flood", "risk_level": lvl, "valid_for": d["date"],
                               "message": "%.0f mm of rain forecast over 3 days from %s. Flooding or waterlogging is possible." % (total, d["date"])})
    series = list(past_rain[-14:]) + [(d.get("rain_mm") or 0.0) for d in daily]
    run = best = 0
    for mm in series:
        run = run + 1 if mm < DRY_DAY_MM else 0
        best = max(best, run)
    if best >= DRY_SPELL_DAYS and daily:
        alerts.append({"alert_type": "dry_spell", "risk_level": "moderate", "valid_for": daily[0]["date"],
                       "message": "%d dry days in a row including the forecast. Plan irrigation and mulching." % best})
    return alerts
```

  Create `backend/tests/test_risk_engine.py`:

```python
from app.services import risk_engine as re_


def test_risk():
    f = re_.build_features([20] * 30, [150, 120, 90, 10, 0, 0, 0], 800, 0.7, 8)
    r = re_.rule_risk(f)
    assert r["risk_level"] in ("high", "severe") and r["reasons"]
    assert re_.rule_risk(re_.build_features([0] * 30, [0] * 7, 50, 0.4, 2))["risk_level"] == "low"
    daily = [{"date": "2026-08-0%d" % (i + 1), "rain_mm": mm, "tmax_c": 30, "tmin_c": 22, "wind_kmh": 20} for i, mm in enumerate([150, 120, 90, 10, 0, 0, 0])]
    types = [(a["alert_type"], a["risk_level"]) for a in re_.alerts_from_forecast(daily, [20] * 30)]
    assert ("heavy_rain", "high") in types and ("flood", "severe") in types
    dry = [{"date": "2026-03-0%d" % (i + 1), "rain_mm": 0, "tmax_c": 38, "tmin_c": 24, "wind_kmh": 10} for i in range(7)]
    types = [a["alert_type"] for a in re_.alerts_from_forecast(dry, [0] * 30)]
    assert "dry_spell" in types and "heat" in types
```

- **Verify:** `python -m pytest -q tests/test_risk_engine.py` prints `1 passed`.

### Step W-02: Weather client

- **Files (NEW):** `backend/app/services/weather_client.py`.
- **Do:**

```python
"""Weather providers with cache, retry and fallback.
Order: fresh cache -> Open-Meteo (3 tries) -> MET Norway (2 tries) -> stale cache -> error."""
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

import httpx

from ..config import get_settings
from ..db import get_db

IST = timezone(timedelta(hours=5, minutes=30))
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
MET_NO_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
DAILY_VARS = ["precipitation_sum", "precipitation_probability_max", "temperature_2m_max",
              "temperature_2m_min", "wind_speed_10m_max", "weather_code", "relative_humidity_2m_mean"]
CURRENT_VARS = "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code"
PAST_DAYS, FORECAST_DAYS = 30, 7


class WeatherUnavailable(Exception):
    pass


def _get_json(url: str, params: dict, attempts: int, headers: dict | None = None) -> dict:
    last = None
    for attempt in range(attempts):
        try:
            r = httpx.get(url, params=params, headers=headers, timeout=15)
            if r.status_code == 400:
                raise ValueError("bad request: " + r.text[:200])     # retrying will not help
            r.raise_for_status()
            return r.json()
        except ValueError:
            raise
        except Exception as e:                                         # network error or 5xx
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise WeatherUnavailable(str(last))


def _open_meteo(lat: float, lon: float) -> dict:
    params = {"latitude": lat, "longitude": lon, "current": CURRENT_VARS, "timezone": "Asia/Kolkata",
              "past_days": PAST_DAYS, "forecast_days": FORECAST_DAYS}
    try:
        raw = _get_json(OPEN_METEO_URL, {**params, "daily": ",".join(DAILY_VARS)}, attempts=3)
    except ValueError:                                                 # humidity variable rejected
        raw = _get_json(OPEN_METEO_URL, {**params, "daily": ",".join(DAILY_VARS[:-1])}, attempts=3)
    d, cur = raw["daily"], raw.get("current", {})
    hum = d.get("relative_humidity_2m_mean") or [cur.get("relative_humidity_2m")] * len(d["time"])
    prob = d.get("precipitation_probability_max") or [None] * len(d["time"])
    days = [{"date": d["time"][i], "rain_mm": d["precipitation_sum"][i] or 0.0, "rain_probability_pct": prob[i],
             "tmax_c": d["temperature_2m_max"][i], "tmin_c": d["temperature_2m_min"][i],
             "humidity_pct": hum[i], "wind_kmh": d["wind_speed_10m_max"][i], "weather_code": d["weather_code"][i]}
            for i in range(len(d["time"]))]
    today = datetime.now(IST).date().isoformat()
    return {"provider": "open-meteo",
            "current": {"temperature_c": cur.get("temperature_2m"), "humidity_pct": cur.get("relative_humidity_2m"),
                        "rain_mm": cur.get("precipitation"), "wind_kmh": cur.get("wind_speed_10m"),
                        "weather_code": cur.get("weather_code")},
            "past_daily": [x for x in days if x["date"] < today][-PAST_DAYS:],
            "daily": [x for x in days if x["date"] >= today][:FORECAST_DAYS]}


def _met_no(lat: float, lon: float) -> dict:
    """Fallback provider. Hourly series aggregated to IST days. It has no past data."""
    raw = _get_json(MET_NO_URL, {"lat": round(lat, 4), "lon": round(lon, 4)}, attempts=2,
                    headers={"User-Agent": get_settings().WEATHER_USER_AGENT})
    series = raw["properties"]["timeseries"]
    by_day = defaultdict(lambda: {"rain": 0.0, "temps": [], "hum": [], "wind": []})
    for item in series:
        t = datetime.fromisoformat(item["time"].replace("Z", "+00:00")).astimezone(IST)
        inst = item["data"]["instant"]["details"]
        b = by_day[t.date().isoformat()]
        b["temps"].append(inst.get("air_temperature"))
        b["hum"].append(inst.get("relative_humidity"))
        b["wind"].append((inst.get("wind_speed") or 0.0) * 3.6)          # m/s -> km/h
        if "next_1_hours" in item["data"]:
            b["rain"] += item["data"]["next_1_hours"]["details"].get("precipitation_amount", 0.0)
        elif "next_6_hours" in item["data"]:
            b["rain"] += item["data"]["next_6_hours"]["details"].get("precipitation_amount", 0.0)
    days = []
    for date in sorted(by_day)[:FORECAST_DAYS]:
        b = by_day[date]
        temps = [x for x in b["temps"] if x is not None]
        hum = [x for x in b["hum"] if x is not None]
        days.append({"date": date, "rain_mm": round(b["rain"], 1), "rain_probability_pct": None,
                     "tmax_c": max(temps) if temps else None, "tmin_c": min(temps) if temps else None,
                     "humidity_pct": round(sum(hum) / len(hum)) if hum else None,
                     "wind_kmh": round(max(b["wind"]), 1) if b["wind"] else None, "weather_code": None})
    first = series[0]["data"]["instant"]["details"]
    return {"provider": "met-norway",
            "current": {"temperature_c": first.get("air_temperature"), "humidity_pct": first.get("relative_humidity"),
                        "rain_mm": None, "wind_kmh": round((first.get("wind_speed") or 0.0) * 3.6, 1), "weather_code": None},
            "past_daily": [], "daily": days}


def get_weather(lat: float, lon: float) -> dict:
    """Normalised weather for a point. Adds latitude, longitude, fetched_at and stale."""
    key = "%.2f,%.2f" % (lat, lon)
    db = get_db()
    rows = db.table("weather_cache").select("*").eq("cache_key", key).limit(1).execute().data
    cached = rows[0] if rows else None
    if cached:
        age = datetime.now(timezone.utc) - datetime.fromisoformat(cached["fetched_at"].replace("Z", "+00:00"))
        if age < timedelta(minutes=get_settings().WEATHER_CACHE_MINUTES):
            return {**cached["payload"], "fetched_at": cached["fetched_at"], "stale": False}
    payload = None
    for provider in (_open_meteo, _met_no):
        try:
            payload = provider(lat, lon)
            break
        except Exception as e:
            print("Weather provider failed:", provider.__name__, repr(e))
    if payload is None:
        if cached:
            return {**cached["payload"], "fetched_at": cached["fetched_at"], "stale": True}
        raise WeatherUnavailable("All weather providers failed and no cached data exists")
    if not payload["past_daily"] and cached:                           # keep history from the last good fetch
        payload["past_daily"] = cached["payload"].get("past_daily", [])
    payload.update({"latitude": lat, "longitude": lon})
    fetched_at = datetime.now(timezone.utc).isoformat()
    db.table("weather_cache").upsert({"cache_key": key, "provider": payload["provider"], "payload": payload,
                                      "fetched_at": fetched_at}, on_conflict="cache_key").execute()
    return {**payload, "fetched_at": fetched_at, "stale": False}
```

- **Verify (live, needs internet and migration 006):**
  ```powershell
  python -c "from app.services import weather_client as w; d = w.get_weather(9.85, 76.97); print(d['provider'], len(d['daily']), len(d['past_daily']), d['stale'], d['daily'][0])"
  ```
  Expected: `open-meteo 7 30 False {...}` with numeric `rain_mm`, `tmax_c`, `tmin_c`, `wind_kmh`. Run it a second time: it must answer at once (cache). Then test the fallback:
  ```powershell
  python -c "from app.services import weather_client as w; d = w._met_no(9.85, 76.97); print(d['provider'], len(d['daily']), d['daily'][0])"
  ```
  Expected: `met-norway 7 {...}`. If Open-Meteo answers but `humidity_pct` is `None` for every day, that is acceptable (the humidity variable was rejected and the fallback path was used). If the first command prints `met-norway`, Open-Meteo is failing: report the printed "Weather provider failed" line (guardrail 8).

### Step W-03: Forecast model loader (LSTM and Random Forest through ONNX)

- **Files (NEW):** `backend/app/services/forecast_model.py`.
- **Do:**

```python
"""LSTM rainfall forecast (ONNX) blended with the weather API, and Random Forest flood risk (ONNX)."""
import json
import math
from datetime import date
from functools import lru_cache

import numpy as np

from ..config import MODELS_DIR
from . import risk_engine

LSTM_PATH = MODELS_DIR / "weather" / "rain_lstm.onnx"
LSTM_META = MODELS_DIR / "weather" / "rain_lstm_meta.json"
RF_PATH = MODELS_DIR / "weather" / "flood_rf.onnx"
RF_META = MODELS_DIR / "weather" / "flood_rf_meta.json"
API_WEIGHT, LSTM_WEIGHT = 0.7, 0.3


@lru_cache
def _session(path: str):
    import onnxruntime as ort
    return ort.InferenceSession(path, providers=["CPUExecutionProvider"])


def lstm_available() -> bool:
    return LSTM_PATH.exists() and LSTM_META.exists()


def rf_available() -> bool:
    return RF_PATH.exists() and RF_META.exists()


def _feature_row(day: dict) -> list[float]:
    doy = date.fromisoformat(day["date"]).timetuple().tm_yday
    return [float(day.get("rain_mm") or 0.0), float(day.get("tmax_c") or 30.0), float(day.get("tmin_c") or 23.0),
            float(day.get("humidity_pct") or 80.0), math.sin(2 * math.pi * doy / 365.25), math.cos(2 * math.pi * doy / 365.25)]


def lstm_rain(past_daily: list[dict]) -> list[float] | None:
    """Next-7-day rainfall (mm) from the last `lookback` days, or None if the model cannot run."""
    if not lstm_available():
        return None
    meta = json.loads(LSTM_META.read_text())
    if len(past_daily) < meta["lookback"]:
        return None
    x = np.array([_feature_row(d) for d in past_daily[-meta["lookback"]:]], dtype=np.float32)
    x[:, 0] = np.log1p(x[:, 0])                                        # rain is trained in log1p space
    x = (x - np.array(meta["mean"], dtype=np.float32)) / np.array(meta["std"], dtype=np.float32)
    sess = _session(str(LSTM_PATH))
    y = sess.run(None, {sess.get_inputs()[0].name: x[None, :, :]})[0][0]
    return [round(float(max(0.0, np.expm1(v))), 1) for v in y]


def confidence_label(c: float) -> str:
    return "high" if c >= 0.70 else "medium" if c >= 0.45 else "low"


def blend_forecast(daily: list[dict], past_daily: list[dict]) -> tuple[list[dict], str]:
    """Add lstm_rain_mm, blended_rain_mm, confidence (0-1) and confidence_label to each day."""
    preds = lstm_rain(past_daily)
    out = []
    for i, d in enumerate(daily):
        api = float(d.get("rain_mm") or 0.0)
        horizon_conf = max(0.35, 0.90 - 0.07 * i)                      # day 0: 0.90 ... day 6: 0.48
        if preds is not None and i < len(preds):
            agreement = 1.0 - abs(api - preds[i]) / max(api, preds[i], 10.0)
            conf = 0.5 * horizon_conf + 0.5 * agreement
            blended = API_WEIGHT * api + LSTM_WEIGHT * preds[i]
            lstm_mm = preds[i]
        else:
            conf, blended, lstm_mm = horizon_conf, api, None
        conf = round(max(0.0, min(1.0, conf)), 2)
        out.append({**d, "lstm_rain_mm": lstm_mm, "blended_rain_mm": round(blended, 1),
                    "confidence": conf, "confidence_label": confidence_label(conf)})
    return out, ("api+lstm" if preds is not None else "api")


def flood_risk(features: dict) -> dict:
    """Random Forest when the model file exists, otherwise the rule-based score."""
    rules = risk_engine.rule_risk(features)
    if not rf_available():
        return rules
    meta = json.loads(RF_META.read_text())
    x = np.array([[features[name] for name in meta["features"]]], dtype=np.float32)
    sess = _session(str(RF_PATH))
    labels, probs = sess.run(None, {sess.get_inputs()[0].name: x})
    idx = int(labels[0])
    return {"risk_level": meta["classes"][idx], "risk_score": rules["risk_score"],
            "probabilities": {c: round(float(p), 3) for c, p in zip(meta["classes"], probs[0])},
            "reasons": rules["reasons"], "method": "random_forest"}
```

- **Note:** model files are optional. Without them `blend_forecast` returns `("api")` and `flood_risk` returns the rule result. The files are produced in ML-03 and ML-04.
- **Verify:** `python -c "from app.services import forecast_model as f; print(f.lstm_available(), f.rf_available(), f.confidence_label(0.8))"` prints `False False high` (before the ML steps).

### Step W-04: Farm context

- **Files (NEW):** `backend/app/services/farm_context.py`.
- **Do:**

```python
"""Builds the weather + risk context of one farm. Shared by advisory, weather and dashboard routers."""
from datetime import datetime

from . import forecast_model, geo, risk_engine, weather_client


def farm_weather(farm: dict) -> dict:
    """Raises weather_client.WeatherUnavailable when no provider and no cache can answer."""
    if farm.get("latitude") is None or farm.get("longitude") is None:
        point = geo.district_point(farm.get("district"))
        if point is None:
            raise weather_client.WeatherUnavailable("Farm has no coordinates and no known district")
        lat, lon = point
    else:
        lat, lon = farm["latitude"], farm["longitude"]
    return weather_client.get_weather(lat, lon)


def farm_risk(farm: dict, weather: dict) -> dict:
    past_rain = [d.get("rain_mm") or 0.0 for d in weather.get("past_daily", [])]
    next_rain = [d.get("rain_mm") or 0.0 for d in weather["daily"]]
    features = risk_engine.build_features(past_rain, next_rain, farm.get("altitude_m") or 0,
                                          geo.flood_prone_index(farm.get("district")),
                                          datetime.now(weather_client.IST).month)
    return {**forecast_model.flood_risk(features), "features": features}


def rule_context(farm: dict, weather: dict | None, risk: dict | None) -> dict:
    ctx = {"altitude_m": farm.get("altitude_m"), "area_ha": farm.get("area_ha")}
    if weather:
        d3 = weather["daily"][:3]
        nums = lambda key: [d[key] for d in d3 if d.get(key) is not None]
        ctx.update({
            "rain_1d_mm": max(nums("rain_mm"), default=None),
            "rain_3d_mm": sum(nums("rain_mm")) if nums("rain_mm") else None,
            "rain_7d_mm": sum(d.get("rain_mm") or 0.0 for d in weather["daily"]),
            "tmax_c": max(nums("tmax_c"), default=None),
            "tmin_c": min(nums("tmin_c"), default=None),
            "humidity_pct": (sum(nums("humidity_pct")) / len(nums("humidity_pct"))) if nums("humidity_pct") else None,
            "wind_kmh": max(nums("wind_kmh"), default=None),
        })
    if risk:
        ctx["risk_level"] = risk["risk_level"]
    return ctx
```

- **Verify:** `python -c "from app.services import farm_context as c; print(c.rule_context({'altitude_m': 900, 'area_ha': 1}, None, None))"` prints `{'altitude_m': 900, 'area_ha': 1}`.

### Step W-05: Alert jobs

- **Files (NEW):** `backend/app/services/alert_jobs.py`.
- **Do:**

```python
"""Background jobs. Each function is safe to run again at any time (idempotent)."""
from datetime import date, datetime, timedelta, timezone

import httpx

from ..config import get_settings
from ..db import get_db
from ..notify import notify
from . import risk_engine, weather_client

LEVEL_RANK = {"low": 0, "moderate": 1, "high": 2, "severe": 3}
LEVEL_SEVERITY = {"low": "info", "moderate": "warning", "high": "critical", "severe": "critical"}
ALERT_TITLES = {"heavy_rain": "Heavy rain alert", "flood": "Flood risk alert", "heat": "Heat alert",
                "wind": "Strong wind alert", "dry_spell": "Dry spell alert"}


def save_weather_alerts(farm: dict, weather: dict) -> int:
    """Create or escalate alerts for one farm. Returns the number of notifications sent."""
    db = get_db()
    past_rain = [d.get("rain_mm") or 0.0 for d in weather.get("past_daily", [])]
    sent = 0
    for a in risk_engine.alerts_from_forecast(weather["daily"], past_rain):
        key = "%s:%s:%s" % (farm["id"], a["alert_type"], a["valid_for"])
        existing = db.table("weather_alerts").select("id,risk_level").eq("dedupe_key", key).limit(1).execute().data
        if existing and LEVEL_RANK[a["risk_level"]] <= LEVEL_RANK[existing[0]["risk_level"]]:
            continue                                                    # same or lower level: already alerted
        if existing:
            db.table("weather_alerts").update({"risk_level": a["risk_level"], "message": a["message"]}).eq("id", existing[0]["id"]).execute()
            alert_id = existing[0]["id"]
        else:
            alert_id = db.table("weather_alerts").insert({"farm_id": farm["id"], "dedupe_key": key, **a}).execute().data[0]["id"]
        if notify(user_id=farm["user_id"], kind="weather", title="%s: %s" % (ALERT_TITLES[a["alert_type"]], farm["name"]),
                  body=a["message"], severity=LEVEL_SEVERITY[a["risk_level"]], farm_id=farm["id"],
                  ref_table="weather_alerts", ref_id=alert_id, dedupe_key="%s:%s" % (key, a["risk_level"])):
            sent += 1
    return sent


def run_weather_alerts() -> dict:
    farms = get_db().table("farms").select("id,user_id,name,latitude,longitude").execute().data
    done = sent = failed = 0
    for farm in farms:
        if farm.get("latitude") is None or farm.get("longitude") is None:
            continue
        try:
            sent += save_weather_alerts(farm, weather_client.get_weather(farm["latitude"], farm["longitude"]))
            done += 1
        except Exception as e:
            failed += 1
            print("weather alert job failed for farm", farm["id"], repr(e))
    return {"farms_checked": done, "farms_failed": failed, "notifications_sent": sent}


def run_camera_offline() -> dict:
    db = get_db()
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=get_settings().CAMERA_OFFLINE_MINUTES)).isoformat()
    cams = db.table("cameras").select("id,name,farm_id,last_seen_at,farms(user_id,name)").eq("status", "active").lt("last_seen_at", cutoff).execute().data
    for cam in cams:
        db.table("cameras").update({"status": "offline"}).eq("id", cam["id"]).execute()
        notify(user_id=cam["farms"]["user_id"], kind="wildlife", title="Camera offline: %s" % cam["name"],
               body="No signal from this camera for %d minutes. Wildlife monitoring is paused for it." % get_settings().CAMERA_OFFLINE_MINUTES,
               severity="warning", farm_id=cam["farm_id"], ref_table="cameras", ref_id=cam["id"],
               dedupe_key="camera_offline:%s:%s" % (cam["id"], date.today().isoformat()))
    return {"cameras_marked_offline": len(cams)}


def run_scheme_sync() -> dict:
    """Periodic refresh: check that each scheme's source page still answers. Content edits stay manual (admin UI)."""
    db = get_db()
    schemes = db.table("government_schemes").select("id,name,source_url").eq("is_active", True).execute().data
    ok = broken = 0
    for s in schemes:
        if not s.get("source_url"):
            continue
        try:
            r = httpx.get(s["source_url"], timeout=15, follow_redirects=True, headers={"User-Agent": get_settings().WEATHER_USER_AGENT})
            alive = r.status_code < 400
        except httpx.HTTPError:
            alive = False
        update = {"link_status": "ok" if alive else "broken", "last_checked_at": datetime.now(timezone.utc).isoformat()}
        if alive:
            update["last_verified"] = date.today().isoformat()
            ok += 1
        else:
            broken += 1
        db.table("government_schemes").update(update).eq("id", s["id"]).execute()
    if broken:
        week = date.today().strftime("%G-W%V")
        for admin in db.table("profiles").select("id").eq("role", "admin").execute().data:
            notify(user_id=admin["id"], kind="system", title="Scheme links need review",
                   body="%d scheme source link(s) did not open. Review them in Manage Schemes." % broken,
                   severity="warning", dedupe_key="scheme_sync:%s" % week)
    return {"links_ok": ok, "links_broken": broken}


def run_news_refresh() -> dict:
    from .news_fetcher import refresh_news      # imported here because news_fetcher.py is built in Module 4
    return refresh_news()


JOBS = {"weather_alerts": run_weather_alerts, "news_refresh": run_news_refresh,
        "scheme_sync": run_scheme_sync, "camera_offline": run_camera_offline}
```

- **Note:** this file also holds the camera-offline job, the scheme link check and the news job wrapper; they are used in later steps. `run_news_refresh` imports `news_fetcher` only when called, because that file is created in S-05.
- **Verify:** `python -c "from app.services.alert_jobs import JOBS; print(sorted(JOBS))"` prints `['camera_offline', 'news_refresh', 'scheme_sync', 'weather_alerts']`.

### Step W-06: Weather router

- **Files (NEW):** `backend/app/routers/weather.py`, `backend/tests/test_weather_api.py`.
- **Do:** create `backend/app/routers/weather.py`:

```python
from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import alert_jobs, farm_context, forecast_model, weather_client

router = APIRouter(prefix="/api/weather", tags=["Weather and Risk"])


def _weather_or_503(farm: dict) -> dict:
    try:
        return farm_context.farm_weather(farm)
    except weather_client.WeatherUnavailable:
        raise HTTPException(status_code=503, detail="Weather data is temporarily unavailable. Please try again later.")


@router.get("/forecast")
def forecast(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user)
    w = _weather_or_503(farm)
    daily, method = forecast_model.blend_forecast(w["daily"], w.get("past_daily", []))
    return {"success": True, "farm_id": farm_id, "provider": w["provider"], "fetched_at": w["fetched_at"],
            "stale": w["stale"], "forecast_method": method, "current": w["current"], "daily": daily,
            "past_rain_mm": [d.get("rain_mm") or 0.0 for d in w.get("past_daily", [])]}


@router.get("/risk")
def risk(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user)
    w = _weather_or_503(farm)
    r = farm_context.farm_risk(farm, w)
    if farm["user_id"] == user.id:
        alert_jobs.save_weather_alerts(farm, w)          # opening the page also refreshes this farm's alerts
    return {"success": True, "farm_id": farm_id, "stale": w["stale"], **r}


@router.get("/alerts")
def alerts(farm_id: str, limit: int = Query(default=20, ge=1, le=100), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("weather_alerts").select("id,farm_id,risk_level,alert_type,message,valid_for,issued_at").eq("farm_id", farm_id).order("issued_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "alerts": rows}
```

  Create `backend/tests/test_weather_api.py`:

```python
def test_weather_forecast_risk_alerts(client, fake_db, farm):
    f = client.get("/api/weather/forecast", params={"farm_id": farm["id"]}).json()
    assert len(f["daily"]) == 7 and f["forecast_method"] == "api" and f["daily"][0]["confidence_label"] == "high"
    r = client.get("/api/weather/risk", params={"farm_id": farm["id"]}).json()
    assert r["risk_level"] in ("high", "severe") and r["method"] == "rules"
    first = len(fake_db.tables["notifications"])
    assert first >= 2
    client.get("/api/weather/risk", params={"farm_id": farm["id"]})
    assert len(fake_db.tables["notifications"]) == first                     # no duplicate alerts
    assert client.get("/api/weather/alerts", params={"farm_id": farm["id"]}).json()["count"] >= 2
```

- **Verify:** `python -m pytest -q` prints `4 passed`. Then live, with the server running and `$token` from B-10 (replace `FARM_ID` with the id returned in B-10):
  ```powershell
  curl.exe -s -H "Authorization: Bearer $token" "http://localhost:8000/api/weather/forecast?farm_id=FARM_ID"
  curl.exe -s -H "Authorization: Bearer $token" "http://localhost:8000/api/weather/risk?farm_id=FARM_ID"
  curl.exe -s -H "Authorization: Bearer $token" "http://localhost:8000/api/weather/alerts?farm_id=FARM_ID"
  ```
  Expected: 7 `daily` items each with `confidence_label`; a `risk_level`; an `alerts` list (empty in dry weather).

### Step W-07: Weather page

- Do step **P-04** in `10-frontend.md` (replaces the "Coming Soon" page).
- **Verify:** as described in P-04.

---

## 3. Periodic retraining (deck mitigation "retrain regularly")

Retraining is manual and documented, not automatic (assumption A10): once a term, or after a season with clearly wrong forecasts, a team member re-runs notebooks 03 and 04 with `END` set to the last complete month, replaces the four files in `backend/models/weather/`, commits and redeploys. `rain_lstm_meta.json` records the training period in `trained_on`; the weather page footer shows the forecast method so it is visible whether the LSTM is active.
