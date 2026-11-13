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
