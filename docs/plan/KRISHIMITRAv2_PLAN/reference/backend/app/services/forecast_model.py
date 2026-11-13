"""LSTM rainfall forecast (ONNX) blended with the weather API, and Random Forest flood risk (ONNX)."""
import json
import math
from datetime import date
from functools import lru_cache

import numpy as np

from ..config import MODELS_DIR
from . import risk_engine

LSTM_PATH = MODELS_DIR / "weather" / "rain_lstm.onnx"
LSTM_META = MODELS_DIR / "weather" / "rain_lstm_meta.json"
RF_PATH = MODELS_DIR / "weather" / "flood_rf.onnx"
RF_META = MODELS_DIR / "weather" / "flood_rf_meta.json"
API_WEIGHT, LSTM_WEIGHT = 0.7, 0.3


@lru_cache
def _session(path: str):
    import onnxruntime as ort
    return ort.InferenceSession(path, providers=["CPUExecutionProvider"])


def lstm_available() -> bool:
    return LSTM_PATH.exists() and LSTM_META.exists()


def rf_available() -> bool:
    return RF_PATH.exists() and RF_META.exists()


def _feature_row(day: dict) -> list[float]:
    doy = date.fromisoformat(day["date"]).timetuple().tm_yday
    return [float(day.get("rain_mm") or 0.0), float(day.get("tmax_c") or 30.0), float(day.get("tmin_c") or 23.0),
            float(day.get("humidity_pct") or 80.0), math.sin(2 * math.pi * doy / 365.25), math.cos(2 * math.pi * doy / 365.25)]


def lstm_rain(past_daily: list[dict]) -> list[float] | None:
    """Next-7-day rainfall (mm) from the last `lookback` days, or None if the model cannot run."""
    if not lstm_available():
        return None
    meta = json.loads(LSTM_META.read_text())
    if len(past_daily) < meta["lookback"]:
        return None
    x = np.array([_feature_row(d) for d in past_daily[-meta["lookback"]:]], dtype=np.float32)
    x[:, 0] = np.log1p(x[:, 0])                                        # rain is trained in log1p space
    x = (x - np.array(meta["mean"], dtype=np.float32)) / np.array(meta["std"], dtype=np.float32)
    sess = _session(str(LSTM_PATH))
    y = sess.run(None, {sess.get_inputs()[0].name: x[None, :, :]})[0][0]
    return [round(float(max(0.0, np.expm1(v))), 1) for v in y]


def confidence_label(c: float) -> str:
    return "high" if c >= 0.70 else "medium" if c >= 0.45 else "low"


def blend_forecast(daily: list[dict], past_daily: list[dict]) -> tuple[list[dict], str]:
    """Add lstm_rain_mm, blended_rain_mm, confidence (0-1) and confidence_label to each day."""
    preds = lstm_rain(past_daily)
    out = []
    for i, d in enumerate(daily):
        api = float(d.get("rain_mm") or 0.0)
        horizon_conf = max(0.35, 0.90 - 0.07 * i)                      # day 0: 0.90 ... day 6: 0.48
        if preds is not None and i < len(preds):
            agreement = 1.0 - abs(api - preds[i]) / max(api, preds[i], 10.0)
            conf = 0.5 * horizon_conf + 0.5 * agreement
            blended = API_WEIGHT * api + LSTM_WEIGHT * preds[i]
            lstm_mm = preds[i]
        else:
            conf, blended, lstm_mm = horizon_conf, api, None
        conf = round(max(0.0, min(1.0, conf)), 2)
        out.append({**d, "lstm_rain_mm": lstm_mm, "blended_rain_mm": round(blended, 1),
                    "confidence": conf, "confidence_label": confidence_label(conf)})
    return out, ("api+lstm" if preds is not None else "api")


def flood_risk(features: dict) -> dict:
    """Random Forest when the model file exists, otherwise the rule-based score."""
    rules = risk_engine.rule_risk(features)
    if not rf_available():
        return rules
    meta = json.loads(RF_META.read_text())
    x = np.array([[features[name] for name in meta["features"]]], dtype=np.float32)
    sess = _session(str(RF_PATH))
    labels, probs = sess.run(None, {sess.get_inputs()[0].name: x})
    idx = int(labels[0])
    return {"risk_level": meta["classes"][idx], "risk_score": rules["risk_score"],
            "probabilities": {c: round(float(p), 3) for c, p in zip(meta["classes"], probs[0])},
            "reasons": rules["reasons"], "method": "random_forest"}
