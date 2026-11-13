# KrishiMitra v2 Build Plan: 07 Module 3, Smart Monitoring and Crop Protection (Phase 6)

Read `00-overview.md` first. Steps up to A-07 must be done. This file delivers: leaf-photo disease detection with confidence, treatment advice, per-farm history and referral to an officer; the officer review queue; camera registration; wildlife event ingestion with false-alarm control; the edge detector that reads the camera; the related pages.

## 1. Design

### 1.1 Disease detection

**Model selection at startup of the first prediction** (`disease_model._load`):

1. `backend/models/disease/plantation_disease.onnx` + `labels.json` exist: use them with ONNX Runtime (`model_kind = "plantation_onnx"`).
2. Else: the endpoint answers 503 with the reason. There is no fallback model (the old tomato model was deleted by team decision); ML-01 must be finished before disease detection can be demonstrated.

**Farm crop without trained classes:** if the farm's crop has no class in `labels.json` (for example the model was trained on coffee and tea only), the result is always `status = "referred"` with `no_model_for_crop = true`; the officer reviews it. The model is never allowed to guess another crop.

**Input contract of the ONNX model** (produced by notebook 01): input `image`, float32, shape `[N, 3, 224, 224]`, RGB, values 0 to 1; normalisation is inside the model. Output: class probabilities `[N, num_classes]`. `labels.json` is `{"input_size": 224, "classes": ["cardamom__colletotrichum_blight", ...]}` in output order.

**Decision rule (exact values, from settings):**

```
best   = highest probability,  second = second highest probability
status = "diagnosed"  if best >= 0.70 (DISEASE_CONFIDENCE_THRESHOLD)
                      and (best - second) >= 0.15 (DISEASE_MARGIN_THRESHOLD)
         "referred"   otherwise
```

**Crop restriction:** when the upload carries a `farm_id` and the model has classes whose prefix equals the farm's crop, the probabilities of all other crops are set to 0 and the rest are rescaled to sum to 1 before the rule is applied. A pepper farmer therefore never receives a coffee diagnosis.

**After the model:**

| Case | What is stored | What the farmer sees | Who is notified |
|---|---|---|---|
| `diagnosed`, with `farm_id` | `disease_reports` row, image in bucket `leaf-images` | disease name, confidence, symptoms, treatment, prevention | nobody |
| `referred`, with `farm_id` | same, status `referred` | "sent to an agricultural officer", top 3 guesses, no treatment | officers of the farm's district (all officers if that district has none), severity `warning` |
| any, without `farm_id` | nothing | result; if `referred`, a hint to select a farm | nobody |

**Officer review:** an officer opens the queue (oldest first, own district first), sees the photo and the model's top 3, picks a catalogue entry or "cannot identify", writes notes. The report becomes `reviewed`; the farmer gets a notification with the diagnosis and notes. A report can be reviewed once (409 on a second try).

### 1.2 Wildlife detection

**Where it runs.** `edge/detector.py` runs on a laptop or Raspberry Pi on the same network as the camera. It needs no inbound connection, only outbound HTTPS to the API. The camera's stream never leaves the farm; only confirmed snapshots are uploaded.

**Detection and false-alarm control (exact values, all configurable in `edge/.env`):**

| Setting | Value | Meaning |
|---|---|---|
| `KM_FPS` | 2 | frames analysed per second |
| `KM_CONF` | 0.50 | minimum confidence of a detection in one frame |
| `KM_WINDOW` | 5 | number of recent analysed frames kept |
| `KM_MIN_HITS` | 3 | the animal must be detected in at least 3 of those 5 frames (multi-frame confirmation) |
| `KM_COOLDOWN` | 120 | seconds before the same animal is reported again by this camera |
| NMS IoU | 0.45 | overlap limit when merging boxes |

**Server side:** the API rejects a `confidence` below `WILDLIFE_CONFIDENCE_THRESHOLD` (0.50), and ignores a second event for the same camera and animal within `WILDLIFE_DEDUPE_SECONDS` (300), answering `duplicate: true`. So a restart of the detector or two overlapping cameras cannot flood the farmer.

**Alert severity:** elephant and wild boar = `critical`; monkey and deer = `warning`. Both severities are pushed when push is enabled.

**Camera security:** registering a camera returns a random key (`kmcam_...`) once. Only its SHA-256 hash is stored. The detector sends the key in `X-Camera-Key`. The owner can rotate the key or set the camera `inactive` (the API then refuses its events with 403).

