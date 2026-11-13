import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..common import BUCKET_WILDLIFE, get_farm_or_404, now_iso, read_image, signed_url, upload_image
from ..config import MODELS_DIR, get_settings
from ..db import get_db
from ..notify import notify
from ..services import yolo_onnx

router = APIRouter(prefix="/api/wildlife", tags=["Wildlife"])
ANIMALS = ("elephant", "wild_boar", "monkey", "deer")
ANIMAL_SEVERITY = {"elephant": "critical", "wild_boar": "critical", "monkey": "warning", "deer": "warning"}
ANIMAL_LABEL = {"elephant": "Elephant", "wild_boar": "Wild boar", "monkey": "Monkey", "deer": "Deer"}
CAMERA_COLUMNS = "id,farm_id,name,stream_url,status,last_seen_at,created_at"
YOLO_MODEL = MODELS_DIR / "wildlife" / "wildlife_yolov8n.onnx"
YOLO_LABELS = MODELS_DIR / "wildlife" / "labels.json"


class CameraIn(BaseModel):
    farm_id: str
    name: str = Field(min_length=1, max_length=100)
    stream_url: str | None = Field(default=None, max_length=500)


class CameraUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    stream_url: str | None = Field(default=None, max_length=500)
    status: Literal["active", "inactive"] | None = None


def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def _new_key() -> str:
    return "kmcam_" + secrets.token_urlsafe(32)


def _camera_for_user(camera_id: str, user: CurrentUser) -> dict:
    rows = get_db().table("cameras").select(CAMERA_COLUMNS).eq("id", camera_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Camera not found")
    get_farm_or_404(rows[0]["farm_id"], user, write=True)
    return rows[0]


def _camera_from_key(x_camera_key: str | None = Header(default=None)) -> dict:
    if not x_camera_key:
        raise HTTPException(status_code=401, detail="Missing X-Camera-Key header")
    rows = get_db().table("cameras").select("id,farm_id,name,status,farms(user_id,name)").eq("api_key_hash", _hash(x_camera_key)).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=401, detail="Invalid camera key")
    if rows[0]["status"] == "inactive":
        raise HTTPException(status_code=403, detail="Camera is switched off in KrishiMitra")
    return rows[0]


def _parse_time(value: str | None) -> datetime:
    if not value:
        return datetime.now(timezone.utc)
    try:
        t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=400, detail="detected_at must be an ISO 8601 date-time")
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def _store_event(camera: dict, animal: str, confidence: float, frames_confirmed: int, detected_at: datetime,
                 data: bytes, content_type: str) -> dict:
    """De-duplicate, save the snapshot, insert the event and alert the farm owner."""
    db, s = get_db(), get_settings()
    window_start = (detected_at - timedelta(seconds=s.WILDLIFE_DEDUPE_SECONDS)).isoformat()
    recent = db.table("wildlife_events").select("id").eq("camera_id", camera["id"]).eq("animal", animal).gte("detected_at", window_start).lte("detected_at", detected_at.isoformat()).limit(1).execute().data
    db.table("cameras").update({"last_seen_at": now_iso(), "status": "active"}).eq("id", camera["id"]).execute()
    if recent:
        return {"success": True, "duplicate": True, "event_id": recent[0]["id"]}
    event_id = str(uuid.uuid4())
    path = upload_image(BUCKET_WILDLIFE, "%s/%s/%s.jpg" % (camera["farm_id"], camera["id"], event_id), data, content_type)
    db.table("wildlife_events").insert({"id": event_id, "camera_id": camera["id"], "farm_id": camera["farm_id"], "animal": animal,
                                        "confidence": round(confidence, 3), "frames_confirmed": frames_confirmed,
                                        "image_path": path, "detected_at": detected_at.isoformat()}).execute()
    notify(user_id=camera["farms"]["user_id"], kind="wildlife",
           title="%s detected at %s" % (ANIMAL_LABEL[animal], camera["farms"]["name"]),
           body="Camera '%s' detected a %s (%.0f%% confidence)." % (camera["name"], ANIMAL_LABEL[animal].lower(), confidence * 100),
           severity=ANIMAL_SEVERITY[animal], farm_id=camera["farm_id"], ref_table="wildlife_events", ref_id=event_id,
           dedupe_key="wildlife:%s" % event_id)
    return {"success": True, "duplicate": False, "event_id": event_id}


# ---------- cameras (farmer) ----------

