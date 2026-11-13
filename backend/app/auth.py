import time
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException

from .db import get_auth_client, get_db

ROLES = ("farmer", "officer", "cooperative", "admin")
_CACHE: dict[str, tuple[float, "CurrentUser"]] = {}
_CACHE_SECONDS = 60


@dataclass
class CurrentUser:
    id: str
    email: str | None
    role: str
    name: str | None
    district: str | None
    farmer_category: str | None

    @property
    def is_staff(self) -> bool:
        return self.role in ("officer", "admin")


def _claims(token: str) -> dict | None:
    """Verify the Supabase access token. Uses the project's JWKS (cached) for asymmetric
    keys and falls back to an Auth server call for legacy HS256 projects."""
    try:
        res = get_auth_client().auth.get_claims(jwt=token)
        return res["claims"] if res else None
    except Exception:
        return None


def get_current_user(authorization: str | None = Header(default=None)) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization[7:].strip()
    hit = _CACHE.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    claims = _claims(token)
    if not claims or not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    rows = get_db().table("profiles").select("id,name,role,district,farmer_category").eq("id", claims["sub"]).limit(1).execute().data
    p = rows[0] if rows else {}
    user = CurrentUser(id=claims["sub"], email=claims.get("email"), role=p.get("role") or "farmer",
                       name=p.get("name"), district=p.get("district"), farmer_category=p.get("farmer_category"))
    if len(_CACHE) > 1000:
        _CACHE.clear()
    _CACHE[token] = (time.time() + _CACHE_SECONDS, user)
    return user


def require_role(*roles: str):
    """Usage: user: CurrentUser = Depends(require_role("officer", "admin"))"""
    def dep(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="You do not have permission for this action")
        return user
    return dep


def clear_auth_cache() -> None:
    _CACHE.clear()