**Offline behaviour (deck risk "poor connectivity"):** if an upload fails, the detector writes the snapshot and its data to `edge/outbox/` and retries every 30 seconds, oldest first. The original detection time travels in `detected_at`. A heartbeat every 60 seconds updates `cameras.last_seen_at`; the job `camera_offline` marks a camera `offline` and notifies the owner once per day when no heartbeat arrived for `CAMERA_OFFLINE_MINUTES` (15).

**Camera feed options (HUMAN TASK H-10 chooses one):**

| Source | `KM_SOURCE` value | Notes |
|---|---|---|
| Laptop webcam | `0` | simplest for the demo: show a printed or on-screen animal photo or video to the webcam |
| Recorded video | path to an `.mp4` file | repeatable demo; the detector stops at the end of the file |
| IP camera / CCTV | `rtsp://user:password@192.168.1.20:554/stream1` | address from the camera's manual; never commit it |
| Phone as IP camera | `http://192.168.1.5:8080/video` | with an "IP webcam" app on the same Wi-Fi |
| Raspberry Pi camera | `0` on the Pi | run the detector on the Pi; expect about 1 to 2 frames per second with YOLOv8n on a Pi 4 |

**Server-side single photo check:** `POST /api/wildlife/detect-image` runs the same ONNX model on one uploaded photo (for farmers without a camera and as a demo fallback). With `camera_id` it stores the best detection as an event.

**Without a trained model:** use the stock COCO `yolov8n.onnx` and no `labels.json`. The code then reports only COCO class 20 (elephant). Wild boar, monkey and deer need the custom model from ML-02.

---

## 2. Steps

### Step M-01: Disease model loader

- **Files (NEW):** `backend/app/services/disease_model.py`.
- **Do:**

```python
"""Leaf disease classifier. Uses the plantation ONNX model produced by notebook ML-01 (no other model is supported)."""
import json
from functools import lru_cache

import numpy as np
from PIL import Image

from ..config import MODELS_DIR, get_settings

ONNX_PATH = MODELS_DIR / "disease" / "plantation_disease.onnx"
ONNX_LABELS = MODELS_DIR / "disease" / "labels.json"


class DiseaseModelUnavailable(Exception):
    pass


@lru_cache
def _load():
    """Returns (kind, predict_fn, class_keys). predict_fn(PIL RGB image) -> 1-D probability array."""
    if ONNX_PATH.exists() and ONNX_LABELS.exists():
        import onnxruntime as ort
        meta = json.loads(ONNX_LABELS.read_text())
        sess = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
        size, name = meta["input_size"], sess.get_inputs()[0].name

        def predict(img: Image.Image) -> np.ndarray:
            arr = np.asarray(img.resize((size, size)), dtype=np.float32) / 255.0   # HWC, 0..1
            x = np.transpose(arr, (2, 0, 1))[None, :, :, :]                          # NCHW; mean/std are inside the model
            return sess.run(None, {name: x})[0][0]

        return "plantation_onnx", predict, meta["classes"]
    raise DiseaseModelUnavailable("No disease model files found in backend/models/disease (train and add them in ML-01)")


def model_info() -> dict:
    try:
        kind, _, classes = _load()
        return {"available": True, "kind": kind, "classes": classes}
    except DiseaseModelUnavailable as e:
        return {"available": False, "kind": None, "classes": [], "error": str(e)}


def classify(img: Image.Image, crop_type: str | None = None) -> dict:
    """class keys look like '<crop>__<disease>'. When crop_type is given and the model has classes
    for that crop, probabilities of other crops are zeroed and the rest renormalised."""
    kind, predict, classes = _load()
    probs = np.asarray(predict(img), dtype=np.float64)
    restricted = False
    no_crop_model = False
    if crop_type:
        mask = np.array([c.split("__")[0] == crop_type for c in classes])
        if mask.any() and probs[mask].sum() > 0:
            probs = np.where(mask, probs, 0.0)
            probs = probs / probs.sum()
            restricted = True
        elif not mask.any():
            no_crop_model = True      # the model was not trained for this farm's crop: never diagnose, always refer
    order = np.argsort(probs)[::-1]
    top = [{"class_key": classes[i], "confidence": round(float(probs[i]) * 100, 2)} for i in order[:3]]
    best, second = float(probs[order[0]]), float(probs[order[1]]) if len(order) > 1 else 0.0
    s = get_settings()
    confident = (not no_crop_model) and best >= s.DISEASE_CONFIDENCE_THRESHOLD and (best - second) >= s.DISEASE_MARGIN_THRESHOLD
    return {"class_key": classes[order[0]], "class_index": int(order[0]), "confidence": round(best * 100, 2),
            "top_predictions": top, "status": "diagnosed" if confident else "referred",
            "model_kind": kind, "restricted_to_crop": restricted, "no_model_for_crop": no_crop_model}
```

