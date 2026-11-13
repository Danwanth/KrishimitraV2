import numpy as np
from app.services import disease_model
from tests.conftest import FARMER, OFFICER, png_bytes


def _fake_model(probs):
    classes = ["pepper__healthy", "pepper__foot_rot", "coffee__leaf_rust"]
    return lambda: ("plantation_onnx", lambda img: np.array(probs), classes)


def test_disease_diagnosed_then_referred_then_reviewed(client, as_user, fake_db, farm, monkeypatch):
    cat = fake_db.table("disease_catalog").insert({"crop_type": "pepper", "disease_name": "Foot rot (quick wilt)", "class_key": "pepper__foot_rot",
                                                   "symptoms": "s", "treatment": "t", "prevention": "p", "is_healthy": False}).execute().data[0]
    monkeypatch.setattr(disease_model, "_load", _fake_model([0.05, 0.90, 0.05]))
    files = {"file": ("leaf.png", png_bytes(), "image/png")}
    r = client.post("/api/disease/predict", files=files, data={"farm_id": farm["id"]}).json()
    assert r["status"] == "diagnosed" and r["prediction"] == "Foot rot (quick wilt)" and r["treatment"]["treatment"] == "t"
    monkeypatch.setattr(disease_model, "_load", _fake_model([0.45, 0.50, 0.05]))
    r = client.post("/api/disease/predict", files={"file": ("leaf.png", png_bytes(), "image/png")}, data={"farm_id": farm["id"]}).json()
    assert r["status"] == "referred" and r["treatment"] is None
    assert client.post("/api/disease/predict", files={"file": ("a.txt", b"hello", "text/plain")}).status_code == 400
    assert client.get("/api/officer/reviews").status_code == 403
    as_user(OFFICER)
    queue = client.get("/api/officer/reviews").json()
    assert queue["count"] == 1 and queue["reviews"][0]["image_url"].startswith("https://")
    rid = queue["reviews"][0]["id"]
    assert client.post("/api/officer/reviews/%s" % rid, json={"disease_id": cat["id"], "notes": "Confirmed foot rot."}).status_code == 200
    assert client.post("/api/officer/reviews/%s" % rid, json={"notes": "again"}).status_code == 409
    as_user(FARMER)
    assert client.get("/api/disease/reports/%s" % rid).json()["report"]["status"] == "reviewed"
    kinds = [n["title"] for n in client.get("/api/notifications").json()["notifications"]]
    assert "Officer reviewed your leaf photo" in kinds
