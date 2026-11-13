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