- **Verify:** `python -c "from app.services import disease_model as d; print(d.model_info())"`. Before ML-01 it prints `{'available': False, 'kind': None, 'classes': [], 'error': 'No disease model files found in backend/models/disease (train and add them in ML-01)'}`. That is correct. After ML-01 the files are in place and it prints `'kind': 'plantation_onnx'` and the trained class keys.

### Step M-02: Disease router

- **Files (NEW):** `backend/app/routers/disease.py`.
- **Do:**

```python
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from ..auth import CurrentUser, get_current_user
from ..common import BUCKET_LEAF, get_farm_or_404, read_image, signed_url, upload_image
from ..db import get_db
from ..notify import notify_officers
from ..services import disease_model

router = APIRouter(prefix="/api/disease", tags=["Disease Detection"])
REPORT_COLUMNS = "id,farm_id,user_id,disease_id,predicted_class,confidence,status,top_predictions,image_path,officer_notes,officer_disease_id,reviewed_at,created_at"
GENERIC_ADVICE = "No treatment entry exists for this result yet. Please contact your Krishi Bhavan."


def _catalog_by_key(keys: list[str]) -> dict:
    rows = get_db().table("disease_catalog").select("*").in_("class_key", keys).execute().data if keys else []
    return {r["class_key"]: r for r in rows}


def _display_name(class_key: str, catalog: dict) -> str:
    if class_key in catalog:
        return catalog[class_key]["disease_name"]
    return class_key.split("__")[-1].replace("_", " ").capitalize()


def _with_urls(report: dict) -> dict:
    report["image_url"] = signed_url(BUCKET_LEAF, report.pop("image_path", None))
    return report


@router.get("/model")
def model_status(_: CurrentUser = Depends(get_current_user)):
    return {"success": True, **disease_model.model_info()}


@router.post("/predict")
async def predict_disease(file: UploadFile = File(...), farm_id: str | None = Form(default=None),
                          user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user, write=True) if farm_id else None
    data, image = await read_image(file)
    try:
        result = disease_model.classify(image, farm["crop_type"] if farm else None)
    except disease_model.DiseaseModelUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        print("Disease prediction error:", repr(e))
        raise HTTPException(status_code=500, detail="Failed to process disease prediction.")
    catalog = _catalog_by_key([p["class_key"] for p in result["top_predictions"]])
    entry = catalog.get(result["class_key"])
    for p in result["top_predictions"]:
        p["class_name"] = _display_name(p["class_key"], catalog)
    report_id = None
    if farm:
        report_id = str(uuid.uuid4())
        ext = {"image/png": "png", "image/webp": "webp"}.get(file.content_type, "jpg")
        path = upload_image(BUCKET_LEAF, "%s/%s/%s.%s" % (user.id, farm["id"], report_id, ext), data, file.content_type)
        get_db().table("disease_reports").insert({
            "id": report_id, "farm_id": farm["id"], "user_id": user.id, "disease_id": entry["id"] if entry else None,
            "predicted_class": result["class_key"], "confidence": result["confidence"], "status": result["status"],
            "top_predictions": result["top_predictions"], "image_path": path}).execute()
        if result["status"] == "referred":
            notify_officers(farm["district"], kind="disease", title="Leaf photo needs review",
                            body="A %s leaf photo from %s could not be diagnosed with confidence (%.0f%%)." % (farm["crop_type"], farm["district"], result["confidence"]),
                            severity="warning", ref_table="disease_reports", ref_id=report_id,
                            dedupe_key="disease_referred:%s" % report_id)
    referred = result["status"] == "referred"
    return {
        "success": True, "filename": file.filename, "report_id": report_id, "status": result["status"],
        "prediction": _display_name(result["class_key"], catalog), "class_key": result["class_key"],
        "class_index": result["class_index"], "confidence": result["confidence"],
        "top_predictions": result["top_predictions"], "model_kind": result["model_kind"],
        "is_healthy": bool(entry and entry["is_healthy"]),
        "treatment": None if referred else {
            "symptoms": entry["symptoms"] if entry else None,
            "treatment": entry["treatment"] if entry else GENERIC_ADVICE,
            "prevention": entry["prevention"] if entry else None},
        "message": ("The photo could not be diagnosed with enough confidence. It has been sent to an agricultural officer for review."
                    if referred and farm else
                    "The photo could not be diagnosed with enough confidence. Select a farm and upload again to send it to an officer."
                    if referred else "Diagnosis complete."),
    }


@router.get("/reports")
def list_reports(farm_id: str, limit: int = Query(default=30, ge=1, le=100), user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user)
    rows = get_db().table("disease_reports").select(REPORT_COLUMNS).eq("farm_id", farm_id).order("created_at", desc=True).limit(limit).execute().data
    return {"success": True, "count": len(rows), "reports": [_with_urls(r) for r in rows]}


@router.get("/reports/{report_id}")
def get_report(report_id: str, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("disease_reports").select(REPORT_COLUMNS).eq("id", report_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Disease report not found")
    report = rows[0]
    if report["user_id"] != user.id and not user.is_staff:
        raise HTTPException(status_code=403, detail="This report belongs to another user")
    final_id = report["officer_disease_id"] or report["disease_id"]
    cat = get_db().table("disease_catalog").select("*").eq("id", final_id).limit(1).execute().data if final_id else []
    return {"success": True, "report": _with_urls(report), "catalog_entry": cat[0] if cat else None}


@router.get("/catalog")
def list_catalog(crop_type: str | None = None, _: CurrentUser = Depends(get_current_user)):
    q = get_db().table("disease_catalog").select("*").order("crop_type").order("disease_name")
    if crop_type:
        q = q.eq("crop_type", crop_type)
    rows = q.execute().data
    return {"success": True, "count": len(rows), "catalog": rows}
```

