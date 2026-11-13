# KrishiMitra v2 Build Plan: 09 Machine Learning Work Packages

Read `00-overview.md` first. These five packages can run in parallel with the backend and frontend work. Training happens on **Google Colab or Kaggle notebooks**, never on the laptop. The backend starts without the model files and the weather, wildlife and search features have fallbacks. **The disease feature has no fallback:** the old tomato model was deleted by team decision, so ML-01 is on the critical path for disease detection. Start the data collection of ML-01 (HUMAN TASK H-07a) in week 1.

Each package gives: data and folder layout, preprocessing, the notebook as numbered cells, hyperparameters, evaluation with the deck's metrics and target numbers, the exported files, how FastAPI loads them, and the fallback.

**How to use the notebook files.** `ml/01_disease_cnn.py` to `ml/04_flood_rf.py` are plain Python files split by `# ===== Cell N =====` comments. In Colab: New notebook, create one code cell per marked cell, paste, run top to bottom. Lines starting with `# !pip` are shell lines: remove the `# ` so they start with `!pip`. On Kaggle replace `/content/` with `/kaggle/working/`.

**How trained files reach the backend (same for all packages).**
1. In the notebook's file browser download the listed files from `/content/out/`.
2. Put them in the folder named in the package (`backend/models/...`). Keep the exact file names.
3. Also save `metrics.json` as `ml/results/<package>_metrics.json` (it is the evidence for the evaluation report).
4. `git add` those files, commit `ML-0N: <model> files`, push. All files are far below GitHub's 100 MB limit.
5. Restart the backend. `GET /api/health` must show the model as present.

The target numbers below are goals set by this plan (the decks name the metrics but give no numbers; assumption A11). If a target is missed, report the real number honestly in the evaluation and list what limited it.

| Package | Deck metric | Target | Output files | Destination |
|---|---|---|---|---|
| ML-01 Disease CNN | accuracy, confidence | test accuracy at least 0.90, macro F1 at least 0.88, accuracy on confident predictions at least 0.95 with at most 20% referred | `plantation_disease.onnx`, `labels.json` | `backend/models/disease/` |
| ML-02 YOLOv8 wildlife | mAP, precision, recall | mAP50 at least 0.80, precision at least 0.85, recall at least 0.75 at confidence 0.50 | `wildlife_yolov8n.onnx`, `labels.json` | `edge/models/` and `backend/models/wildlife/` |
| ML-03 Rain LSTM | RMSE, MAE | both lower than the persistence and climatology baselines on 2023 to 2025 | `rain_lstm.onnx`, `rain_lstm_meta.json` | `backend/models/weather/` |
| ML-04 Flood Random Forest | accuracy, F1 | accuracy at least 0.85, macro F1 at least 0.75 on 2020 to 2025 | `flood_rf.onnx`, `flood_rf_meta.json` | `backend/models/weather/` |
| ML-05 Sentence-BERT | none in the deck | at least 8 of 10 test queries return the expected post in the top 3 | none (pretrained) | fastembed cache |

---

## ML-01: Plantation crop disease classifier (MobileNetV2 transfer learning)

### Data (HUMAN TASK H-07a)

The classes of the model are the folder names of the training data, written as `<crop>__<disease>`. They **must** be spelled exactly like the `class_key` values in `disease_catalog` (seed file in `02-database.md`), because the class name is how a prediction finds its treatment text. Available keys:

| Crop | Class keys in the catalogue |
|---|---|
| coffee | `coffee__healthy`, `coffee__leaf_rust`, `coffee__cercospora`, `coffee__phoma`, `coffee__miner` |
| tea | `tea__healthy`, `tea__algal_leaf_spot`, `tea__anthracnose`, `tea__bird_eye_spot`, `tea__brown_blight`, `tea__gray_blight`, `tea__red_leaf_spot`, `tea__white_spot` |
| pepper | `pepper__healthy`, `pepper__foot_rot`, `pepper__pollu`, `pepper__slow_decline` |
| cardamom | `cardamom__healthy`, `cardamom__colletotrichum_blight`, `cardamom__phyllosticta_leaf_spot` |
| rubber | `rubber__healthy`, `rubber__abnormal_leaf_fall`, `rubber__powdery_mildew`, `rubber__corynespora`, `rubber__colletotrichum` |
| coconut | `coconut__healthy`, `coconut__leaf_rot`, `coconut__grey_leaf_spot` |
| nutmeg | `nutmeg__healthy`, `nutmeg__leaf_spot` |

