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

