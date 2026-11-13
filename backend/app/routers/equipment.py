from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from ..auth import CurrentUser, get_current_user
from ..common import now_iso
from ..db import get_db
from ..notify import notify
from ..services import booking_scheduler

router = APIRouter(prefix="/api", tags=["Equipment Rental"])
EquipmentType = Literal["sprayer", "brush_cutter", "tiller", "tractor", "pump", "dryer", "ladder", "chainsaw", "transport", "other"]
EQUIPMENT_COLUMNS = "id,owner_id,name,type,description,district,rate_per_day,status,created_at,profiles(name,phone,role)"
BOOKING_COLUMNS = "id,equipment_id,renter_id,from_date,to_date,status,priority_score,total_cost,note,decided_at,created_at"
MAX_RENTAL_DAYS = 30


class EquipmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    type: EquipmentType
    description: str | None = Field(default=None, max_length=1000)
    district: str = Field(min_length=1, max_length=50)
    rate_per_day: float = Field(ge=0, le=100000)


class EquipmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    district: str | None = None
    rate_per_day: float | None = Field(default=None, ge=0, le=100000)
    status: Literal["available", "maintenance", "retired"] | None = None


class BookingIn(BaseModel):
    from_date: date
    to_date: date
    note: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def check_dates(self):
        if self.to_date < self.from_date:
            raise ValueError("to_date must be on or after from_date")
        if self.from_date < date.today():
            raise ValueError("from_date cannot be in the past")
        if (self.to_date - self.from_date).days + 1 > MAX_RENTAL_DAYS:
            raise ValueError("A booking can be at most %d days" % MAX_RENTAL_DAYS)
        return self


class DecisionIn(BaseModel):
    decision: Literal["approve", "reject"]


