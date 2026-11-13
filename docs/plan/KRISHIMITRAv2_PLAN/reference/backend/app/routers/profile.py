import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import CurrentUser, clear_auth_cache, get_current_user, require_role
from ..config import get_settings
from ..db import get_db

router = APIRouter(prefix="/api", tags=["Profile"])
PROFILE_COLUMNS = "id,name,role,region,district,phone,farmer_category,expertise,ntfy_topic,created_at"


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    region: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=50)
    farmer_category: Literal["marginal", "small", "other"] | None = None
    expertise: str | None = Field(default=None, max_length=1000)
    expo_push_token: str | None = Field(default=None, max_length=200)


class RoleUpdate(BaseModel):
    role: Literal["farmer", "officer", "cooperative", "admin"]


def _profile(user_id: str) -> dict:
    rows = get_db().table("profiles").select(PROFILE_COLUMNS).eq("id", user_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Profile not found")
    return rows[0]


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user)):
    return {"success": True, "user": {**_profile(user.id), "email": user.email}}


@router.patch("/me")
def update_me(body: ProfileUpdate, user: CurrentUser = Depends(get_current_user)):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    if changes.get("expertise"):
        try:                                   # embeddings.py is built later (Module 4); until then store no vector
            from ..services import embeddings
            vec = embeddings.embed([changes["expertise"]])
        except ImportError:
            vec = None
        changes["expertise_embedding"] = vec[0] if vec else None
    get_db().table("profiles").update(changes).eq("id", user.id).execute()
    clear_auth_cache()
    return {"success": True, "user": {**_profile(user.id), "email": user.email}}


@router.post("/me/ntfy-topic")
def create_ntfy_topic(user: CurrentUser = Depends(get_current_user)):
    topic = "km-" + secrets.token_hex(16)
    get_db().table("profiles").update({"ntfy_topic": topic}).eq("id", user.id).execute()
    return {"success": True, "topic": topic, "subscribe_url": "%s/%s" % (get_settings().NTFY_BASE_URL.rstrip("/"), topic)}


@router.get("/admin/users")
def list_users(role: str | None = None, _: CurrentUser = Depends(require_role("admin"))):
    q = get_db().table("profiles").select(PROFILE_COLUMNS).order("created_at", desc=True).limit(500)
    if role:
        q = q.eq("role", role)
    users = q.execute().data
    return {"success": True, "count": len(users), "users": users}


@router.patch("/admin/users/{user_id}/role")
def set_role(user_id: str, body: RoleUpdate, admin: CurrentUser = Depends(require_role("admin"))):
    if user_id == admin.id and body.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")
    data = get_db().table("profiles").update({"role": body.role}).eq("id", user_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="User not found")
    clear_auth_cache()
    return {"success": True, "user_id": user_id, "role": body.role}
