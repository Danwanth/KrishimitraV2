from app.services import advisory_engine as ae


def test_recommend_crops_low_altitude():
    out = ae.recommend_crops("laterite", 2500, 100)
    names = [c["crop"] for c in out]
    assert names[0] in ("Rubber", "Black Pepper")
    assert "Tea" not in names and "Cardamom" not in names
    assert all(set(c) >= {"crop", "match_quality", "suitability_notes", "recommended_varieties"} for c in out)


def test_recommend_crops_high_altitude():
    names = [c["crop"] for c in ae.recommend_crops("loamy", 3000, 1200)]
    assert "Rubber" not in names and {"Tea", "Cardamom", "Coffee"} <= set(names)


def test_rules_fire_and_skip():
    fired = ae.evaluate_rules("pepper", 6, {"rain_3d_mm": 150, "rain_1d_mm": 80})
    ids = [r["rule_id"] for r in fired]
    assert "PEP-01" in ids and "PEP-02" in ids and "GEN-01" not in ids
    assert not any(i.startswith("RUB") for i in ids)
    assert ae.evaluate_rules("pepper", 6, {}) and "PEP-02" not in [r["rule_id"] for r in ae.evaluate_rules("pepper", 6, {})]
