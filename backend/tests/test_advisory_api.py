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
