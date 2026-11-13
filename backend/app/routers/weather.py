from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import alert_jobs, farm_context, forecast_model, weather_client

router = APIRouter(prefix="/api/weather", tags=["Weather and Risk"])


def _weather_or_503(farm: dict) -> dict:
    try:
        return farm_context.farm_weather(farm)
    except weather_client.WeatherUnavailable:
        raise HTTPException(status_code=503, detail="Weather data is temporarily unavailable. Please try again later.")


@router.get("/forecast")
def forecast(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user)
    w = _weather_or_503(farm)
    daily, method = forecast_model.blend_forecast(w["daily"], w.get("past_daily", []))
    return {"success": True, "farm_id": farm_id, "provider": w["provider"], "fetched_at": w["fetched_at"],
            "stale": w["stale"], "forecast_method": method, "current": w["current"], "daily": daily,
            "past_rain_mm": [d.get("rain_mm") or 0.0 for d in w.get("past_daily", [])]}


@router.get("/risk")
def risk(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user)
    w = _weather_or_503(farm)
    r = farm_context.farm_risk(farm, w)
    if farm["user_id"] == user.id:
        alert_jobs.save_weather_alerts(farm, w)          # opening the page also refreshes this farm's alerts
    return {"success": True, "farm_id": farm_id, "stale": w["stale"], **r}


@router.get("/alerts")
def alerts(farm_id: str, limit: int = Query(default=20, ge=1, le=100), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("weather_alerts").select("id,farm_id,risk_level,alert_type,message,valid_for,issued_at").eq("farm_id", farm_id).order("issued_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "alerts": rows}