Where to look (the plan author could not open these sites from the build environment; names are leads to search for, not verified links):

| Crop | Search for | Confidence that a public set exists |
|---|---|---|
| coffee | "JMuBEN" / "Arabica coffee leaf images dataset" (Mendeley Data; classes cercospora, healthy, leaf rust, miner, phoma); "BRACOL" | high |
| tea | "tea sickness dataset" (Kaggle; 8 folders: algal leaf, anthracnose, bird eye spot, brown blight, gray light, healthy, red leaf spot, white spot); "tea leaf disease classification" on Hugging Face | high |
| cardamom | "cardamom plant disease dataset" (Kaggle; colletotrichum blight, phyllosticta leaf spot, healthy) | medium |
| pepper | "black pepper leaf disease dataset" (Kaggle, Mendeley) | low to medium: check that it is *Piper nigrum*, not bell pepper |
| rubber | "rubber leaf disease dataset" (Roboflow Universe, Mendeley) | low to medium |
| coconut, nutmeg | "coconut leaf disease dataset" (Mendeley, Kaggle); nutmeg probably needs own photos | low |

Rules for the human who prepares the data:

1. Use only the classes for which at least **150 images** exist. It is fine to launch with fewer crops (for example coffee, tea, cardamom); the app handles any subset because the class list comes from `labels.json`.
2. Rename each dataset folder to the matching class key above. If a dataset has a disease that is not in the catalogue, either leave it out or add a catalogue row with a new `class_key` first (and verified treatment text).
3. Add **own field photos from Kerala** where possible (the deck plans this): 30 to 50 phone photos per class, one leaf filling most of the frame, daylight. Put most in training and keep at least 10 per class aside as a "field test" folder that is never trained on.
4. Record each dataset's name, link and licence in `ml/DATASETS.md`. Use only data whose licence allows academic use.
5. Upload as `/content/raw/<class_key>/*.jpg` (zip to Google Drive, mount Drive, unzip).

### Notebook `ml/01_disease_cnn.py`

