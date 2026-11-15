from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user, require_role
from ..common import get_farm_or_404
from ..db import get_db
from ..services import scheme_recommender

router = APIRouter(prefix="/api/schemes", tags=["Government Schemes"])
TABLE = "government_schemes"


class SchemeIn(BaseModel):
    name: str = Field(min_length=3, max_length=300)
    level: str | None = None
    description: str | None = None
    purpose: str | None = None
    department: str | None = None
    category: str | None = None
    benefit: str | None = None
    eligibility: str | None = None
    how_to_apply: list[str] = []
    crops: list[str] = []
    districts: list[str] = []
    documents: list[str] = []
    keywords: list[str] = []
    application_url: str | None = None
    source_url: str | None = None
    is_active: bool = True


class SchemeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=300)
    level: str | None = None
    description: str | None = None
    purpose: str | None = None
    department: str | None = None
    category: str | None = None
    benefit: str | None = None
    eligibility: str | None = None
    how_to_apply: list[str] | None = None
    crops: list[str] | None = None
    districts: list[str] | None = None
    documents: list[str] | None = None
    keywords: list[str] | None = None
    application_url: str | None = None
    source_url: str | None = None
    is_active: bool | None = None


def _active() -> list[dict]:
    return get_db().table(TABLE).select("*").eq("is_active", True).order("id").execute().data


@router.get("/")
def get_schemes():
    schemes = _active()
    return {"success": True, "count": len(schemes), "schemes": schemes}


# IMPORTANT: this route must stay ABOVE "/{scheme_id}". Otherwise FastAPI tries to read
# "recommend" as an integer id and answers 422.
@router.get("/recommend")
def recommend_schemes(query: str = Query(default="", max_length=300), farm_id: str | None = None,
                      top_n: int = Query(default=10, ge=1, le=50), user: CurrentUser = Depends(get_current_user)):
    profile = {"district": user.district, "farmer_category": user.farmer_category}
    if farm_id:
        farm = get_farm_or_404(farm_id, user)
        profile.update({"crop_type": farm["crop_type"], "district": farm["district"], "area_ha": farm["area_ha"]})
    schemes = _active()
    ranked = scheme_recommender.rank_schemes(schemes, profile, query, top_n)
    understood = scheme_recommender.interpret_query(query, schemes) if query.strip() else None
    return {"success": True, "count": len(ranked), "profile_used": profile, "query": query,
            "understood": understood, "schemes": ranked}


@router.get("/by-crop/{crop}")
def get_schemes_by_crop(crop: str):
    wanted = scheme_recommender.CROP_ALIASES.get(crop.lower(), [crop.lower()])
    schemes = [s for s in _active() if any(c.lower() in wanted for c in (s.get("crops") or []))]
    return {"success": True, "count": len(schemes), "schemes": schemes}


@router.get("/{scheme_id}")
def get_scheme(scheme_id: int):
    rows = get_db().table(TABLE).select("*").eq("id", scheme_id).eq("is_active", True).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "scheme": rows[0]}


@router.post("/", status_code=201)
def create_scheme(body: SchemeIn, _: CurrentUser = Depends(require_role("officer", "admin"))):
    row = {**body.model_dump(), "last_verified": date.today().isoformat()}
    return {"success": True, "scheme": get_db().table(TABLE).insert(row).execute().data[0]}


@router.patch("/{scheme_id}")
def update_scheme(scheme_id: int, body: SchemeUpdate, _: CurrentUser = Depends(require_role("officer", "admin"))):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    changes["last_verified"] = date.today().isoformat()
    data = get_db().table(TABLE).update(changes).eq("id", scheme_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "scheme": data[0]}


@router.delete("/{scheme_id}")
def deactivate_scheme(scheme_id: int, _: CurrentUser = Depends(require_role("officer", "admin"))):
    data = get_db().table(TABLE).update({"is_active": False}).eq("id", scheme_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Government scheme not found")
    return {"success": True, "deactivated_id": scheme_id}
