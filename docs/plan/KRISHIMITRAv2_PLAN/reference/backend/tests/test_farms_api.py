from tests.conftest import FARMER2, OFFICER


def test_requires_token(client):
    assert client.get("/api/farms").status_code == 401


def test_farm_crud_and_ownership(client, as_user, farm):
    assert farm["latitude"] == 9.85 and farm["altitude_m"] == 900.0
    assert client.get("/api/farms").json()["count"] == 1
    assert client.patch("/api/farms/%s" % farm["id"], json={"area_ha": 1.5}).json()["farm"]["area_ha"] == 1.5
    assert client.post("/api/farms", json={"name": "x", "crop_type": "mango", "area_ha": 1, "district": "Idukki"}).status_code == 422
    as_user(FARMER2)
    assert client.get("/api/farms/%s" % farm["id"]).status_code == 403
    as_user(OFFICER)
    assert client.get("/api/farms/%s" % farm["id"]).status_code == 200
    assert client.delete("/api/farms/%s" % farm["id"]).status_code == 403
