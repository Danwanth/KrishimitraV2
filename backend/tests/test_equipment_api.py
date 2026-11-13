from tests.conftest import FARMER, FARMER2, OFFICER


def test_equipment_booking_allocation(client, as_user):
    as_user(OFFICER)
    eq = client.post("/api/equipment", json={"name": "Power sprayer", "type": "sprayer", "district": "Idukki", "rate_per_day": 300}).json()["equipment"]
    url = "/api/equipment/%s/bookings" % eq["id"]
    assert client.post(url, json={"from_date": "2099-01-01", "to_date": "2099-01-03"}).status_code == 400   # own equipment
    as_user(FARMER)
    a = client.post(url, json={"from_date": "2099-01-01", "to_date": "2099-01-05"}).json()["booking"]
    assert a["total_cost"] == 1500 and a["status"] == "pending"
    assert client.post(url, json={"from_date": "2099-01-05", "to_date": "2099-01-01"}).status_code == 422
    as_user(FARMER2)
    b = client.post(url, json={"from_date": "2099-01-04", "to_date": "2099-01-06"}).json()["booking"]
    assert client.post("/api/equipment/%s/allocate" % eq["id"]).status_code == 403
    as_user(OFFICER)
    result = client.post("/api/equipment/%s/allocate" % eq["id"]).json()
    assert result["approved"] == [b["id"]] and result["rejected"] == [a["id"]]                              # marginal farmer first
    as_user(FARMER)
    assert client.post(url, json={"from_date": "2099-01-06", "to_date": "2099-01-07"}).status_code == 409
