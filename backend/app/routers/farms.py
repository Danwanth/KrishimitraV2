from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import geo

router = APIRouter(prefix="/api/farms", tags=["Farms"])
Crop = Literal["rubber", "pepper", "cardamom", "coffee", "tea", "nutmeg", "coconut"]
Soil = Literal["laterite", "loamy", "clay", "sandy"]


class FarmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    crop_type: Crop
    area_ha: float = Field(gt=0, le=10000)
    district: str = Field(min_length=1, max_length=50)
    location_name: str | None = Field(default=None, max_length=150)
    latitude: float | None = Field(default=None, ge=8.0, le=13.0)
    longitude: float | None = Field(default=None, ge=74.5, le=77.6)
    altitude_m: float | None = Field(default=None, ge=0, le=2700)
    soil_type: Soil | None = None


class FarmUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    crop_type: Crop | None = None
    area_ha: float | None = Field(default=None, gt=0, le=10000)
    district: str | None = Field(default=None, min_length=1, max_length=50)
    location_name: str | None = Field(default=None, max_length=150)
    latitude: float | None = Field(default=None, ge=8.0, le=13.0)
    longitude: float | None = Field(default=None, ge=74.5, le=77.6)
    altitude_m: float | None = Field(default=None, ge=0, le=2700)
    soil_type: Soil | None = None


def _fill_location(row: dict) -> dict:
    """Missing coordinates -> district centre. Missing altitude -> elevation API (may stay None)."""
    if row.get("district") not in geo.DISTRICTS:
        raise HTTPException(status_code=400, detail="Unknown district. Use one of the 14 Kerala districts.")
    if row.get("latitude") is None or row.get("longitude") is None:
        row["latitude"], row["longitude"] = geo.district_point(row["district"])
    if row.get("altitude_m") is None:
        row["altitude_m"] = geo.get_elevation(row["latitude"], row["longitude"])
    return row


@router.get("")
def list_farms(user: CurrentUser = Depends(get_current_user)):
    farms = get_db().table("farms").select("*").eq("user_id", user.id).order("created_at").execute().data
    return {"success": True, "count": len(farms), "farms": farms}


@router.post("", status_code=201)
def create_farm(body: FarmCreate, user: CurrentUser = Depends(get_current_user)):
    row = _fill_location({**body.model_dump(), "user_id": user.id})
    farm = get_db().table("farms").insert(row).execute().data[0]
    return {"success": True, "farm": farm}


@router.get("/{farm_id}")
def get_farm(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    return {"success": True, "farm": get_farm_or_404(farm_id, user)}


@router.patch("/{farm_id}")
def update_farm(farm_id: str, body: FarmUpdate, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user, write=True)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    if "district" in changes and "latitude" not in changes:
        changes["latitude"] = changes["longitude"] = changes["altitude_m"] = None
    merged = _fill_location({**farm, **changes})
    changes.update({k: merged[k] for k in ("latitude", "longitude", "altitude_m")})
    updated = get_db().table("farms").update(changes).eq("id", farm_id).execute().data[0]
    return {"success": True, "farm": updated}


@router.delete("/{farm_id}")
def delete_farm(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user, write=True)
    get_db().table("farms").delete().eq("id", farm_id).execute()
    return {"success": True, "deleted_id": farm_id}

