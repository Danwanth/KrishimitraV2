def test_jobs_need_secret(client, fake_db, farm):
    assert client.post("/api/jobs/run/weather_alerts").status_code == 401
    r = client.post("/api/jobs/run/weather_alerts", headers={"X-Cron-Secret": "test-cron-secret"})
    assert r.status_code == 200 and r.json()["result"]["farms_checked"] == 1
    assert client.post("/api/jobs/run/nope", headers={"X-Cron-Secret": "test-cron-secret"}).status_code == 404
