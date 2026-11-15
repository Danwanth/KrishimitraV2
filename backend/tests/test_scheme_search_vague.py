"""Vague, misspelt and Malayalam-word searches over the real seeded scheme list."""
import json
from pathlib import Path

import pytest

from app.services import scheme_recommender as sr

DATA = Path(__file__).resolve().parents[2] / "docs" / "research" / "govt_schemes" / "schemes.json"
SCHEMES = [{**s, "id": i + 1} for i, s in enumerate(json.loads(DATA.read_text(encoding="utf-8"))["schemes"])]


def top(query: str, n: int = 3, profile: dict | None = None) -> list[str]:
    return [s["name"] for s in sr.rank_schemes(SCHEMES, profile or {}, query, n)]


@pytest.mark.parametrize("query, expected", [
    ("aana nashippichu", "Wild Animals"),               # Malayalam: elephant destroyed (crop)
    ("wild pig ate my tapioca", "Wild Animals"),
    ("need a loan", "Kisan Credit Card"),
    ("vaypa", "Kisan Credit Card"),
    ("insurence", "Insurance"),                          # typo
    ("pension when I am old", "Pension"),
    ("water for summer", "Irrigation"),
    ("solar motor", "PM-KUSUM"),
    ("coconut climber fell from tree", "Kera Suraksha"),
    ("flood destroyed my crop", "Calamity"),
])
def test_vague_queries_find_the_right_scheme(query, expected):
    assert any(expected.lower() in name.lower() for name in top(query)), (query, top(query))


def test_interpret_query_corrects_typos_and_adds_synonyms():
    out = sr.interpret_query("insurence for elephent damage", SCHEMES)
    assert out["corrected"].get("insurence") == "insurance"
    assert out["corrected"].get("elephent") == "elephant"
    assert "compensation" in out["added"]


def test_malayalam_crop_word_is_not_misread():
    out = sr.interpret_query("aana vazha nashippichu", SCHEMES)
    assert "vazha" not in out["corrected"]                 # banana, not "mazha" (rain)


def test_typed_need_beats_crop_profile():
    pepper_farm = {"crop_type": "pepper", "district": "Idukki", "area_ha": 1.2}
    assert "Wild Animals" in top("aana vazha nashippichu", 1, pepper_farm)[0]
    assert "Kisan Credit Card" in top("need a loan", 1, pepper_farm)[0]


def test_crop_profile_still_ranks_crop_schemes_first():
    names = top("replanting", 3, {"crop_type": "coffee", "district": "Wayanad"})
    assert any("Coffee" in n for n in names)