```python
# ===== Cell 1: setup (Colab: Runtime > Change runtime type > T4 GPU) =====
# !pip -q install onnx onnxruntime scikit-learn
import json, random, shutil
from pathlib import Path
import numpy as np, torch, torch.nn as nn
from torch.utils.data import DataLoader, WeightedRandomSampler
from torchvision import datasets, models, transforms
from sklearn.metrics import classification_report, confusion_matrix, f1_score

SEED = 42
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
RAW = Path("/content/raw")            # /content/raw/<class_key>/*.jpg   (class_key = '<crop>__<disease>')
DATA = Path("/content/data")          # created by Cell 2: train/ val/ test/
OUT = Path("/content/out"); OUT.mkdir(exist_ok=True)
IMG, BATCH, DEVICE = 224, 32, "cuda" if torch.cuda.is_available() else "cpu"
MIN_IMAGES_PER_CLASS = 150

# ===== Cell 2: split 70 / 15 / 15 per class =====
for cls_dir in sorted(p for p in RAW.iterdir() if p.is_dir()):
    files = sorted(f for f in cls_dir.iterdir() if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
    assert len(files) >= MIN_IMAGES_PER_CLASS, "%s has only %d images" % (cls_dir.name, len(files))
    random.shuffle(files)
    a, b = int(0.70 * len(files)), int(0.85 * len(files))
    for split, part in (("train", files[:a]), ("val", files[a:b]), ("test", files[b:])):
        dest = DATA / split / cls_dir.name; dest.mkdir(parents=True, exist_ok=True)
        for f in part: shutil.copy(f, dest / f.name)

# ===== Cell 3: loaders =====
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
train_tf = transforms.Compose([transforms.RandomResizedCrop(IMG, scale=(0.6, 1.0)), transforms.RandomHorizontalFlip(),
    transforms.RandomVerticalFlip(), transforms.RandomRotation(20), transforms.ColorJitter(0.3, 0.3, 0.2, 0.02),
    transforms.ToTensor(), transforms.Normalize(MEAN, STD)])
eval_tf = transforms.Compose([transforms.Resize((IMG, IMG)), transforms.ToTensor(), transforms.Normalize(MEAN, STD)])
train_ds = datasets.ImageFolder(DATA / "train", train_tf)
val_ds = datasets.ImageFolder(DATA / "val", eval_tf)
test_ds = datasets.ImageFolder(DATA / "test", eval_tf)
CLASSES = train_ds.classes                                     # alphabetical folder names = model output order
counts = np.bincount(train_ds.targets, minlength=len(CLASSES))
sampler = WeightedRandomSampler([1.0 / counts[t] for t in train_ds.targets], len(train_ds.targets))
train_dl = DataLoader(train_ds, BATCH, sampler=sampler, num_workers=2)
val_dl = DataLoader(val_ds, BATCH, num_workers=2)
test_dl = DataLoader(test_ds, BATCH, num_workers=2)
print(len(CLASSES), "classes:", CLASSES)

# ===== Cell 4: model (MobileNetV2 transfer learning) =====
model = models.mobilenet_v2(weights=models.MobileNet_V2_Weights.IMAGENET1K_V2)
model.classifier = nn.Sequential(nn.Dropout(0.2), nn.Linear(model.last_channel, len(CLASSES)))
model.to(DEVICE)
criterion = nn.CrossEntropyLoss(label_smoothing=0.1)

def run_epoch(loader, optimizer=None):
    model.train(optimizer is not None)
    loss_sum = correct = total = 0
    with torch.set_grad_enabled(optimizer is not None):
        for x, y in loader:
            x, y = x.to(DEVICE), y.to(DEVICE)
            out = model(x); loss = criterion(out, y)
            if optimizer: optimizer.zero_grad(); loss.backward(); optimizer.step()
            loss_sum += loss.item() * len(y); correct += (out.argmax(1) == y).sum().item(); total += len(y)
    return loss_sum / total, correct / total

def fit(epochs, lr, patience=4):
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=lr, weight_decay=1e-4)
    best, bad = 0.0, 0
    for ep in range(epochs):
        tl, ta = run_epoch(train_dl, opt); vl, va = run_epoch(val_dl)
        print("epoch %2d  train %.3f/%.3f  val %.3f/%.3f" % (ep + 1, tl, ta, vl, va))
        if va > best: best, bad = va, 0; torch.save(model.state_dict(), OUT / "best.pt")
        else:
            bad += 1
            if bad >= patience: break

# ===== Cell 5: train. Phase 1 = head only. Phase 2 = unfreeze the last blocks. =====
for p in model.features.parameters(): p.requires_grad = False
fit(epochs=5, lr=1e-3)
for p in model.features[12:].parameters(): p.requires_grad = True
fit(epochs=20, lr=1e-4)
model.load_state_dict(torch.load(OUT / "best.pt"))

# ===== Cell 6: evaluate on the test split =====
model.eval(); probs, ys = [], []
with torch.no_grad():
    for x, y in test_dl:
        probs.append(torch.softmax(model(x.to(DEVICE)), 1).cpu().numpy()); ys.append(y.numpy())
probs, ys = np.concatenate(probs), np.concatenate(ys)
pred, top = probs.argmax(1), np.sort(probs, 1)
conf, margin = top[:, -1], top[:, -1] - top[:, -2]
print(classification_report(ys, pred, target_names=CLASSES, digits=3))
print(confusion_matrix(ys, pred))
confident = (conf >= 0.70) & (margin >= 0.15)                  # same rule as the backend
report = {"test_accuracy": float((pred == ys).mean()), "macro_f1": float(f1_score(ys, pred, average="macro")),
          "referred_share": float(1 - confident.mean()), "accuracy_when_confident": float((pred[confident] == ys[confident]).mean())}
print(report); (OUT / "metrics.json").write_text(json.dumps(report, indent=2))
# Targets: test_accuracy >= 0.90, macro_f1 >= 0.88, accuracy_when_confident >= 0.95, referred_share <= 0.20

# ===== Cell 7: export ONNX. Input: float32 [N,3,224,224] RGB in 0..1. Output: probabilities. =====
class Export(nn.Module):
    def __init__(self, net):
        super().__init__(); self.net = net
        self.register_buffer("mean", torch.tensor(MEAN).view(1, 3, 1, 1)); self.register_buffer("std", torch.tensor(STD).view(1, 3, 1, 1))
    def forward(self, image): return torch.softmax(self.net((image - self.mean) / self.std), dim=1)

export = Export(model.cpu()).eval()
torch.onnx.export(export, torch.rand(1, 3, IMG, IMG), str(OUT / "plantation_disease.onnx"), input_names=["image"],
                  output_names=["probs"], dynamic_axes={"image": {0: "batch"}, "probs": {0: "batch"}}, opset_version=17)
(OUT / "labels.json").write_text(json.dumps({"input_size": IMG, "classes": CLASSES}, indent=2))

# ===== Cell 8: check the ONNX file gives the same answer as PyTorch =====
import onnxruntime as ort
x = torch.rand(2, 3, IMG, IMG)
onnx_out = ort.InferenceSession(str(OUT / "plantation_disease.onnx")).run(None, {"image": x.numpy()})[0]
assert np.allclose(onnx_out, export(x).detach().numpy(), atol=1e-4); print("ONNX export verified")
# Download /content/out/plantation_disease.onnx, labels.json and metrics.json
```

