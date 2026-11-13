import io
import os

os.environ.update({"SUPABASE_URL": "https://test.supabase.co", "SUPABASE_SECRET_KEY": "test-secret",
                   "ENABLE_SCHEDULER": "false", "ENABLE_SEMANTIC_SEARCH": "false", "ENABLE_PUSH": "false",
                   "CRON_SECRET": "test-cron-secret"})

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import auth, db
from app.auth import CurrentUser
from app.main import app
from tests.fake_supabase import FakeSupabase

FARMER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="farmer@test.in", role="farmer", name="Test Farmer", district="Idukki", farmer_category="small")
FARMER2 = CurrentUser(id="22222222-2222-2222-2222-222222222222", email="farmer2@test.in", role="farmer", name="Second Farmer", district="Wayanad", farmer_category="marginal")
OFFICER = CurrentUser(id="33333333-3333-3333-3333-333333333333", email="officer@test.in", role="officer", name="Test Officer", district="Idukki", farmer_category=None)


def png_bytes(color=(40, 160, 60)):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color).save(buf, format="PNG")
    return buf.getvalue()


def fake_weather(rain=(150.0, 120.0, 90.0, 10.0, 0.0, 0.0, 0.0)):
    def provider(lat, lon):
        days = [{"date": "2099-08-%02d" % (i + 1), "rain_mm": mm, "rain_probability_pct": 90, "tmax_c": 29.0, "tmin_c": 22.0,
                 "humidity_pct": 92, "wind_kmh": 25.0, "weather_code": 63} for i, mm in enumerate(rain)]
        past = [{"date": "2099-07-%02d" % (i + 1), "rain_mm": 20.0, "tmax_c": 29.0, "tmin_c": 22.0, "humidity_pct": 90,
                 "wind_kmh": 15.0, "weather_code": 61, "rain_probability_pct": None} for i in range(30)]
        return {"provider": "open-meteo", "current": {"temperature_c": 25.0, "humidity_pct": 92, "rain_mm": 2.0, "wind_kmh": 12.0, "weather_code": 63},
                "past_daily": past, "daily": days}
    return provider


@pytest.fixture
def fake_db(monkeypatch):
    fake = FakeSupabase()
    for u in (FARMER, FARMER2, OFFICER):
        fake.tables.setdefault("profiles", []).append({"id": u.id, "name": u.name, "role": u.role, "district": u.district,
                                                       "farmer_category": u.farmer_category, "expertise": None})
    monkeypatch.setattr(db, "create_client", lambda url, key: fake)
    db.get_db.cache_clear()
    auth.clear_auth_cache()
    try:                                             # these service files appear later in the build
        from app.services import geo
        monkeypatch.setattr(geo, "get_elevation", lambda lat, lon: 900.0)
        from app.services import weather_client
        monkeypatch.setattr(weather_client, "_open_meteo", fake_weather())
    except ImportError:
        pass
    yield fake
    db.get_db.cache_clear()
    app.dependency_overrides.clear()


@pytest.fixture
def client(fake_db):
    return TestClient(app)


@pytest.fixture
def as_user():
    """as_user(FARMER) makes every following request act as that user."""
    def switch(user: CurrentUser):
        app.dependency_overrides[auth.get_current_user] = lambda: user
    return switch


@pytest.fixture
def farm(client, as_user):
    as_user(FARMER)
    r = client.post("/api/farms", json={"name": "Hill Plot", "crop_type": "pepper", "area_ha": 0.8, "district": "Idukki"})
    assert r.status_code == 201, r.text
    return r.json()["farm"]