- **Verify:** `python -c "import os; os.environ['ENABLE_SCHEDULER']='false'; from app.main import LOADED_ROUTERS; print('disease' in LOADED_ROUTERS)"` prints `True`. The behaviour is tested in M-03.

### Step M-03: Officer router and the disease flow test

- **Files (NEW):** `backend/app/routers/officer.py`, `backend/tests/test_disease_api.py`.
- **Do:** create `backend/app/routers/officer.py`:

```python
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
```

  Create `backend/tests/test_disease_api.py`:

```python
import numpy as np
from app.services import disease_model
from tests.conftest import FARMER, OFFICER, png_bytes


def _fake_model(probs):
    classes = ["pepper__healthy", "pepper__foot_rot", "coffee__leaf_rust"]
    return lambda: ("plantation_onnx", lambda img: np.array(probs), classes)


def test_disease_diagnosed_then_referred_then_reviewed(client, as_user, fake_db, farm, monkeypatch):
    cat = fake_db.table("disease_catalog").insert({"crop_type": "pepper", "disease_name": "Foot rot (quick wilt)", "class_key": "pepper__foot_rot",
                                                   "symptoms": "s", "treatment": "t", "prevention": "p", "is_healthy": False}).execute().data[0]
    monkeypatch.setattr(disease_model, "_load", _fake_model([0.05, 0.90, 0.05]))
    files = {"file": ("leaf.png", png_bytes(), "image/png")}
    r = client.post("/api/disease/predict", files=files, data={"farm_id": farm["id"]}).json()
    assert r["status"] == "diagnosed" and r["prediction"] == "Foot rot (quick wilt)" and r["treatment"]["treatment"] == "t"
    monkeypatch.setattr(disease_model, "_load", _fake_model([0.45, 0.50, 0.05]))
    r = client.post("/api/disease/predict", files={"file": ("leaf.png", png_bytes(), "image/png")}, data={"farm_id": farm["id"]}).json()
    assert r["status"] == "referred" and r["treatment"] is None
    assert client.post("/api/disease/predict", files={"file": ("a.txt", b"hello", "text/plain")}).status_code == 400
    assert client.get("/api/officer/reviews").status_code == 403
    as_user(OFFICER)
    queue = client.get("/api/officer/reviews").json()
    assert queue["count"] == 1 and queue["reviews"][0]["image_url"].startswith("https://")
    rid = queue["reviews"][0]["id"]
    assert client.post("/api/officer/reviews/%s" % rid, json={"disease_id": cat["id"], "notes": "Confirmed foot rot."}).status_code == 200
    assert client.post("/api/officer/reviews/%s" % rid, json={"notes": "again"}).status_code == 409
    as_user(FARMER)
    assert client.get("/api/disease/reports/%s" % rid).json()["report"]["status"] == "reviewed"
    kinds = [n["title"] for n in client.get("/api/notifications").json()["notifications"]]
    assert "Officer reviewed your leaf photo" in kinds
```

