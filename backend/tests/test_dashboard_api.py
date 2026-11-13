def test_dashboard_has_every_section(client, farm):
    dash = client.get("/api/farms/%s/dashboard" % farm["id"]).json()
    assert dash["success"] and dash["farm"]["id"] == farm["id"]
    assert dash["risk"]["risk_level"] in ("low", "moderate", "high", "severe")
    assert dash["weather"]["today"]["rain_mm"] == 150.0
    assert dash["advisories"] and dash["wildlife"] == {"events_last_24h": 0, "recent": []}
    assert dash["disease_reports"] == [] and dash["unread_notifications"] == 0
