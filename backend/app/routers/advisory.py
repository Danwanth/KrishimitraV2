from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import advisory_engine, farm_context, weather_client

router = APIRouter(prefix="/api", tags=["Advisory"])


class CropAdvisoryRequest(BaseModel):
    soil_type: Literal["laterite", "loamy", "clay", "sandy"]
    rainfall: float = Field(ge=0, le=10000, description="Annual rainfall in mm")
    altitude: float = Field(ge=0, le=2700, description="Metres above sea level")


@router.post("/advisory")
def crop_recommendation(body: CropAdvisoryRequest, _: CurrentUser = Depends(get_current_user)):
    advisories = advisory_engine.recommend_crops(body.soil_type, body.rainfall, body.altitude)
    return {"success": True, "count": len(advisories), "advisories": advisories}


@router.get("/farms/{farm_id}/advisory")
def farm_advisory(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    """Evaluate the rule base for this farm now, save what fired (once per rule per day) and return it."""
    farm = get_farm_or_404(farm_id, user)
    weather = risk = None
    try:
        weather = farm_context.farm_weather(farm)
        risk = farm_context.farm_risk(farm, weather)
    except Exception as e:
        print("advisory without weather:", repr(e))
    now = datetime.now(weather_client.IST)
    ctx = farm_context.rule_context(farm, weather, risk)
    fired = advisory_engine.evaluate_rules(farm["crop_type"], now.month, ctx)
    if fired and farm["user_id"] == user.id:
        rows = [{"farm_id": farm_id, "type": r["type"], "severity": r["severity"], "message": r["message"],
                 "rule_id": r["rule_id"], "dedupe_key": "%s:%s:%s" % (farm_id, r["rule_id"], now.date().isoformat())}
                for r in fired]
        get_db().table("advisories").upsert(rows, on_conflict="dedupe_key", ignore_duplicates=True).execute()
    return {"success": True, "farm_id": farm_id, "crop_type": farm["crop_type"], "month": now.month,
            "weather_available": weather is not None, "weather_stale": bool(weather and weather["stale"]),
            "context": ctx, "count": len(fired), "advisories": fired}


@router.get("/farms/{farm_id}/advisories")
def advisory_history(farm_id: str, limit: int = Query(default=50, ge=1, le=200), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("advisories").select("id,type,severity,message,rule_id,created_at").eq("farm_id", farm_id).order("created_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "advisories": rows}