- **Verify:** `python -m pytest -q` prints `12 passed`. Live (needs a model, see M-01, a leaf image `leaf.jpg` in the current folder, `$token` and the farm id):
  ```powershell
  curl.exe -s -H "Authorization: Bearer $token" -F "file=@leaf.jpg;type=image/jpeg" -F "farm_id=FARM_ID" http://localhost:8000/api/disease/predict
  curl.exe -s -H "Authorization: Bearer $token" "http://localhost:8000/api/disease/reports?farm_id=FARM_ID"
  ```
  Expected: a body with `status`, `prediction`, `confidence`, `top_predictions`; then a report list whose first item has an `image_url` that opens in a browser. In Supabase Storage the bucket `leaf-images` holds one file.

### Step M-04: Disease pages

- Do steps **P-09** (Disease Detection), **P-10** (Disease History) and **P-11** (Officer Review Queue) in `10-frontend.md`.

### Step M-05: YOLOv8 ONNX inference helper

- **Files (NEW):** `backend/app/services/yolo_onnx.py`.
- **Do:**

```python
"""YOLOv8 ONNX inference with NumPy only (no torch, no OpenCV). Used by the backend and by edge/detector.py."""
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

IMG_SIZE = 640
IOU_THRESHOLD = 0.45
# Fallback when only the stock COCO model is available: COCO class id -> our animal name
COCO_ANIMALS = {20: "elephant"}


def letterbox(img: Image.Image, size: int = IMG_SIZE) -> tuple[np.ndarray, float, int, int]:
    w, h = img.size
    scale = min(size / w, size / h)
    nw, nh = round(w * scale), round(h * scale)
    canvas = Image.new("RGB", (size, size), (114, 114, 114))
    pad_x, pad_y = (size - nw) // 2, (size - nh) // 2
    canvas.paste(img.resize((nw, nh)), (pad_x, pad_y))
    x = np.asarray(canvas, dtype=np.float32) / 255.0
    return np.transpose(x, (2, 0, 1))[None, :, :, :], scale, pad_x, pad_y


def nms(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float = IOU_THRESHOLD) -> list[int]:
    order = scores.argsort()[::-1]
    keep = []
    while order.size > 0:
        i = order[0]
        keep.append(int(i))
        if order.size == 1:
            break
        rest = order[1:]
        xx1 = np.maximum(boxes[i, 0], boxes[rest, 0]); yy1 = np.maximum(boxes[i, 1], boxes[rest, 1])
        xx2 = np.minimum(boxes[i, 2], boxes[rest, 2]); yy2 = np.minimum(boxes[i, 3], boxes[rest, 3])
        inter = np.clip(xx2 - xx1, 0, None) * np.clip(yy2 - yy1, 0, None)
        area_i = (boxes[i, 2] - boxes[i, 0]) * (boxes[i, 3] - boxes[i, 1])
        area_r = (boxes[rest, 2] - boxes[rest, 0]) * (boxes[rest, 3] - boxes[rest, 1])
        iou = inter / (area_i + area_r - inter + 1e-9)
        order = rest[iou <= iou_threshold]
    return keep


def postprocess(output: np.ndarray, names: dict[int, str], conf_threshold: float,
                scale: float, pad_x: int, pad_y: int) -> list[dict]:
    """output: raw YOLOv8 tensor of shape (1, 4 + num_classes, 8400). Boxes are cx, cy, w, h in letterbox pixels."""
    pred = output[0].T                                   # (8400, 4 + nc)
    scores_all = pred[:, 4:]
    class_ids = scores_all.argmax(axis=1)
    scores = scores_all.max(axis=1)
    keep = (scores >= conf_threshold) & np.isin(class_ids, list(names.keys()))
    pred, class_ids, scores = pred[keep], class_ids[keep], scores[keep]
    if len(pred) == 0:
        return []
    cx, cy, w, h = pred[:, 0], pred[:, 1], pred[:, 2], pred[:, 3]
    boxes = np.stack([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], axis=1)
    results = []
    for cid in np.unique(class_ids):
        idx = np.where(class_ids == cid)[0]
        for k in nms(boxes[idx], scores[idx]):
            b = boxes[idx][k]
            results.append({"animal": names[int(cid)], "confidence": round(float(scores[idx][k]), 3),
                            "box": [round(float((b[0] - pad_x) / scale)), round(float((b[1] - pad_y) / scale)),
                                    round(float((b[2] - pad_x) / scale)), round(float((b[3] - pad_y) / scale))]})
    results.sort(key=lambda r: -r["confidence"])
    return results


@lru_cache
def load_detector(model_path: str, labels_path: str):
    """labels.json: {"names": {"0": "elephant", "1": "wild_boar", "2": "monkey", "3": "deer"}}.
    If labels.json is missing, the model is assumed to be the stock COCO model."""
    import onnxruntime as ort
    sess = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
    if Path(labels_path).exists():
        names = {int(k): v for k, v in json.loads(Path(labels_path).read_text())["names"].items()}
    else:
        names = dict(COCO_ANIMALS)
    return sess, names


def detect(img: Image.Image, model_path: str, labels_path: str, conf_threshold: float) -> list[dict]:
    sess, names = load_detector(model_path, labels_path)
    x, scale, pad_x, pad_y = letterbox(img.convert("RGB"))
    output = sess.run(None, {sess.get_inputs()[0].name: x})[0]
    return postprocess(output, names, conf_threshold, scale, pad_x, pad_y)
```