Hyperparameters in one place: input 224x224; batch 32; phase 1 = 5 epochs, learning rate 1e-3, only the new head; phase 2 = up to 20 epochs, learning rate 1e-4, blocks `features[12:]` unfrozen; AdamW, weight decay 1e-4; label smoothing 0.1; early stopping after 4 epochs without better validation accuracy; class-balanced sampling; seed 42.

### Evaluation to report

`metrics.json` (test accuracy, macro F1, share referred, accuracy when confident), the printed per-class report and confusion matrix, and accuracy on the separate Kerala field-test photos (run cell 6 again with `test_ds` pointing at that folder). If the field accuracy is far below the test accuracy, say so: public datasets are lab-style photos.

### Loading in FastAPI

Already implemented in `backend/app/services/disease_model.py` (step M-01): if `backend/models/disease/plantation_disease.onnx` and `labels.json` exist they are used; nothing else changes.

**Verify after copying the files:**
```powershell
python -c "from app.services import disease_model as d; i = d.model_info(); print(i['kind'], len(i['classes']))"
```
Expected: `plantation_onnx <number of classes>`. Then check in the SQL editor that every class has treatment text:
```sql
-- paste the classes array from labels.json into the list
select k as class_without_catalog_row from unnest(array['coffee__healthy','coffee__leaf_rust']) k
where k not in (select class_key from public.disease_catalog);     -- must return no rows
```

### Fallback

There is **no fallback model**. If images for some crops cannot be found, train on the crops that have at least 150 images per class (the plan allows launching with a subset, for example coffee and tea). Farms whose crop has no class in `labels.json` still work: every upload is stored with `status = "referred"` and goes to the officer review queue (see `07-module3-monitoring.md`, section 1.1). State honestly in the presentation which crops the model covers and which are referred to an officer.

---

## ML-02: Wildlife detector (YOLOv8n)

### Data (HUMAN TASK H-07b)

