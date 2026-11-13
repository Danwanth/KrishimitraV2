"""Print an access token for manual API testing.  Usage (from backend/):  python scripts/get_token.py
Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, TEST_EMAIL and TEST_PASSWORD in backend/.env."""
import os
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_PUBLISHABLE_KEY"])
session = client.auth.sign_in_with_password({"email": os.environ["TEST_EMAIL"], "password": os.environ["TEST_PASSWORD"]}).session
print(session.access_token)
