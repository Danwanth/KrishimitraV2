from tests.conftest import FARMER, OFFICER


def test_forum_post_search_reply(client, as_user):
    as_user(FARMER)
    p = client.post("/api/forum/posts", json={"title": "Pepper vines wilting suddenly", "body": "Leaves turn yellow and the vine dies within two weeks after heavy rain.", "category": "pest_disease", "crop_type": "pepper"}).json()["post"]
    client.post("/api/forum/posts", json={"title": "Best time to tap rubber", "body": "When should tapping start in the morning for good latex yield?"})
    s = client.get("/api/forum/search", params={"q": "pepper vine wilting"}).json()
    assert s["method"] == "tfidf" and s["posts"][0]["id"] == p["id"] and "embedding" not in s["posts"][0]
    as_user(OFFICER)
    assert client.post("/api/forum/posts/%s/replies" % p["id"], json={"body": "This looks like foot rot."}).json()["reply"]["is_expert_answer"] is True
    assert client.get("/api/forum/posts/%s" % p["id"]).json()["post"]["reply_count"] == 1
