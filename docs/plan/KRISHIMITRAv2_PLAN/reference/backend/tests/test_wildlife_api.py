from tests.conftest import png_bytes


def test_wildlife_camera_event_dedupe(client, fake_db, farm):
    cam = client.post("/api/wildlife/cameras", json={"farm_id": farm["id"], "name": "Gate"}).json()
    key = cam["api_key"]
    assert key.startswith("kmcam_") and "api_key_hash" not in cam["camera"]
    post = lambda **h: client.post("/api/wildlife/events", headers=h, data={"animal": "elephant", "confidence": "0.82", "frames_confirmed": "3"},
                                   files={"file": ("snap.png", png_bytes(), "image/png")})
    assert post().status_code == 401
    assert post(**{"X-Camera-Key": "wrong"}).status_code == 401
    first = post(**{"X-Camera-Key": key})
    assert first.status_code == 201 and first.json()["duplicate"] is False
    assert post(**{"X-Camera-Key": key}).json()["duplicate"] is True
    events = client.get("/api/wildlife/events", params={"farm_id": farm["id"]}).json()
    assert events["count"] == 1 and events["events"][0]["cameras"]["name"] == "Gate"
    assert client.post("/api/wildlife/events/%s/acknowledge" % events["events"][0]["id"]).status_code == 200
    assert client.post("/api/wildlife/heartbeat", headers={"X-Camera-Key": key}).status_code == 200
