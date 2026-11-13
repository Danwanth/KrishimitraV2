# ===== Cell 1: setup (CPU is enough; GPU is faster) =====
# !pip -q install onnx onnxruntime requests pandas
import json, math, os, time
from pathlib import Path
import numpy as np, pandas as pd, requests, torch, torch.nn as nn

OUT = Path(os.environ.get("KM_OUT", "/content/out")); OUT.mkdir(parents=True, exist_ok=True)
DISTRICTS = {"Thiruvananthapuram": (8.52, 76.94), "Kollam": (8.89, 76.61), "Pathanamthitta": (9.26, 76.79),
             "Alappuzha": (9.50, 76.34), "Kottayam": (9.59, 76.52), "Idukki": (9.85, 76.97), "Ernakulam": (9.98, 76.30),
             "Thrissur": (10.53, 76.21), "Palakkad": (10.79, 76.65), "Malappuram": (11.05, 76.07), "Kozhikode": (11.26, 75.78),
             "Wayanad": (11.69, 76.13), "Kannur": (11.87, 75.37), "Kasaragod": (12.50, 74.99)}
START, END = "2000-01-01", "2025-12-31"
LOOKBACK, HORIZON = 30, 7
FEATURES = ["rain_mm", "tmax_c", "tmin_c", "humidity_pct", "doy_sin", "doy_cos"]   # same order as forecast_model.py

# ===== Cell 2: download daily history from the Open-Meteo archive API (14 requests) =====
CACHED = (OUT / "kerala_daily_weather.csv").exists()        # local runs: ml/scripts/fetch_weather.py writes this file (handles HTTP 429)
frames = []
for name, (lat, lon) in ([] if CACHED else DISTRICTS.items()):
    r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=120, params={
        "latitude": lat, "longitude": lon, "start_date": START, "end_date": END, "timezone": "Asia/Kolkata",
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean"})
    r.raise_for_status(); d = r.json()["daily"]
    df = pd.DataFrame({"date": pd.to_datetime(d["time"]), "rain_mm": d["precipitation_sum"], "tmax_c": d["temperature_2m_max"],
                       "tmin_c": d["temperature_2m_min"], "humidity_pct": d["relative_humidity_2m_mean"]})
    df["district"] = name; frames.append(df); time.sleep(2)
data = pd.read_csv(OUT / "kerala_daily_weather.csv", parse_dates=["date"]) if CACHED else pd.concat(frames).interpolate().bfill()
data.to_csv(OUT / "kerala_daily_weather.csv", index=False)            # also used by 04_flood_rf.py

# ===== Cell 3: features and windows =====
doy = data["date"].dt.dayofyear
data["doy_sin"], data["doy_cos"] = np.sin(2 * math.pi * doy / 365.25), np.cos(2 * math.pi * doy / 365.25)
data["rain_log"] = np.log1p(data["rain_mm"])                           # model input and target use log1p(rain)

def windows(df):
    feat = df[["rain_log", "tmax_c", "tmin_c", "humidity_pct", "doy_sin", "doy_cos"]].to_numpy(np.float32)
    target, dates = df["rain_log"].to_numpy(np.float32), df["date"].to_numpy()
    X, Y, D = [], [], []
    for i in range(LOOKBACK, len(df) - HORIZON + 1):
        X.append(feat[i - LOOKBACK:i]); Y.append(target[i:i + HORIZON]); D.append(dates[i])
    return np.array(X), np.array(Y), np.array(D)

parts = [windows(g.sort_values("date")) for _, g in data.groupby("district")]
X, Y, D = (np.concatenate([p[k] for p in parts]) for k in range(3))
tr, va, te = D < np.datetime64("2020-01-01"), (D >= np.datetime64("2020-01-01")) & (D < np.datetime64("2023-01-01")), D >= np.datetime64("2023-01-01")
mean, std = X[tr].reshape(-1, X.shape[2]).mean(0), X[tr].reshape(-1, X.shape[2]).std(0) + 1e-6
norm = lambda a: (a - mean) / std

# ===== Cell 4: model and training =====
class RainLSTM(nn.Module):
    def __init__(self):
        super().__init__(); self.lstm = nn.LSTM(len(FEATURES), 64, num_layers=2, batch_first=True, dropout=0.2); self.head = nn.Linear(64, HORIZON)
    def forward(self, x): return self.head(self.lstm(x)[0][:, -1, :])

dev = "cuda" if torch.cuda.is_available() else "cpu"
model, loss_fn = RainLSTM().to(dev), nn.HuberLoss()
opt = torch.optim.Adam(model.parameters(), lr=1e-3)
Xtr, Ytr = torch.tensor(norm(X[tr])), torch.tensor(Y[tr]); Xva, Yva = torch.tensor(norm(X[va])).to(dev), torch.tensor(Y[va]).to(dev)
best = 1e9
for epoch in range(30):
    model.train(); perm = torch.randperm(len(Xtr))
    for i in range(0, len(perm), 256):
        idx = perm[i:i + 256]; opt.zero_grad(); loss = loss_fn(model(Xtr[idx].to(dev)), Ytr[idx].to(dev)); loss.backward(); opt.step()
    model.eval()
    with torch.no_grad(): v = loss_fn(model(Xva), Yva).item()
    print("epoch %2d  val loss %.4f" % (epoch + 1, v))
    if v < best: best = v; torch.save(model.state_dict(), OUT / "rain_lstm.pt")
model.load_state_dict(torch.load(OUT / "rain_lstm.pt")); model.cpu().eval()

# ===== Cell 5: evaluate in millimetres against two baselines =====
with torch.no_grad(): pred = np.expm1(model(torch.tensor(norm(X[te]))).numpy()).clip(0)
true = np.expm1(Y[te]); last_day = np.expm1(X[te][:, -1, 0])[:, None].repeat(HORIZON, 1)
clim = np.full_like(true, np.expm1(Y[tr]).mean())
rmse = lambda a: float(np.sqrt(((a - true) ** 2).mean())); mae = lambda a: float(np.abs(a - true).mean())
report = {"lstm": {"rmse_mm": rmse(pred), "mae_mm": mae(pred)}, "persistence": {"rmse_mm": rmse(last_day), "mae_mm": mae(last_day)},
          "climatology": {"rmse_mm": rmse(clim), "mae_mm": mae(clim)},
          "lstm_rmse_by_day": [float(np.sqrt(((pred[:, k] - true[:, k]) ** 2).mean())) for k in range(HORIZON)]}
print(json.dumps(report, indent=2)); (OUT / "metrics.json").write_text(json.dumps(report, indent=2))
# Target: LSTM RMSE and MAE both LOWER than persistence and climatology. Report all three in the evaluation.

# ===== Cell 6: export ONNX + metadata =====
torch.onnx.export(model, torch.zeros(1, LOOKBACK, len(FEATURES)), str(OUT / "rain_lstm.onnx"), input_names=["x"], output_names=["y"],
                  dynamic_axes={"x": {0: "batch"}, "y": {0: "batch"}}, opset_version=17)
(OUT / "rain_lstm_meta.json").write_text(json.dumps({"lookback": LOOKBACK, "horizon": HORIZON, "features": FEATURES,
    "mean": [float(v) for v in mean], "std": [float(v) for v in std], "target": "log1p_rain_mm",
    "trained_on": [START, END]}, indent=2))
# Download rain_lstm.onnx, rain_lstm_meta.json, metrics.json and kerala_daily_weather.csv
