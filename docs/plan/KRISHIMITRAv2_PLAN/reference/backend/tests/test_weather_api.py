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
