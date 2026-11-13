from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from ..auth import CurrentUser, get_current_user
from ..common import BUCKET_WILDLIFE, get_farm_or_404, signed_url
from ..db import get_db
from ..services import advisory_engine, farm_context, weather_client

router = APIRouter(prefix="/api/farms", tags=["Dashboard"])


@router.get("/{farm_id}/dashboard")
def farm_dashboard(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    """One call for the home screen. Every section degrades to null/[] instead of failing the request."""
    farm = get_farm_or_404(farm_id, user)
    db = get_db()
    weather = risk = None
    try:
        weather = farm_context.farm_weather(farm)
        risk = farm_context.farm_risk(farm, weather)
    except Exception as e:
        print("dashboard weather unavailable:", repr(e))
    month = datetime.now(weather_client.IST).month
    advisories = advisory_engine.evaluate_rules(farm["crop_type"], month, farm_context.rule_context(farm, weather, risk))[:3]
    since = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    events = db.table("wildlife_events").select("id,animal,confidence,image_path,detected_at,acknowledged").eq("farm_id", farm_id).order("detected_at", desc=True).limit(3).execute().data
    for e in events:
        e["image_url"] = signed_url(BUCKET_WILDLIFE, e.pop("image_path", None))
    events_24h = db.table("wildlife_events").select("id", count="exact").eq("farm_id", farm_id).gte("detected_at", since).execute().count
    return {
        "success": True,
        "farm": farm,
        "weather": None if not weather else {"today": weather["daily"][0] if weather["daily"] else None, "current": weather["current"],
                                             "stale": weather["stale"], "provider": weather["provider"]},
        "risk": None if not risk else {k: risk[k] for k in ("risk_level", "risk_score", "reasons", "method")},
        "weather_alerts": db.table("weather_alerts").select("*").eq("farm_id", farm_id).order("issued_at", desc=True).limit(3).execute().data,
        "wildlife": {"events_last_24h": events_24h or 0, "recent": events},
        "disease_reports": db.table("disease_reports").select("id,predicted_class,confidence,status,created_at").eq("farm_id", farm_id).order("created_at", desc=True).limit(3).execute().data,
        "advisories": advisories,
        "unread_notifications": db.table("notifications").select("id", count="exact").eq("user_id", user.id).eq("is_read", False).execute().count or 0,
    }
