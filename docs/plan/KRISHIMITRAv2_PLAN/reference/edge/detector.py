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
