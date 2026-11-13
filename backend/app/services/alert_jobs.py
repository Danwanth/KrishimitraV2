"""Background jobs. Each function is safe to run again at any time (idempotent)."""
from datetime import date, datetime, timedelta, timezone

import httpx

from ..config import get_settings
from ..db import get_db
from ..notify import notify
from . import risk_engine, weather_client

LEVEL_RANK = {"low": 0, "moderate": 1, "high": 2, "severe": 3}
LEVEL_SEVERITY = {"low": "info", "moderate": "warning", "high": "critical", "severe": "critical"}
ALERT_TITLES = {"heavy_rain": "Heavy rain alert", "flood": "Flood risk alert", "heat": "Heat alert",
                "wind": "Strong wind alert", "dry_spell": "Dry spell alert"}


def save_weather_alerts(farm: dict, weather: dict) -> int:
    """Create or escalate alerts for one farm. Returns the number of notifications sent."""
    db = get_db()
    past_rain = [d.get("rain_mm") or 0.0 for d in weather.get("past_daily", [])]
    sent = 0
    for a in risk_engine.alerts_from_forecast(weather["daily"], past_rain):
        key = "%s:%s:%s" % (farm["id"], a["alert_type"], a["valid_for"])
        existing = db.table("weather_alerts").select("id,risk_level").eq("dedupe_key", key).limit(1).execute().data
        if existing and LEVEL_RANK[a["risk_level"]] <= LEVEL_RANK[existing[0]["risk_level"]]:
            continue                                                    # same or lower level: already alerted
        if existing:
            db.table("weather_alerts").update({"risk_level": a["risk_level"], "message": a["message"]}).eq("id", existing[0]["id"]).execute()
            alert_id = existing[0]["id"]
        else:
            alert_id = db.table("weather_alerts").insert({"farm_id": farm["id"], "dedupe_key": key, **a}).execute().data[0]["id"]
        if notify(user_id=farm["user_id"], kind="weather", title="%s: %s" % (ALERT_TITLES[a["alert_type"]], farm["name"]),
                  body=a["message"], severity=LEVEL_SEVERITY[a["risk_level"]], farm_id=farm["id"],
                  ref_table="weather_alerts", ref_id=alert_id, dedupe_key="%s:%s" % (key, a["risk_level"])):
            sent += 1
    return sent


def run_weather_alerts() -> dict:
    farms = get_db().table("farms").select("id,user_id,name,latitude,longitude").execute().data
    done = sent = failed = 0
    for farm in farms:
        if farm.get("latitude") is None or farm.get("longitude") is None:
            continue
        try:
            sent += save_weather_alerts(farm, weather_client.get_weather(farm["latitude"], farm["longitude"]))
            done += 1
        except Exception as e:
            failed += 1
            print("weather alert job failed for farm", farm["id"], repr(e))
    return {"farms_checked": done, "farms_failed": failed, "notifications_sent": sent}


def run_camera_offline() -> dict:
    db = get_db()
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=get_settings().CAMERA_OFFLINE_MINUTES)).isoformat()
    cams = db.table("cameras").select("id,name,farm_id,last_seen_at,farms(user_id,name)").eq("status", "active").lt("last_seen_at", cutoff).execute().data
    for cam in cams:
        db.table("cameras").update({"status": "offline"}).eq("id", cam["id"]).execute()
        notify(user_id=cam["farms"]["user_id"], kind="wildlife", title="Camera offline: %s" % cam["name"],
               body="No signal from this camera for %d minutes. Wildlife monitoring is paused for it." % get_settings().CAMERA_OFFLINE_MINUTES,
               severity="warning", farm_id=cam["farm_id"], ref_table="cameras", ref_id=cam["id"],
               dedupe_key="camera_offline:%s:%s" % (cam["id"], date.today().isoformat()))
    return {"cameras_marked_offline": len(cams)}


def run_scheme_sync() -> dict:
    """Periodic refresh: check that each scheme's source page still answers. Content edits stay manual (admin UI)."""
    db = get_db()
    schemes = db.table("government_schemes").select("id,name,source_url").eq("is_active", True).execute().data
    ok = broken = 0
    for s in schemes:
        if not s.get("source_url"):
            continue
        try:
            r = httpx.get(s["source_url"], timeout=15, follow_redirects=True, headers={"User-Agent": get_settings().WEATHER_USER_AGENT})
            alive = r.status_code < 400
        except httpx.HTTPError:
            alive = False
        update = {"link_status": "ok" if alive else "broken", "last_checked_at": datetime.now(timezone.utc).isoformat()}
        if alive:
            update["last_verified"] = date.today().isoformat()
            ok += 1
        else:
            broken += 1
        db.table("government_schemes").update(update).eq("id", s["id"]).execute()
    if broken:
        week = date.today().strftime("%G-W%V")
        for admin in db.table("profiles").select("id").eq("role", "admin").execute().data:
            notify(user_id=admin["id"], kind="system", title="Scheme links need review",
                   body="%d scheme source link(s) did not open. Review them in Manage Schemes." % broken,
                   severity="warning", dedupe_key="scheme_sync:%s" % week)
    return {"links_ok": ok, "links_broken": broken}


def run_news_refresh() -> dict:
    from .news_fetcher import refresh_news      # imported here because news_fetcher.py is built in Module 4
    return refresh_news()


JOBS = {"weather_alerts": run_weather_alerts, "news_refresh": run_news_refresh,
        "scheme_sync": run_scheme_sync, "camera_offline": run_camera_offline}