@router.get("/cameras")
def list_cameras(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("cameras").select(CAMERA_COLUMNS).eq("farm_id", farm_id).order("created_at").execute().data
    return {"success": True, "count": len(rows), "cameras": rows}


@router.post("/cameras", status_code=201)
def register_camera(body: CameraIn, user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(body.farm_id, user, write=True)
    key = _new_key()
    cam = get_db().table("cameras").insert({**body.model_dump(), "status": "active", "api_key_hash": _hash(key)}).execute().data[0]
    return {"success": True, "camera": {k: cam.get(k) for k in CAMERA_COLUMNS.split(",")}, "api_key": key,
            "note": "Copy this key now. It is shown only once."}


@router.patch("/cameras/{camera_id}")
def update_camera(camera_id: str, body: CameraUpdate, user: CurrentUser = Depends(get_current_user)):
    _camera_for_user(camera_id, user)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    cam = get_db().table("cameras").update(changes).eq("id", camera_id).execute().data[0]
    return {"success": True, "camera": {k: cam.get(k) for k in CAMERA_COLUMNS.split(",")}}


@router.post("/cameras/{camera_id}/rotate-key")
def rotate_key(camera_id: str, user: CurrentUser = Depends(get_current_user)):
    _camera_for_user(camera_id, user)
    key = _new_key()
    get_db().table("cameras").update({"api_key_hash": _hash(key)}).eq("id", camera_id).execute()
    return {"success": True, "camera_id": camera_id, "api_key": key, "note": "Copy this key now. It is shown only once."}


@router.delete("/cameras/{camera_id}")
def delete_camera(camera_id: str, user: CurrentUser = Depends(get_current_user)):
    _camera_for_user(camera_id, user)
    get_db().table("cameras").delete().eq("id", camera_id).execute()
    return {"success": True, "deleted_id": camera_id}


# ---------- ingestion (edge detector, authenticated by X-Camera-Key) ----------

@router.post("/heartbeat")
def heartbeat(camera: dict = Depends(_camera_from_key)):
    get_db().table("cameras").update({"last_seen_at": now_iso(), "status": "active"}).eq("id", camera["id"]).execute()
    return {"success": True, "camera_id": camera["id"], "server_time": now_iso()}


@router.post("/events", status_code=201)
async def ingest_event(animal: str = Form(...), confidence: float = Form(..., ge=0, le=1),
                       frames_confirmed: int = Form(default=1, ge=1, le=100), detected_at: str | None = Form(default=None),
                       file: UploadFile = File(...), camera: dict = Depends(_camera_from_key)):
    if animal not in ANIMALS:
        raise HTTPException(status_code=400, detail="animal must be one of: " + ", ".join(ANIMALS))
    if confidence < get_settings().WILDLIFE_CONFIDENCE_THRESHOLD:
        raise HTTPException(status_code=400, detail="confidence is below the server threshold")
    data, _ = await read_image(file)
    return _store_event(camera, animal, confidence, frames_confirmed, _parse_time(detected_at), data, file.content_type)


# ---------- manual photo check (farmer, runs YOLO on the server) ----------

@router.post("/detect-image")
async def detect_image(file: UploadFile = File(...), camera_id: str | None = Form(default=None),
                       user: CurrentUser = Depends(get_current_user)):
    if not YOLO_MODEL.exists():
        raise HTTPException(status_code=503, detail="Wildlife model file is not installed on the server")
    data, image = await read_image(file)
    detections = yolo_onnx.detect(image, str(YOLO_MODEL), str(YOLO_LABELS), get_settings().WILDLIFE_CONFIDENCE_THRESHOLD)
    saved = None
    if camera_id and detections:
        cam = _camera_for_user(camera_id, user)
        farm = get_farm_or_404(cam["farm_id"], user)
        cam["farms"] = {"user_id": farm["user_id"], "name": farm["name"]}
        best = detections[0]
        saved = _store_event(cam, best["animal"], best["confidence"], 1, datetime.now(timezone.utc), data, file.content_type)
    return {"success": True, "count": len(detections), "detections": detections, "saved_event": saved}


# ---------- history (farmer) ----------

@router.get("/events")
def list_events(farm_id: str, animal: str | None = None, limit: int = Query(default=30, ge=1, le=100),
                offset: int = Query(default=0, ge=0), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    q = get_db().table("wildlife_events").select("id,camera_id,farm_id,animal,confidence,frames_confirmed,image_path,detected_at,acknowledged,cameras(name)").eq("farm_id", farm_id)
    if animal:
        q = q.eq("animal", animal)
    rows = q.order("detected_at", desc=True).range(offset, offset + limit - 1).execute().data
    for r in rows:
        r["image_url"] = signed_url(BUCKET_WILDLIFE, r.pop("image_path", None))
    return {"success": True, "count": len(rows), "events": rows}


@router.post("/events/{event_id}/acknowledge")
def acknowledge(event_id: str, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("wildlife_events").select("id,farm_id").eq("id", event_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Wildlife event not found")
    get_farm_or_404(rows[0]["farm_id"], user, write=True)
    get_db().table("wildlife_events").update({"acknowledged": True}).eq("id", event_id).execute()
    return {"success": True, "event_id": event_id, "acknowledged": True}