- **Verify:**
  ```powershell
  python -c "import numpy as np; from PIL import Image; from app.services import yolo_onnx as y; o = np.zeros((1, 8, 8400), dtype=np.float32); o[0, :4, 0] = [320, 320, 100, 80]; o[0, 4, 0] = 0.9; o[0, :4, 1] = [322, 321, 100, 80]; o[0, 4, 1] = 0.8; x, s, px, py = y.letterbox(Image.new('RGB', (1280, 720))); print(x.shape, y.postprocess(o, {0: 'elephant', 1: 'wild_boar', 2: 'monkey', 3: 'deer'}, 0.5, s, px, py))"
  ```
  Expected: `(1, 3, 640, 640) [{'animal': 'elephant', 'confidence': 0.9, 'box': [540, 280, 740, 440]}]` (the second, overlapping box is removed by NMS).

### Step M-06: Wildlife router

- **Files (NEW):** `backend/app/routers/wildlife.py`, `backend/tests/test_wildlife_api.py`.
- **Do:** create `backend/app/routers/wildlife.py`:

```python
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
```

  Create `backend/tests/test_wildlife_api.py`:

```python
from tests.conftest import png_bytes


def test_wildlife_camera_event_dedupe(client, fake_db, farm):
    cam = client.post("/api/wildlife/cameras", json={"farm_id": farm["id"], "name": "Gate"}).json()
    key = cam["api_key"]
    assert key.startswith("kmcam_") and "api_key_hash" not in cam["camera"]
    post = lambda **h: client.post("/api/wildlife/events", headers=h, data={"animal": "elephant", "confidence": "0.82", "frames_confirmed": "3"},
                                   files={"file": ("snap.png", png_bytes(), "image/png")})
    assert post().status_code == 401
    assert post(**{"X-Camera-Key": "wrong"}).status_code == 401
    first = post(**{"X-Camera-Key": key})
    assert first.status_code == 201 and first.json()["duplicate"] is False
    assert post(**{"X-Camera-Key": key}).json()["duplicate"] is True
    events = client.get("/api/wildlife/events", params={"farm_id": farm["id"]}).json()
    assert events["count"] == 1 and events["events"][0]["cameras"]["name"] == "Gate"
    assert client.post("/api/wildlife/events/%s/acknowledge" % events["events"][0]["id"]).status_code == 200
    assert client.post("/api/wildlife/heartbeat", headers={"X-Camera-Key": key}).status_code == 200
```

