from app.services import scheme_recommender as sr


SCHEMES = [
    {"id": 1, "name": "Rubber Replanting Subsidy", "description": "Assistance for replanting rubber", "crops": ["Rubber"], "districts": ["Kottayam", "Idukki"], "benefit": "Rs 25000 per ha", "eligibility": "small growers"},
    {"id": 2, "name": "Pepper Rehabilitation", "description": "Support for black pepper vines affected by foot rot", "crops": ["Black Pepper"], "districts": ["All districts of Kerala"], "benefit": "planting material", "eligibility": "all farmers"},
    {"id": 3, "name": "Crop Insurance", "description": "Insurance cover against flood and wild animal damage", "crops": [], "districts": ["All districts of Kerala"], "benefit": "compensation", "eligibility": "all farmers"},
]


def test_rank_schemes():
    out = sr.rank_schemes(SCHEMES, {"crop_type": "pepper", "district": "Wayanad", "area_ha": 0.8}, "foot rot help", 3)
    assert [s["id"] for s in out][0] == 2
    assert out[-1]["id"] == 1 and "Meant for other crops" in out[-1]["reasons"]
    assert sr.rank_schemes(SCHEMES, {}, "", 2)[0]["score"] >= 0
