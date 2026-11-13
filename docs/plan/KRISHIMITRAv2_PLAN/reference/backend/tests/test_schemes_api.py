def test_scheme_recommend_route_and_ranking(client, fake_db, farm):
    for s in [{"name": "Rubber Replanting Subsidy", "description": "replanting rubber", "crops": ["Rubber"], "districts": ["Kottayam"]},
              {"name": "Pepper Rehabilitation", "description": "black pepper foot rot support", "crops": ["Black Pepper"], "districts": ["All districts of Kerala"]}]:
        fake_db.table("government_schemes").insert(s).execute()
    r = client.get("/api/schemes/recommend", params={"farm_id": farm["id"], "query": "foot rot", "top_n": 5})
    assert r.status_code == 200 and r.json()["schemes"][0]["name"] == "Pepper Rehabilitation"
    assert client.get("/api/schemes/by-crop/pepper").json()["count"] == 1
    assert client.get("/api/schemes/999").status_code == 404
    assert client.post("/api/schemes/", json={"name": "New scheme"}).status_code == 403