- **Verify:** `python -m pytest -q` prints `13 passed`. Live, with `$token`, the farm id and any JPEG `snap.jpg`:
  ```powershell
  '{"farm_id":"FARM_ID","name":"North gate"}' | Set-Content -Encoding ascii cam.json
  curl.exe -s -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "@cam.json" http://localhost:8000/api/wildlife/cameras
  Remove-Item cam.json
  # copy the api_key from the answer into $key
  $key = "kmcam_..."
  curl.exe -s -H "X-Camera-Key: $key" -F "animal=elephant" -F "confidence=0.82" -F "frames_confirmed=3" -F "file=@snap.jpg;type=image/jpeg" http://localhost:8000/api/wildlife/events
  curl.exe -s -H "X-Camera-Key: $key" -F "animal=elephant" -F "confidence=0.82" -F "frames_confirmed=3" -F "file=@snap.jpg;type=image/jpeg" http://localhost:8000/api/wildlife/events
  curl.exe -s -H "Authorization: Bearer $token" http://localhost:8000/api/notifications
  ```
  Expected: camera JSON with `api_key`; `"duplicate":false`; `"duplicate":true`; a notification titled `Elephant detected at Hill Plot`.

### Step M-07: Edge detector

- **Goal:** camera frames become confirmed wildlife events.
- **Files (NEW):** `edge/detector.py`, `edge/yolo_onnx.py`, `edge/requirements.txt`, `edge/.env.example`.
- **Do:** create `edge/detector.py`:

```python
"""KrishiMitra edge detector. Runs next to the camera (laptop or Raspberry Pi).

Reads frames -> YOLOv8 (ONNX) -> multi-frame confirmation -> POST /api/wildlife/events.
Events that cannot be sent (no network) are kept in ./outbox and retried.

Run:  python detector.py            (settings come from edge/.env)
"""
import io
import json
import os
import time
import uuid
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

import cv2
import httpx
from dotenv import load_dotenv
from PIL import Image

import yolo_onnx          # exact copy of backend/app/services/yolo_onnx.py

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

API_URL = os.environ["KM_API_URL"].rstrip("/")               # e.g. http://localhost:8000
CAMERA_KEY = os.environ["KM_CAMERA_KEY"]                     # shown once when the camera is registered
SOURCE = os.getenv("KM_SOURCE", "0")                         # "0" = webcam, or rtsp://..., or a video file path
MODEL = os.getenv("KM_MODEL", str(HERE / "models" / "wildlife_yolov8n.onnx"))
LABELS = os.getenv("KM_LABELS", str(HERE / "models" / "labels.json"))
CONF = float(os.getenv("KM_CONF", "0.50"))                   # per-frame confidence threshold
FPS = float(os.getenv("KM_FPS", "2"))                        # frames analysed per second
WINDOW = int(os.getenv("KM_WINDOW", "5"))                    # look at the last 5 analysed frames
MIN_HITS = int(os.getenv("KM_MIN_HITS", "3"))                # animal must appear in at least 3 of them
COOLDOWN = int(os.getenv("KM_COOLDOWN", "120"))              # seconds before the same animal is reported again
HEARTBEAT = 60
OUTBOX = HERE / "outbox"
OUTBOX.mkdir(exist_ok=True)
HEADERS = {"X-Camera-Key": CAMERA_KEY}


def send_event(meta: dict, jpeg: bytes) -> bool:
    try:
        r = httpx.post(API_URL + "/api/wildlife/events", headers=HEADERS, data=meta,
                       files={"file": ("snapshot.jpg", jpeg, "image/jpeg")}, timeout=20)
        if r.status_code in (200, 201):
            print("sent:", meta["animal"], r.json())
            return True
        print("server refused event:", r.status_code, r.text[:200])
        return r.status_code < 500 and r.status_code != 429       # 4xx: drop it, retrying cannot help
    except httpx.HTTPError as e:
        print("network error, will retry later:", repr(e))
        return False


def queue_event(meta: dict, jpeg: bytes) -> None:
    name = uuid.uuid4().hex
    (OUTBOX / (name + ".jpg")).write_bytes(jpeg)
    (OUTBOX / (name + ".json")).write_text(json.dumps(meta))


def flush_outbox() -> None:
    for meta_file in sorted(OUTBOX.glob("*.json"))[:20]:
        jpg = meta_file.with_suffix(".jpg")
        if not jpg.exists() or send_event(json.loads(meta_file.read_text()), jpg.read_bytes()):
            meta_file.unlink(missing_ok=True)
            jpg.unlink(missing_ok=True)
        else:
            break                                                  # still offline: stop trying for now


def heartbeat() -> None:
    try:
        httpx.post(API_URL + "/api/wildlife/heartbeat", headers=HEADERS, timeout=10)
    except httpx.HTTPError:
        pass


def main() -> None:
    source = int(SOURCE) if SOURCE.isdigit() else SOURCE
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        raise SystemExit("Cannot open video source: %s" % SOURCE)
    history = deque(maxlen=WINDOW)             # each item: {animal: best confidence in that frame}
    last_sent = {}                             # animal -> time of last report
    last_beat = last_flush = 0.0
    print("Detector running. Source=%s conf=%.2f need %d of %d frames. Ctrl+C to stop." % (SOURCE, CONF, MIN_HITS, WINDOW))
    while True:
        started = time.time()
        ok, frame = cap.read()
        if not ok:
            if isinstance(source, str) and not source.startswith(("rtsp://", "http://", "https://")):
                print("End of video file.")
                break
            print("Frame read failed; reconnecting in 5 s")
            time.sleep(5)
            cap.release()
            cap = cv2.VideoCapture(source)
            continue
        image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        detections = yolo_onnx.detect(image, MODEL, LABELS, CONF)
        per_frame = {}
        for d in detections:
            per_frame[d["animal"]] = max(per_frame.get(d["animal"], 0.0), d["confidence"])
        history.append(per_frame)
        for animal, conf in per_frame.items():
            hits = [h[animal] for h in history if animal in h]
            if len(hits) >= MIN_HITS and time.time() - last_sent.get(animal, 0) >= COOLDOWN:
                buf = io.BytesIO()
                image.save(buf, format="JPEG", quality=85)
                meta = {"animal": animal, "confidence": "%.3f" % max(hits), "frames_confirmed": str(len(hits)),
                        "detected_at": datetime.now(timezone.utc).isoformat()}
                if not send_event(meta, buf.getvalue()):
                    queue_event(meta, buf.getvalue())
                last_sent[animal] = time.time()
        now = time.time()
        if now - last_beat >= HEARTBEAT:
            heartbeat()
            last_beat = now
        if now - last_flush >= 30:
            flush_outbox()
            last_flush = now
        time.sleep(max(0.0, 1.0 / FPS - (time.time() - started)))
    cap.release()


if __name__ == "__main__":
    main()
```

  Create `edge/yolo_onnx.py` as an **exact copy** of `backend/app/services/yolo_onnx.py`:
  ```powershell
  Copy-Item backend\app\services\yolo_onnx.py edge\yolo_onnx.py
  ```
  Create `edge/requirements.txt`:

