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
