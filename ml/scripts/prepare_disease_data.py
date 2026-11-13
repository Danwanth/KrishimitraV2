"""Build ml/data/disease/raw/<class_key>/ from the downloaded public datasets (see ml/DATASETS.md)."""
import io, random, shutil, sys, zipfile
from pathlib import Path
import pandas as pd
from PIL import Image

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("ml/data")
RAW = ROOT / "disease" / "raw"; FIELD = ROOT / "disease" / "field_test"
CAP = 700                       # images per class taken from the very large coffee dataset
random.seed(42)

def save(img, dest, maxside=512):
    img = img.convert("RGB")
    if max(img.size) > maxside: img.thumbnail((maxside, maxside))
    dest.parent.mkdir(parents=True, exist_ok=True); img.save(dest, "JPEG", quality=92)

# coffee: Mendeley JMuBEN (t2r6rszp5c) + JMuBEN2 (tgv3zb82nd), CC BY 4.0
COFFEE = {"t2r6rszp5c": {"Cerscospora": "coffee__cercospora", "Leaf rust": "coffee__leaf_rust", "Phoma": "coffee__phoma"},
          "tgv3zb82nd": {"Healthy": "coffee__healthy", "Miner": "coffee__miner"}}
for ds, mapping in COFFEE.items():
    for z in (ROOT / "raw_zips" / ds).glob("*.zip"):
        folder = next(k for k in mapping if z.name.startswith(k))
        key = mapping[folder]
        zf = zipfile.ZipFile(z)
        names = [n for n in zf.namelist() if n.lower().endswith((".jpg", ".jpeg", ".png"))]
        for i, n in enumerate(random.sample(names, min(CAP, len(names)))):
            save(Image.open(io.BytesIO(zf.read(n))), RAW / key / f"{key}_{i:04d}.jpg")
        print(key, min(CAP, len(names)), "of", len(names), flush=True)

# tea: Hugging Face Project-AgML/tea_leaf_disease_classification (CC BY-NC 4.0), 256x256 crops
TEA = {"algal_spot": "tea__algal_leaf_spot", "brown_blight": "tea__brown_blight", "gray_blight": "tea__gray_blight",
       "healthy": "tea__healthy", "red_spot": "tea__red_leaf_spot"}          # 'helopeltis' is not in disease_catalog: left out
names = ["algal_spot", "brown_blight", "gray_blight", "healthy", "helopeltis", "red_spot"]
df = pd.read_parquet(ROOT / "hf" / "tea_leaf_disease_classification" / "data" / "train-00000-of-00001.parquet")
for idx, row in df.iterrows():
    k = TEA.get(names[row["label"]])
    if k: save(Image.open(io.BytesIO(row["image"]["bytes"])), RAW / k / f"{k}_{idx:05d}.jpg")
# tea field test: independent photos from Mendeley 'tea sickness dataset' (j32xdt2ff5, CC BY 4.0), never trained on
FT = {"algal leaf": "tea__algal_leaf_spot", "brown blight": "tea__brown_blight", "gray light": "tea__gray_blight",
      "healthy": "tea__healthy", "red leaf spot": "tea__red_leaf_spot"}
zf = zipfile.ZipFile(next((ROOT / "raw_zips" / "j32xdt2ff5").glob("*.zip")))
for n in zf.namelist():
    p = Path(n)
    if n.startswith("__MACOSX") or p.suffix.lower() not in (".jpg", ".jpeg", ".png"): continue
    k = FT.get(p.parent.name.lower())
    if k: save(Image.open(io.BytesIO(zf.read(n))), FIELD / k / (p.stem + ".jpg"), 512)
for d in sorted(RAW.iterdir()): print("raw", d.name, len(list(d.iterdir())))
for d in sorted(FIELD.iterdir()): print("field", d.name, len(list(d.iterdir())))