1. Classes and ids are fixed: `0 elephant`, `1 wild_boar`, `2 monkey`, `3 deer`.
2. Sources named in the deck: Roboflow Universe, Kaggle, camera-trap images, own images. Search Roboflow Universe for "elephant detection", "wild boar detection", "monkey detection", "deer detection" and export each in **YOLOv8** format. Camera-trap collections are listed on LILA BC (lila.science).
3. Merge into one dataset: remap every source's class ids to the fixed ids above (in Roboflow: create one project, upload all, use "Modify classes" to rename and merge), aim for at least **400 labelled images per class**, split 70/20/10 into train/val/test.
4. Add 5 to 10 percent **background images with no label file**: empty plantation views, people, dogs, cattle, goats, vehicles, night and rain frames from the actual camera if available. This is the main defence against false alarms.
5. Night images matter (most intrusions are at night); include infrared or low-light images if the camera has night vision.
6. Record sources and licences in `ml/DATASETS.md`.
7. Upload so that the layout is `/content/wildlife/images/{train,val,test}/` and `/content/wildlife/labels/{train,val,test}/`.

### Notebook `ml/02_wildlife_yolov8.py`

```python
# ===== Cell 1: setup (Colab T4 GPU) =====
# !pip -q install ultralytics onnx onnxruntime
import json
from pathlib import Path
from ultralytics import YOLO

DATA = Path("/content/wildlife")       # YOLO format, see data.yaml below
OUT = Path("/content/out"); OUT.mkdir(exist_ok=True)
NAMES = {0: "elephant", 1: "wild_boar", 2: "monkey", 3: "deer"}   # class ids MUST be exactly these

# ===== Cell 2: data.yaml =====
# Folder layout:  /content/wildlife/images/{train,val,test}/*.jpg   /content/wildlife/labels/{train,val,test}/*.txt
# Add 5-10 % background images with NO label file (empty plantation, people, dogs, cattle) to cut false alarms.
(DATA / "data.yaml").write_text(
    "path: /content/wildlife\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n"
    + "".join("  %d: %s\n" % (i, n) for i, n in NAMES.items()))

# ===== Cell 3: train (transfer learning from COCO weights) =====
model = YOLO("yolov8n.pt")
model.train(data=str(DATA / "data.yaml"), epochs=80, imgsz=640, batch=16, patience=20, seed=42,
            hsv_v=0.5, fliplr=0.5, mosaic=1.0, project=str(OUT), name="wildlife")

# ===== Cell 4: evaluate on the test split =====
best = YOLO(str(OUT / "wildlife" / "weights" / "best.pt"))
m = best.val(data=str(DATA / "data.yaml"), split="test", conf=0.50, iou=0.45)
report = {"mAP50": float(m.box.map50), "mAP50_95": float(m.box.map), "precision": float(m.box.mp), "recall": float(m.box.mr),
          "per_class_mAP50": {NAMES[i]: float(v) for i, v in zip(m.box.ap_class_index, m.box.ap50)}}
print(report); (OUT / "metrics.json").write_text(json.dumps(report, indent=2))
# Targets: mAP50 >= 0.80, precision >= 0.85, recall >= 0.75 at conf 0.50

# ===== Cell 5: export ONNX (raw output 1 x (4+4) x 8400; NMS is done in yolo_onnx.py) =====
onnx_path = best.export(format="onnx", imgsz=640, opset=12, simplify=True, dynamic=False, nms=False)
Path(onnx_path).rename(OUT / "wildlife_yolov8n.onnx")
(OUT / "labels.json").write_text(json.dumps({"names": {str(i): n for i, n in NAMES.items()}}, indent=2))
# Download /content/out/wildlife_yolov8n.onnx, labels.json and metrics.json
```

Hyperparameters: model `yolov8n.pt` (COCO weights); 80 epochs with early stopping patience 20; image size 640; batch 16; default Ultralytics augmentation plus brightness jitter 0.5; seed 42. If recall is low for one class, add data for that class before changing parameters. `yolov8s.pt` is more accurate but about 3 times slower on a Raspberry Pi.

### Evaluation to report

mAP50, mAP50-95, precision and recall on the test split (overall and per class), from `metrics.json`. Add a false-alarm test of the whole system: run `edge/detector.py` for 10 minutes on a video with **no** target animal (people and dogs walking) and report the number of events sent (target: 0), then on a video with the animal (target: 1 event per appearance).

