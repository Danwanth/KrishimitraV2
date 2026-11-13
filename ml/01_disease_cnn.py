# ===== Cell 1: setup (Colab: Runtime > Change runtime type > T4 GPU) =====
# !pip -q install onnx onnxruntime scikit-learn
import json, os, random, shutil
from pathlib import Path
import numpy as np, torch, torch.nn as nn
from torch.utils.data import DataLoader, WeightedRandomSampler
from torchvision import datasets, models, transforms
from sklearn.metrics import classification_report, confusion_matrix, f1_score

SEED = 42
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
RAW = Path(os.environ.get("KM_RAW", "/content/raw"))            # /content/raw/<class_key>/*.jpg   (class_key = '<crop>__<disease>')
DATA = Path(os.environ.get("KM_DATA", "/content/data"))          # created by Cell 2: train/ val/ test/
OUT = Path(os.environ.get("KM_OUT", "/content/out")); OUT.mkdir(parents=True, exist_ok=True)
NUM_WORKERS = int(os.environ.get("KM_WORKERS", "2"))          # local Windows runs: KM_WORKERS=0
FIELD = os.environ.get("KM_FIELD")                            # optional folder of independent field photos (same class folders)
IMG, BATCH, DEVICE = 224, 32, "cuda" if torch.cuda.is_available() else "cpu"
MIN_IMAGES_PER_CLASS = 150

# ===== Cell 2: split 70 / 15 / 15 per class =====
if DATA.exists(): shutil.rmtree(DATA)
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
train_dl = DataLoader(train_ds, BATCH, sampler=sampler, num_workers=NUM_WORKERS)
val_dl = DataLoader(val_ds, BATCH, num_workers=NUM_WORKERS)
test_dl = DataLoader(test_ds, BATCH, num_workers=NUM_WORKERS)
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
if FIELD:                                                      # extra: accuracy on independent photos never used for training
    field_ds = datasets.ImageFolder(FIELD, eval_tf); fp = []
    with torch.no_grad():
        for x, y in DataLoader(field_ds, BATCH, num_workers=NUM_WORKERS):
            fp.append(torch.softmax(model(x.to(DEVICE)), 1).cpu().numpy())
    fp = np.concatenate(fp); name_to_idx = {c: i for i, c in enumerate(CLASSES)}
    fy = np.array([name_to_idx[field_ds.classes[t]] for t in field_ds.targets]); ft = np.sort(fp, 1)
    fconf = (ft[:, -1] >= 0.70) & (ft[:, -1] - ft[:, -2] >= 0.15)
    field_report = {"field_images": int(len(fy)), "field_accuracy": float((fp.argmax(1) == fy).mean()), "field_referred_share": float(1 - fconf.mean()),
                    "field_accuracy_when_confident": float((fp.argmax(1)[fconf] == fy[fconf]).mean()) if fconf.any() else None}
    print(field_report); report.update(field_report); (OUT / "metrics.json").write_text(json.dumps(report, indent=2))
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
