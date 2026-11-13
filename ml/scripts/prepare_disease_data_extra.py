"""Add rubber and coconut classes to ml/data/disease/raw (see ml/DATASETS.md for sources and mapping caveats)."""
import io, random, sys, zipfile
from pathlib import Path
from PIL import Image

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("ml/data")
RAW = ROOT / "disease" / "raw"; CAP = 700; random.seed(42)

def save(img, dest, maxside=512):
    img = img.convert("RGB")
    if max(img.size) > maxside: img.thumbnail((maxside, maxside))
    dest.parent.mkdir(parents=True, exist_ok=True); img.save(dest, "JPEG", quality=92)

JOBS = [
    ("4kjz78m7x5", "Rubber_Leaf_Dataset.zip", "Rubber_Leaf_Dataset/Raw_Dataset/",
     {"Healthy": "rubber__healthy", "Anthracnose": "rubber__colletotrichum"}),
    ("gh56wbsnj5", "Coconut Tree Disease Dataset.zip", "Coconut Tree Disease Dataset/",
     {"Gray Leaf Spot": "coconut__grey_leaf_spot", "Leaf Rot": "coconut__leaf_rot"}),
]
for ds, zname, prefix, mapping in JOBS:
    zf = zipfile.ZipFile(ROOT / "raw_zips" / ds / zname)
    for folder, key in mapping.items():
        names = [n for n in zf.namelist() if n.startswith(prefix + folder + "/") and n.lower().endswith((".jpg", ".jpeg", ".png"))]
        for i, n in enumerate(random.sample(names, min(CAP, len(names)))):
            save(Image.open(io.BytesIO(zf.read(n))), RAW / key / f"{key}_{i:04d}.jpg")
        print(key, min(CAP, len(names)), "of", len(names), flush=True)