### Loading

Copy `wildlife_yolov8n.onnx` and `labels.json` to `edge/models/` (not in git; the folder is ignored) and to `backend/models/wildlife/` (in git). The export format is fixed by `yolo_onnx.py`: raw output of shape `(1, 4 + number of classes, 8400)`, no built-in NMS, image size 640, opset 12.

**Verify:** with any test image `animal.jpg`:
```powershell
python -c "from PIL import Image; from app.services import yolo_onnx as y; print(y.detect(Image.open('animal.jpg'), 'models/wildlife/wildlife_yolov8n.onnx', 'models/wildlife/labels.json', 0.5))"
```
Expected: a list with at least one `{'animal': ..., 'confidence': ..., 'box': [...]}`.

### Fallback

Stock COCO `yolov8n.onnx` without `labels.json`: elephant only (COCO has no wild boar, monkey or deer). Instructions are in step M-07. For the demo, an elephant video then shows the complete alert chain.

---

## ML-03: Rainfall forecast (LSTM)

### Data

Downloaded by the notebook itself from the Open-Meteo historical archive (ERA5 reanalysis): daily rain, maximum and minimum temperature and mean humidity for the 14 district centres, 2000-01-01 to 2025-12-31 (14 requests, about 133,000 rows). No account needed. IMD station data, if the team obtains it (HUMAN TASK H-09), can replace the rain column for the same dates; keep the column names.

Honest limits to state in the report: reanalysis rain is smoother than rain-gauge rain and under-reports extreme days; one point per district does not represent hill and coast differences.

### Notebook `ml/03_rain_lstm.py`

```python
# ===== Cell 1: setup (CPU is enough; GPU is faster) =====
# !pip -q install onnx onnxruntime requests pandas
import json, math, time
from pathlib import Path
import numpy as np, pandas as pd, requests, torch, torch.nn as nn

OUT = Path("/content/out"); OUT.mkdir(exist_ok=True)
DISTRICTS = {"Thiruvananthapuram": (8.52, 76.94), "Kollam": (8.89, 76.61), "Pathanamthitta": (9.26, 76.79),
             "Alappuzha": (9.50, 76.34), "Kottayam": (9.59, 76.52), "Idukki": (9.85, 76.97), "Ernakulam": (9.98, 76.30),
             "Thrissur": (10.53, 76.21), "Palakkad": (10.79, 76.65), "Malappuram": (11.05, 76.07), "Kozhikode": (11.26, 75.78),
             "Wayanad": (11.69, 76.13), "Kannur": (11.87, 75.37), "Kasaragod": (12.50, 74.99)}
START, END = "2000-01-01", "2025-12-31"
LOOKBACK, HORIZON = 30, 7
FEATURES = ["rain_mm", "tmax_c", "tmin_c", "humidity_pct", "doy_sin", "doy_cos"]   # same order as forecast_model.py

# ===== Cell 2: download daily history from the Open-Meteo archive API (14 requests) =====
frames = []
for name, (lat, lon) in DISTRICTS.items():
    r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=120, params={
        "latitude": lat, "longitude": lon, "start_date": START, "end_date": END, "timezone": "Asia/Kolkata",
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean"})
    r.raise_for_status(); d = r.json()["daily"]
    df = pd.DataFrame({"date": pd.to_datetime(d["time"]), "rain_mm": d["precipitation_sum"], "tmax_c": d["temperature_2m_max"],
                       "tmin_c": d["temperature_2m_min"], "humidity_pct": d["relative_humidity_2m_mean"]})
    df["district"] = name; frames.append(df); time.sleep(2)
data = pd.concat(frames).interpolate().bfill()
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
```

