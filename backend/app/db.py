from functools import lru_cache

from supabase import Client, create_client

from .config import get_settings


@lru_cache
def get_db() -> Client:
    """Service-role client. Bypasses RLS, so every router must check ownership itself."""
    s = get_settings()
    return create_client(s.SUPABASE_URL, s.SUPABASE_SECRET_KEY)


@lru_cache
def get_auth_client() -> Client:
    """Separate client used only to verify user tokens, so get_db() never carries a user session."""
    s = get_settings()
    return create_client(s.SUPABASE_URL, s.SUPABASE_SECRET_KEY)
