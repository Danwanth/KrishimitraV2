"""Download the Open-Meteo archive per district with back-off on HTTP 429; writes <out>/kerala_daily_weather.csv
(same processing as cell 2 of ml/03_rain_lstm.py). Cached per district in ml/data/weather/."""
import json, sys, time
from pathlib import Path
import pandas as pd, requests

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
CACHE = Path("ml/data/weather"); CACHE.mkdir(parents=True, exist_ok=True)
DISTRICTS = {"Thiruvananthapuram": (8.52, 76.94), "Kollam": (8.89, 76.61), "Pathanamthitta": (9.26, 76.79),
             "Alappuzha": (9.50, 76.34), "Kottayam": (9.59, 76.52), "Idukki": (9.85, 76.97), "Ernakulam": (9.98, 76.30),
             "Thrissur": (10.53, 76.21), "Palakkad": (10.79, 76.65), "Malappuram": (11.05, 76.07), "Kozhikode": (11.26, 75.78),
             "Wayanad": (11.69, 76.13), "Kannur": (11.87, 75.37), "Kasaragod": (12.50, 74.99)}
START, END = "2000-01-01", "2025-12-31"
frames = []
for name, (lat, lon) in DISTRICTS.items():
    cf = CACHE / f"{name}.json"
    if not cf.exists():
        for attempt in range(12):
            r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=120, params={
                "latitude": lat, "longitude": lon, "start_date": START, "end_date": END, "timezone": "Asia/Kolkata",
                "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean"})
            if r.status_code == 429:
                wait = 70 + 30 * attempt; print(name, "429, waiting", wait, "s", flush=True); time.sleep(wait); continue
            r.raise_for_status(); cf.write_text(json.dumps(r.json()["daily"])); break
        else:
            raise SystemExit("gave up on " + name)
        print("fetched", name, flush=True); time.sleep(5)
    d = json.loads(cf.read_text())
    df = pd.DataFrame({"date": pd.to_datetime(d["time"]), "rain_mm": d["precipitation_sum"], "tmax_c": d["temperature_2m_max"],
                       "tmin_c": d["temperature_2m_min"], "humidity_pct": d["relative_humidity_2m_mean"]})
    df["district"] = name; frames.append(df)
data = pd.concat(frames)
num = ["rain_mm", "tmax_c", "tmin_c", "humidity_pct"]      # pandas 3 cannot interpolate the string column the notebook line also touches
data[num] = data[num].interpolate().bfill()
data.to_csv(OUT / "kerala_daily_weather.csv", index=False); print("wrote", len(data), "rows")