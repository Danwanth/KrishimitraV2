# ===== Cell 1: setup (CPU) =====
# !pip -q install scikit-learn skl2onnx onnxruntime pandas
# Upload: kerala_daily_weather.csv (from 03), risk_engine.py (copy of backend/app/services/risk_engine.py),
#         districts.json (copy of backend/app/data/districts.json) and, if you have it, flood_events.csv
import json, os
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, f1_score
import risk_engine

OUT = Path(os.environ.get("KM_OUT", "/content/out")); OUT.mkdir(parents=True, exist_ok=True)
CLASSES = risk_engine.RISK_LEVELS                                   # ["low", "moderate", "high", "severe"]
FEATURES = risk_engine.FEATURE_ORDER
DIST = json.load(open("districts.json"))
ALTITUDE = {"Idukki": 900, "Wayanad": 800, "Palakkad": 100, "Pathanamthitta": 60}   # typical plantation altitude; others 30 m
data = pd.read_csv("kerala_daily_weather.csv", parse_dates=["date"])

# ===== Cell 2: one feature row per district per day =====
rows = []
for name, g in data.groupby("district"):
    g = g.sort_values("date").reset_index(drop=True); rain = g["rain_mm"].to_numpy()
    for i in range(30, len(g) - 7):
        f = risk_engine.build_features(list(rain[i - 30:i]), list(rain[i:i + 7]), ALTITUDE.get(name, 30),
                                       DIST[name]["flood_prone_index"], int(g.loc[i, "date"].month))
        rows.append({**f, "district": name, "date": g.loc[i, "date"]})
df = pd.DataFrame(rows)

# ===== Cell 3: labels =====
# Preferred: flood_events.csv with columns district,start_date,end_date,severity (moderate|high|severe),
# compiled by the team from KSDMA reports. Days from 3 days before start_date to end_date get that severity.
# Fallback (weak labels): the rule-based score. With weak labels the forest only imitates the rules;
# say so in the report and do not present the score as real flood-prediction accuracy.
df["label"] = [CLASSES.index(risk_engine.rule_risk(r)["risk_level"]) for r in df[FEATURES].to_dict("records")]
LABEL_SOURCE = "rules"
if Path("flood_events.csv").exists():
    ev = pd.read_csv("flood_events.csv", parse_dates=["start_date", "end_date"])
    df["label"] = 0
    for e in ev.itertuples():
        hit = (df["district"] == e.district) & (df["date"] >= e.start_date - pd.Timedelta(days=3)) & (df["date"] <= e.end_date)
        df.loc[hit, "label"] = np.maximum(df.loc[hit, "label"], CLASSES.index(e.severity))
    LABEL_SOURCE = "ksdma_events"
print(df["label"].value_counts().sort_index())

# ===== Cell 4: time split, train, evaluate =====
train, test = df[df["date"] < "2020-01-01"], df[df["date"] >= "2020-01-01"]
rf = RandomForestClassifier(n_estimators=200, max_depth=12, min_samples_leaf=5, class_weight="balanced", random_state=42, n_jobs=-1)
rf.fit(train[FEATURES].to_numpy(np.float32), train["label"])
pred = rf.predict(test[FEATURES].to_numpy(np.float32))
present = sorted(set(test["label"]) | set(pred))
print(classification_report(test["label"], pred, labels=present, target_names=[CLASSES[i] for i in present], digits=3))
report = {"label_source": LABEL_SOURCE, "accuracy": float(accuracy_score(test["label"], pred)),
          "macro_f1": float(f1_score(test["label"], pred, average="macro")),
          "feature_importance": dict(zip(FEATURES, [float(v) for v in rf.feature_importances_]))}
print(report); (OUT / "metrics.json").write_text(json.dumps(report, indent=2))
# Targets: accuracy >= 0.85 and macro F1 >= 0.75 on the 2020-2025 test years

# ===== Cell 5: export ONNX (outputs: label int64 [N], probabilities float [N, 4]) =====
from skl2onnx import to_onnx
onx = to_onnx(rf, train[FEATURES].to_numpy(np.float32)[:1], options={id(rf): {"zipmap": False}}, target_opset=17)
(OUT / "flood_rf.onnx").write_bytes(onx.SerializeToString())
(OUT / "flood_rf_meta.json").write_text(json.dumps({"features": FEATURES, "classes": [CLASSES[int(c)] for c in rf.classes_],
                                                    "label_source": LABEL_SOURCE}, indent=2))
import onnxruntime as ort
s = ort.InferenceSession(str(OUT / "flood_rf.onnx")); lab, prob = s.run(None, {s.get_inputs()[0].name: test[FEATURES].to_numpy(np.float32)[:5]})
print(lab, prob.shape)
# Download flood_rf.onnx, flood_rf_meta.json and metrics.json
