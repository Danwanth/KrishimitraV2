from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import CurrentUser, get_current_user
from ..db import get_db

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(unread_only: bool = False, limit: int = Query(default=30, ge=1, le=100),
                       user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    q = db.table("notifications").select("id,kind,title,body,severity,farm_id,ref_table,ref_id,is_read,created_at").eq("user_id", user.id)
    if unread_only:
        q = q.eq("is_read", False)
    rows = q.order("created_at", desc=True).limit(limit).execute().data
    unread = db.table("notifications").select("id", count="exact").eq("user_id", user.id).eq("is_read", False).limit(1).execute().count or 0
    return {"success": True, "count": len(rows), "unread_count": unread, "notifications": rows}


@router.post("/read-all")
def read_all(user: CurrentUser = Depends(get_current_user)):
    get_db().table("notifications").update({"is_read": True}).eq("user_id", user.id).eq("is_read", False).execute()
    return {"success": True}


@router.post("/{notification_id}/read")
def read_one(notification_id: str, user: CurrentUser = Depends(get_current_user)):
    data = get_db().table("notifications").update({"is_read": True}).eq("id", notification_id).eq("user_id", user.id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"success": True, "notification_id": notification_id}
