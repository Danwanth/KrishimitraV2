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