Model and hyperparameters: input 30 days x 6 features (log1p rain, max temperature, min temperature, humidity, sine and cosine of day of year), standardised with training-set mean and standard deviation; 2-layer LSTM with 64 units, dropout 0.2; linear head to 7 outputs (log1p rain for the next 7 days); Huber loss; Adam 1e-3; batch 256; 30 epochs, best validation epoch kept. Split by time: train before 2020, validation 2020 to 2022, test 2023 to 2025.

### Evaluation to report

RMSE and MAE in millimetres on the test years for the LSTM, the persistence baseline (tomorrow = today) and the climatology baseline (training mean), plus RMSE per forecast day. A daily-rain LSTM usually beats persistence clearly and climatology modestly; it does not beat a numerical weather model, which is why the app blends it at weight 0.3 instead of replacing the API.

### Loading

`forecast_model.py` (step W-03) reads `rain_lstm.onnx` and `rain_lstm_meta.json` from `backend/models/weather/`. The feature order and the log1p transform in `_feature_row` and `lstm_rain` match the notebook; do not change one without the other.

**Verify:** call `GET /api/weather/forecast?farm_id=...`: `forecast_method` is `"api+lstm"` and each day has a numeric `lstm_rain_mm`.

### Fallback

No file: forecast from the weather API only, confidence from the forecast day. Already the default.

---

## ML-04: Monsoon and flood risk (Random Forest)

### Data and labels (HUMAN TASK H-09)

Features come from `kerala_daily_weather.csv` (saved by notebook 03) through the same `risk_engine.build_features` the server uses, so training and serving cannot drift apart.

Labels, in order of preference:

1. **`flood_events.csv`** compiled by the team from KSDMA reports and news archives, columns `district,start_date,end_date,severity` with `severity` in `moderate`, `high`, `severe`. Known large events to start from: August 2018, August 2019, October 2021 (find the affected districts and dates in KSDMA documents). Days from 3 days before `start_date` to `end_date` receive the label; all other days are `low`.
2. **Weak labels** from the rule score, used automatically when the file is missing. Then the forest only learns to copy the rules. Its accuracy will look very high and means nothing about real floods. The notebook writes `"label_source": "rules"` into the metrics and the meta file; the report must say this plainly.

### Notebook `ml/04_flood_rf.py`

```python
# ===== Cell 1: setup (CPU) =====
# !pip -q install scikit-learn skl2onnx onnxruntime pandas
# Upload: kerala_daily_weather.csv (from 03), risk_engine.py (copy of backend/app/services/risk_engine.py),
#         districts.json (copy of backend/app/data/districts.json) and, if you have it, flood_events.csv
import json
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, f1_score
import risk_engine

OUT = Path("/content/out"); OUT.mkdir(exist_ok=True)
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
```

Hyperparameters: 200 trees, maximum depth 12, minimum 5 samples per leaf, balanced class weights, seed 42. Train before 2020, test 2020 to 2025.

### Evaluation to report

Accuracy and macro F1 on the test years, the per-class report (the rare `high` and `severe` classes matter most; quote their recall), the feature importances, and the label source.

### Loading

`forecast_model.flood_risk` uses `flood_rf.onnx` when present and returns `method: "random_forest"` with class probabilities; `risk_score` and `reasons` still come from the rules so the farmer always sees an explanation.

**Verify:** `GET /api/weather/risk?farm_id=...` returns `"method":"random_forest"` and a `probabilities` object.

### Fallback

The rule score in `risk_engine.rule_risk` (default).

---

## ML-05: Sentence-BERT for forum search and expert recommendation

No training. The pretrained `all-MiniLM-L6-v2` is used as is.

1. **Install check:** step S-01.
2. **Evaluation set (HUMAN TASK H-07c):** write 20 realistic forum posts (seed them through the app) and 10 search queries phrased differently from the posts, each with the post that should be found. Save as `ml/results/forum_search_eval.md`.
3. **Measure:** for each query call `GET /api/forum/search?q=...` once with `ENABLE_SEMANTIC_SEARCH=true` and once with `false`. Record whether the expected post is in the top 3. Report both hit rates; the comparison (Sentence-BERT against keyword TF-IDF) is the result to present.
4. **Fallback:** TF-IDF, automatic.
