"""Create the four demo accounts (step D-06) and, later, the demo data through the API.

Addition to the plan (build brief section 2): accounts are created with the Supabase admin API using
SUPABASE_SECRET_KEY; roles/districts are set afterwards by SQL (see PROGRESS.md). Passwords come only from
backend/.env (DEMO_*_PASSWORD) and are never printed.

  python scripts/seed_demo.py accounts
  python scripts/seed_demo.py data      # forum posts, equipment, a camera, news (idempotent; goes through the real API)
"""
import sys
from pathlib import Path

from dotenv import dotenv_values
from supabase import create_client

ENV = dotenv_values(Path(__file__).resolve().parent.parent / ".env")

ACCOUNTS = [
    # key, email, password env var, display name
    ("farmer", "demo.farmer@example.com", "DEMO_FARMER_PASSWORD", "Demo Farmer"),
    ("farmer2", "demo.farmer2@example.com", "DEMO_FARMER2_PASSWORD", "Demo Farmer Two"),
    ("officer", "demo.officer@example.com", "DEMO_OFFICER_PASSWORD", "Demo Officer"),
    ("admin", "demo.admin@example.com", "DEMO_ADMIN_PASSWORD", "Demo Admin"),
]


def accounts() -> None:
    client = create_client(ENV["SUPABASE_URL"], ENV["SUPABASE_SECRET_KEY"])
    existing = {u.email for u in client.auth.admin.list_users()}
    for key, email, pw_var, name in ACCOUNTS:
        if email in existing:
            print("exists ", key, email)
            continue
        client.auth.admin.create_user({"email": email, "password": ENV[pw_var], "email_confirm": True,
                                       "user_metadata": {"name": name, "region": "Kerala"}})
        print("created", key, email)


def data() -> None:
    import os
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    for k, v in ENV.items():
        os.environ.setdefault(k, v or "")
    from fastapi.testclient import TestClient
    from app.main import app

    def token(email, pw_var):
        c = create_client(ENV["SUPABASE_URL"], ENV["SUPABASE_PUBLISHABLE_KEY"])
        return {"Authorization": "Bearer " + c.auth.sign_in_with_password({"email": email, "password": ENV[pw_var]}).session.access_token}

    farmer = token("demo.farmer@example.com", "DEMO_FARMER_PASSWORD")
    farmer2 = token("demo.farmer2@example.com", "DEMO_FARMER2_PASSWORD")
    officer = token("demo.officer@example.com", "DEMO_OFFICER_PASSWORD")
    api = TestClient(app)

    farms = api.get("/api/farms", headers=farmer).json()["farms"]
    if not farms:
        r = api.post("/api/farms", headers=farmer, json={"name": "Demo Rubber Estate", "crop_type": "rubber", "area_ha": 1.5, "district": "Idukki"})
        farms = [r.json().get("farm")]
    if not api.get("/api/farms", headers=farmer2).json()["farms"]:
        api.post("/api/farms", headers=farmer2, json={"name": "Demo Pepper Plot", "crop_type": "pepper", "area_ha": 0.6, "district": "Wayanad"})
    farm_id = farms[0]["id"]
    if not any(f["crop_type"] == "tea" for f in farms):      # the disease model covers coffee, tea, rubber, coconut (not pepper)
        api.post("/api/farms", headers=farmer, json={"name": "Demo Tea Plot", "crop_type": "tea", "area_ha": 1.0, "district": "Idukki"})

    if not api.get("/api/forum/posts", headers=farmer).json()["posts"]:
        posts = [
            (farmer, "Pepper leaves turning yellow after the rains", "My pepper vines show yellowing from the lower leaves since the monsoon began. Drainage is poor in one corner. What should I check first?", "pest_disease", "pepper"),
            (farmer2, "Elephants entering the plantation at night", "Wild elephants came through the boundary twice this month. Has anyone had success with fencing or early warning systems?", "wildlife", None),
            (farmer, "Best time for rubber tapping during heavy rain", "Should tapping be paused when rain continues for several days? Rain guards are not fitted yet.", "question", "rubber"),
        ]
        ids = []
        for h, t, b, c, crop in posts:
            r = api.post("/api/forum/posts", headers=h, json={"title": t, "body": b, "category": c, "crop_type": crop})
            ids.append(r.json()["post"]["id"])
        api.post(f"/api/forum/posts/{ids[0]}/replies", headers=officer, json={"body": "Check for waterlogging and Phytophthora foot rot. Improve drainage and consult your Krishi Bhavan before applying any fungicide."})
        api.post(f"/api/forum/posts/{ids[1]}/replies", headers=farmer, json={"body": "Solar fencing with a trench worked for a neighbour. Early warning from a camera would help a lot."})
        print("forum seeded")

    if not api.get("/api/equipment/mine", headers=farmer2).json()["equipment"]:
        for name, typ, desc, rate in [("Petrol sprayer 16 L", "sprayer", "Backpack sprayer, fuel not included.", 250), ("Brush cutter", "brush_cutter", "Two-stroke, with spare blade.", 400)]:
            api.post("/api/equipment", headers=farmer2, json={"name": name, "type": typ, "description": desc, "district": "Wayanad", "rate_per_day": rate})
        print("equipment seeded")

    if not api.get("/api/wildlife/cameras", headers=farmer, params={"farm_id": farm_id}).json()["cameras"]:
        api.post("/api/wildlife/cameras", headers=farmer, json={"farm_id": farm_id, "name": "Boundary gate"})
        print("camera seeded (key not kept; rotate it from the Cameras page when connecting a device)")

    r = api.post("/api/jobs/run/news_refresh", headers={"x-cron-secret": ENV.get("CRON_SECRET", "")})
    print("news_refresh", r.status_code, str(r.json())[:200])


if __name__ == "__main__":
    {"accounts": accounts, "data": data}[sys.argv[1]]()