```text
onnxruntime
opencv-python-headless
numpy
pillow
httpx
python-dotenv
```

  Create `edge/.env.example`:

```text
KM_API_URL=http://localhost:8000
KM_CAMERA_KEY=
KM_SOURCE=0
KM_CONF=0.50
KM_FPS=2
KM_WINDOW=5
KM_MIN_HITS=3
KM_COOLDOWN=120
```

- **HUMAN TASK H-10:** (1) put a model in `edge\models\`: the trained `wildlife_yolov8n.onnx` + `labels.json` from ML-02, or for a first test the stock model. To get the stock model run once on any machine with Python: `pip install ultralytics` then `python -c "from ultralytics import YOLO; YOLO('yolov8n.pt').export(format='onnx', imgsz=640, opset=12, simplify=True)"`, rename `yolov8n.onnx` to `wildlife_yolov8n.onnx`, and do **not** add a `labels.json` (elephant only). (2) Copy `edge\.env.example` to `edge\.env`, set `KM_CAMERA_KEY` to the key from M-06 and `KM_SOURCE` to the chosen source. (3) Also copy the two model files to `backend\models\wildlife\` so the photo check works on the server.
- **Verify:**
  ```powershell
  cd edge
  py -3.12 -m venv .venv
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  python detector.py
  ```
  With the backend running, show an elephant picture or video to the camera for about 5 seconds. Expected console line: `sent: elephant {'success': True, 'duplicate': False, 'event_id': '...'}`. `GET /api/wildlife/events?farm_id=...` lists the event with a working `image_url`. Stop the backend, trigger again: the console prints `network error, will retry later` and two files appear in `edge\outbox\`. Start the backend: within 30 seconds the files disappear and the event is listed.

### Step M-08: Wildlife pages

- Do steps **P-12** (Cameras) and **P-13** (Wildlife Alerts) in `10-frontend.md`.
