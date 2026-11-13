"""Create in-app notifications (table `notifications`) and optionally push them."""
import time
import uuid

import httpx

from .config import get_settings
from .db import get_db

PUSH_SEVERITIES = ("warning", "critical")
PUSH_ATTEMPTS = 3


def _post_with_retry(url: str, **kwargs) -> bool:
    for attempt in range(PUSH_ATTEMPTS):
        try:
            r = httpx.post(url, timeout=10, **kwargs)
            if r.status_code < 400:
                return True
            if r.status_code < 500 and r.status_code != 429:
                return False                       # our request is wrong: do not retry
        except httpx.HTTPError:
            pass
        time.sleep(2 ** attempt)                   # 1 s, 2 s, 4 s
    return False


def _push(profile: dict, title: str, body: str, severity: str) -> list[str]:
    s = get_settings()
    sent = []
    if profile.get("ntfy_topic"):
        ok = _post_with_retry("%s/%s" % (s.NTFY_BASE_URL.rstrip("/"), profile["ntfy_topic"]),
                              content=body.encode("utf-8"),
                              headers={"Title": title.encode("ascii", "ignore").decode(),
                                       "Priority": "urgent" if severity == "critical" else "high",
                                       "Tags": "seedling"})
        if ok:
            sent.append("ntfy")
    if profile.get("expo_push_token"):
        ok = _post_with_retry("https://exp.host/--/api/v2/push/send",
                              json={"to": profile["expo_push_token"], "title": title, "body": body, "sound": "default"})
        if ok:
            sent.append("expo")
    return sent


def notify(user_id: str, kind: str, title: str, body: str, severity: str = "info", farm_id: str | None = None,
           ref_table: str | None = None, ref_id: str | None = None, dedupe_key: str | None = None) -> dict | None:
    """Insert one notification. Returns the row, or None when (user_id, dedupe_key) already exists."""
    db = get_db()
    row = {"user_id": user_id, "kind": kind, "title": title, "body": body, "severity": severity,
           "farm_id": farm_id, "ref_table": ref_table, "ref_id": ref_id,
           "dedupe_key": dedupe_key or str(uuid.uuid4())}
    data = db.table("notifications").upsert(row, on_conflict="user_id,dedupe_key", ignore_duplicates=True).execute().data
    if not data:
        return None
    saved = data[0]
    if get_settings().ENABLE_PUSH and severity in PUSH_SEVERITIES:
        prof = db.table("profiles").select("ntfy_topic,expo_push_token").eq("id", user_id).limit(1).execute().data
        channels = _push(prof[0], title, body, severity) if prof else []
        if channels:
            db.table("notifications").update({"delivered_channels": ["in_app"] + channels}).eq("id", saved["id"]).execute()
    return saved


def notify_officers(district: str | None, **kwargs) -> int:
    """Notify officers of one district; if that district has no officer, notify every officer."""
    db = get_db()
    officers = db.table("profiles").select("id,district").eq("role", "officer").execute().data
    local = [o for o in officers if district and o.get("district") == district]
    count = 0
    for o in (local or officers):
        if notify(user_id=o["id"], **kwargs):
            count += 1
    return count
