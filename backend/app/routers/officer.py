from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, require_role
from ..common import BUCKET_LEAF, now_iso, signed_url
from ..db import get_db
from ..notify import notify

router = APIRouter(prefix="/api/officer", tags=["Officer"])
Staff = Depends(require_role("officer", "admin"))


class ReviewIn(BaseModel):
    disease_id: str | None = Field(default=None, description="disease_catalog.id chosen by the officer; null = cannot identify")
    notes: str = Field(min_length=3, max_length=2000)


@router.get("/reviews")
def review_queue(status: Literal["referred", "reviewed"] = "referred", district: str | None = None,
                 limit: int = Query(default=50, ge=1, le=200), user: CurrentUser = Staff):
    rows = get_db().table("disease_reports").select(
        "id,farm_id,user_id,predicted_class,confidence,status,top_predictions,image_path,officer_notes,officer_disease_id,reviewed_at,created_at,"
        "farms(name,crop_type,district,location_name)").eq("status", status).order("created_at", desc=(status == "reviewed")).limit(limit).execute().data
    wanted = district or (user.district if user.role == "officer" else None)
    if wanted:
        local = [r for r in rows if (r.get("farms") or {}).get("district") == wanted]
        rows = local if (local or district) else rows       # officer with no local cases sees all
    for r in rows:
        r["image_url"] = signed_url(BUCKET_LEAF, r.pop("image_path", None))
    return {"success": True, "count": len(rows), "reviews": rows}


@router.post("/reviews/{report_id}")
def submit_review(report_id: str, body: ReviewIn, user: CurrentUser = Staff):
    db = get_db()
    rows = db.table("disease_reports").select("id,user_id,farm_id,status").eq("id", report_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Disease report not found")
    if rows[0]["status"] != "referred":
        raise HTTPException(status_code=409, detail="This report is not waiting for review")
    name = None
    if body.disease_id:
        cat = db.table("disease_catalog").select("id,disease_name").eq("id", body.disease_id).limit(1).execute().data
        if not cat:
            raise HTTPException(status_code=400, detail="Unknown disease_id")
        name = cat[0]["disease_name"]
    updated = db.table("disease_reports").update({"status": "reviewed", "officer_id": user.id, "officer_disease_id": body.disease_id,
                                                  "officer_notes": body.notes, "reviewed_at": now_iso()}).eq("id", report_id).execute().data[0]
    notify(user_id=rows[0]["user_id"], kind="disease", title="Officer reviewed your leaf photo",
           body=("Diagnosis: %s. " % name if name else "") + body.notes[:300], severity="warning", farm_id=rows[0]["farm_id"],
           ref_table="disease_reports", ref_id=report_id, dedupe_key="disease_reviewed:%s" % report_id)
    return {"success": True, "report": {k: updated[k] for k in ("id", "status", "officer_disease_id", "officer_notes", "reviewed_at")}}


@router.get("/summary")
def summary(user: CurrentUser = Staff):
    db = get_db()
    count = lambda table, **eq: _count(db, table, eq)
    return {"success": True, "summary": {
        "pending_reviews": count("disease_reports", status="referred"),
        "reviewed_total": count("disease_reports", status="reviewed"),
        "farms_total": count("farms"),
        "farmers_total": count("profiles", role="farmer"),
        "active_schemes": count("government_schemes", is_active=True),
        "broken_scheme_links": count("government_schemes", link_status="broken"),
    }}


def _count(db, table: str, eq: dict) -> int:
    q = db.table(table).select("id", count="exact")
    for k, v in eq.items():
        q = q.eq(k, v)
    return q.limit(1).execute().count or 0
