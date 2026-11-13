"""Create the four demo accounts (step D-06) and, later, the demo data through the API.

Addition to the plan (build brief section 2): accounts are created with the Supabase admin API using
SUPABASE_SECRET_KEY; roles/districts are set afterwards by SQL (see PROGRESS.md). Passwords come only from
backend/.env (DEMO_*_PASSWORD) and are never printed.

  python scripts/seed_demo.py accounts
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


if __name__ == "__main__":
    {"accounts": accounts}[sys.argv[1]]()
