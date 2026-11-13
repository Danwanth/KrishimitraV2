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