def _equipment_or_404(equipment_id: str) -> dict:
    rows = get_db().table("equipment").select("*").eq("id", equipment_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Equipment not found")
    return rows[0]


def _owned_equipment(equipment_id: str, user: CurrentUser) -> dict:
    eq = _equipment_or_404(equipment_id)
    if eq["owner_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the owner can manage this equipment")
    return eq


def _bookings(equipment_id: str, status: str) -> list[dict]:
    return get_db().table("bookings").select(BOOKING_COLUMNS).eq("equipment_id", equipment_id).eq("status", status).execute().data


def _set_status(booking: dict, status: str, equipment_name: str) -> None:
    get_db().table("bookings").update({"status": status, "decided_at": now_iso()}).eq("id", booking["id"]).execute()
    notify(user_id=booking["renter_id"], kind="booking", title="Booking %s: %s" % (status, equipment_name),
           body="Your request for %s to %s was %s." % (booking["from_date"], booking["to_date"], status),
           severity="info", ref_table="bookings", ref_id=booking["id"], dedupe_key="booking:%s:%s" % (booking["id"], status))


# ---------- equipment ----------

@router.get("/equipment")
def list_equipment(type: str | None = None, district: str | None = None, from_date: date | None = None,
                   to_date: date | None = None, _: CurrentUser = Depends(get_current_user)):
    q = get_db().table("equipment").select(EQUIPMENT_COLUMNS).eq("status", "available")
    if type:
        q = q.eq("type", type)
    if district:
        q = q.eq("district", district)
    items = q.order("created_at", desc=True).limit(200).execute().data
    if from_date and to_date and items:
        busy = get_db().table("bookings").select("equipment_id,from_date,to_date").eq("status", "approved").in_("equipment_id", [i["id"] for i in items]).execute().data
        for i in items:
            i["available_for_dates"] = not any(b["equipment_id"] == i["id"] and booking_scheduler.overlaps(from_date, to_date, b["from_date"], b["to_date"]) for b in busy)
    return {"success": True, "count": len(items), "equipment": items}


@router.get("/equipment/mine")
def my_equipment(user: CurrentUser = Depends(get_current_user)):
    items = get_db().table("equipment").select("*").eq("owner_id", user.id).order("created_at", desc=True).execute().data
    return {"success": True, "count": len(items), "equipment": items}


@router.post("/equipment", status_code=201)
def create_equipment(body: EquipmentIn, user: CurrentUser = Depends(get_current_user)):
    item = get_db().table("equipment").insert({**body.model_dump(), "owner_id": user.id, "status": "available"}).execute().data[0]
    return {"success": True, "equipment": item}


@router.patch("/equipment/{equipment_id}")
def update_equipment(equipment_id: str, body: EquipmentUpdate, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    return {"success": True, "equipment": get_db().table("equipment").update(changes).eq("id", equipment_id).execute().data[0]}


@router.delete("/equipment/{equipment_id}")
def retire_equipment(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    get_db().table("equipment").update({"status": "retired"}).eq("id", equipment_id).execute()
    return {"success": True, "retired_id": equipment_id}


# ---------- bookings ----------

@router.post("/equipment/{equipment_id}/bookings", status_code=201)
def request_booking(equipment_id: str, body: BookingIn, user: CurrentUser = Depends(get_current_user)):
    eq = _equipment_or_404(equipment_id)
    if eq["status"] != "available":
        raise HTTPException(status_code=409, detail="This equipment is not available for booking")
    if eq["owner_id"] == user.id:
        raise HTTPException(status_code=400, detail="You cannot book your own equipment")
    if any(booking_scheduler.overlaps(body.from_date, body.to_date, b["from_date"], b["to_date"]) for b in _bookings(equipment_id, "approved")):
        raise HTTPException(status_code=409, detail="The equipment is already booked for some of these dates")
    days = (body.to_date - body.from_date).days + 1
    row = {"equipment_id": equipment_id, "renter_id": user.id, "from_date": body.from_date.isoformat(), "to_date": body.to_date.isoformat(),
           "status": "pending", "note": body.note, "total_cost": round(days * float(eq["rate_per_day"]), 2),
           "priority_score": booking_scheduler.priority_score(user.farmer_category, now_iso())}
    booking = get_db().table("bookings").insert(row).execute().data[0]
    notify(user_id=eq["owner_id"], kind="booking", title="New booking request: %s" % eq["name"],
           body="%s asked for %s to %s." % (user.name or "A farmer", row["from_date"], row["to_date"]), severity="info",
           ref_table="bookings", ref_id=booking["id"], dedupe_key="booking_new:%s" % booking["id"])
    return {"success": True, "booking": booking}


@router.get("/equipment/{equipment_id}/bookings")
def equipment_bookings(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    rows = get_db().table("bookings").select(BOOKING_COLUMNS + ",profiles(name,phone,district)").eq("equipment_id", equipment_id).order("from_date").execute().data
    return {"success": True, "count": len(rows), "bookings": rows}


@router.post("/equipment/{equipment_id}/allocate")
def allocate_bookings(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    """Run the priority-queue scheduler over every pending request of this equipment."""
    eq = _owned_equipment(equipment_id, user)
    pending = _bookings(equipment_id, "pending")
    for b in pending:                                   # refresh waiting-time bonus before allocating
        prof = get_db().table("profiles").select("farmer_category").eq("id", b["renter_id"]).limit(1).execute().data
        b["priority_score"] = booking_scheduler.priority_score(prof[0]["farmer_category"] if prof else None, b["created_at"])
    approve_ids, reject_ids = booking_scheduler.allocate(pending, _bookings(equipment_id, "approved"))
    by_id = {b["id"]: b for b in pending}
    for bid in approve_ids:
        _set_status(by_id[bid], "approved", eq["name"])
    for bid in reject_ids:
        _set_status(by_id[bid], "rejected", eq["name"])
    return {"success": True, "approved": approve_ids, "rejected": reject_ids}


@router.get("/bookings/mine")
def my_bookings(user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS + ",equipment(name,type,district,rate_per_day)").eq("renter_id", user.id).order("created_at", desc=True).execute().data
    return {"success": True, "count": len(rows), "bookings": rows}


@router.post("/bookings/{booking_id}/decision")
def decide_booking(booking_id: str, body: DecisionIn, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Booking not found")
    booking = rows[0]
    eq = _owned_equipment(booking["equipment_id"], user)
    if booking["status"] != "pending":
        raise HTTPException(status_code=409, detail="Only pending bookings can be decided")
    if body.decision == "approve" and any(booking_scheduler.overlaps(booking["from_date"], booking["to_date"], b["from_date"], b["to_date"]) for b in _bookings(eq["id"], "approved")):
        raise HTTPException(status_code=409, detail="These dates overlap an approved booking")
    status = "approved" if body.decision == "approve" else "rejected"
    _set_status(booking, status, eq["name"])
    return {"success": True, "booking_id": booking_id, "status": status}


@router.post("/bookings/{booking_id}/cancel")
def cancel_booking(booking_id: str, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Booking not found")
    if rows[0]["renter_id"] != user.id:
        raise HTTPException(status_code=403, detail="Only the renter can cancel this booking")
    if rows[0]["status"] not in ("pending", "approved"):
        raise HTTPException(status_code=409, detail="This booking can no longer be cancelled")
    get_db().table("bookings").update({"status": "cancelled", "decided_at": now_iso()}).eq("id", booking_id).execute()
    return {"success": True, "booking_id": booking_id, "status": "cancelled"}
