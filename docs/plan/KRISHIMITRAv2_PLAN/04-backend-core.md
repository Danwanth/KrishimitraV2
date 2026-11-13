# KrishiMitra v2 Build Plan: 04 Backend Core (Phase 2)

Read `00-overview.md` first. Steps C-01 to C-07 and D-01 to D-06 must be done. This file builds the new backend package: configuration, database client, token verification and roles, shared helpers, notifications, the test harness, and the profile, farms and notifications routers.

All code in this file was executed: the test suite at the end of the plan (18 tests) passes, and the app was started at every stage in the order given here.

**Run commands from `backend\` with the virtual environment active** (see `00-overview.md`, section 6).

## How the backend is organised

```
backend/app/
  main.py        creates the FastAPI app, CORS, health route, loads routers by name, starts the scheduler
  config.py      Settings (environment variables), paths
  db.py          get_db() = Supabase client with the secret key;  get_auth_client() = separate client for token checks
  auth.py        get_current_user (dependency), require_role(...), CurrentUser
  common.py      get_farm_or_404, read_image, upload_image, signed_url, constants
  notify.py      notify(), notify_officers()  -> table notifications (+ optional push)
  data/          JSON data files (districts, crop requirements, advisory rules, news feeds)
  routers/       one file per API area; each exposes `router`
  services/      pure logic and external calls; no FastAPI imports
```

Rules for all backend code:

1. Routers never talk to Supabase Auth and never read environment variables; they use `get_db()`, `get_settings()` and the `Depends(...)` guards.
2. Every route that takes a `farm_id` calls `get_farm_or_404(farm_id, user)` (read) or `get_farm_or_404(farm_id, user, write=True)` (change). This is the ownership check. Never query a per-farm table without it.
3. `main.py` loads routers from the fixed list `ROUTER_MODULES` and skips files that do not exist yet. **Never edit that list and never add `include_router` lines.** A router appears in the API as soon as its file exists.
4. Services may import other services only if those were built in an earlier step.

---

## Steps

### Step B-01: Package skeleton

- **Goal:** the folders of the new package exist.
- **Files (NEW, all empty):** `backend/app/__init__.py`, `backend/app/routers/__init__.py`, `backend/app/services/__init__.py`, `backend/tests/__init__.py`. Also create the empty folders `backend/app/data/` and `backend/scripts/`.
- **Do:**
  ```powershell
  cd backend
  New-Item -ItemType Directory app, app\routers, app\services, app\data, tests, scripts -Force | Out-Null
  New-Item -ItemType File app\__init__.py, app\routers\__init__.py, app\services\__init__.py, tests\__init__.py -Force | Out-Null
  ```
- **Verify:** `python -c "import app, app.routers, app.services; print('package ok')"` prints `package ok`.

### Step B-02: Settings

- **Goal:** every setting comes from `backend/.env` through one object. Fixes known issue 11 (CORS from configuration).
- **Files:** `backend/app/config.py` (NEW), `backend/.env` (filled by a human, never committed).
- **Do:** create `backend/app/config.py`:

```python
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BACKEND_DIR / "models"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(BACKEND_DIR / ".env"), extra="ignore")

    SUPABASE_URL: str
    SUPABASE_SECRET_KEY: str
    APP_ENV: str = "development"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    MAX_UPLOAD_MB: int = 5
    DISEASE_CONFIDENCE_THRESHOLD: float = 0.70
    DISEASE_MARGIN_THRESHOLD: float = 0.15
    WILDLIFE_CONFIDENCE_THRESHOLD: float = 0.50
    WILDLIFE_DEDUPE_SECONDS: int = 300
    CAMERA_OFFLINE_MINUTES: int = 15
    WEATHER_CACHE_MINUTES: int = 60
    WEATHER_USER_AGENT: str = "KrishiMitra/1.0 student-project"
    CRON_SECRET: str = ""
    ENABLE_SCHEDULER: bool = True
    ENABLE_SEMANTIC_SEARCH: bool = True
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    ENABLE_PUSH: bool = False
    NTFY_BASE_URL: str = "https://ntfy.sh"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

  **HUMAN TASK H-02:** copy `backend\.env.example` to `backend\.env` and fill `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (Supabase dashboard, Project Settings, API Keys: the **secret** key, the one that starts with `sb_secret_` or the legacy `service_role` key). Set `CRON_SECRET` to a long random string: `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
- **Verify:**
  ```powershell
  python -c "from app.config import get_settings; s = get_settings(); print(s.cors_origins, s.max_upload_bytes, bool(s.SUPABASE_URL))"
  ```
  Expected: `['http://localhost:5173', 'http://127.0.0.1:5173'] 5242880 True`.

### Step B-03: Database client, token verification and role guard

- **Goal:** FastAPI can verify a Supabase access token and knows the caller's role (JWT + RBAC requirement).
- **Files (NEW):** `backend/app/db.py`, `backend/app/auth.py`.
- **Do:** create `backend/app/db.py`:

```python
from functools import lru_cache

from supabase import Client, create_client

from .config import get_settings


@lru_cache
def get_db() -> Client:
    """Service-role client. Bypasses RLS, so every router must check ownership itself."""
    s = get_settings()
    return create_client(s.SUPABASE_URL, s.SUPABASE_SECRET_KEY)


@lru_cache
def get_auth_client() -> Client:
    """Separate client used only to verify user tokens, so get_db() never carries a user session."""
    s = get_settings()
    return create_client(s.SUPABASE_URL, s.SUPABASE_SECRET_KEY)
```

  Create `backend/app/auth.py`:

```python
import time
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException

from .db import get_auth_client, get_db

ROLES = ("farmer", "officer", "cooperative", "admin")
_CACHE: dict[str, tuple[float, "CurrentUser"]] = {}
_CACHE_SECONDS = 60


@dataclass
class CurrentUser:
    id: str
    email: str | None
    role: str
    name: str | None
    district: str | None
    farmer_category: str | None

    @property
    def is_staff(self) -> bool:
        return self.role in ("officer", "admin")


def _claims(token: str) -> dict | None:
    """Verify the Supabase access token. Uses the project's JWKS (cached) for asymmetric
    keys and falls back to an Auth server call for legacy HS256 projects."""
    try:
        res = get_auth_client().auth.get_claims(jwt=token)
        return res["claims"] if res else None
    except Exception:
        return None


def get_current_user(authorization: str | None = Header(default=None)) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization[7:].strip()
    hit = _CACHE.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    claims = _claims(token)
    if not claims or not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    rows = get_db().table("profiles").select("id,name,role,district,farmer_category").eq("id", claims["sub"]).limit(1).execute().data
    p = rows[0] if rows else {}
    user = CurrentUser(id=claims["sub"], email=claims.get("email"), role=p.get("role") or "farmer",
                       name=p.get("name"), district=p.get("district"), farmer_category=p.get("farmer_category"))
    if len(_CACHE) > 1000:
        _CACHE.clear()
    _CACHE[token] = (time.time() + _CACHE_SECONDS, user)
    return user


def require_role(*roles: str):
    """Usage: user: CurrentUser = Depends(require_role("officer", "admin"))"""
    def dep(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="You do not have permission for this action")
        return user
    return dep


def clear_auth_cache() -> None:
    _CACHE.clear()
```

- **How it works:** `get_claims` checks the token signature against the project's public keys (cached) or, for old HS256 projects, asks the Auth server. The role is **not** taken from the token; it is read from `profiles.role`, so a role change takes effect within 60 seconds (the cache time) and at once for the changed user after `clear_auth_cache()`.
- **Verify:** `python -c "from app.auth import require_role, get_current_user, CurrentUser; print('auth ok')"` prints `auth ok`. A real token is tested in B-10.

### Step B-04: Shared helpers and notifications

- **Goal:** one ownership check, one image validator (type and 5 MB limit), one way to store images privately, one way to create alerts.
- **Files (NEW):** `backend/app/common.py`, `backend/app/notify.py`.
- **Do:** create `backend/app/common.py`:

```python
"""Helpers shared by routers. Keep ownership checks here so every router uses the same rule."""
import io
from datetime import datetime, timezone

from fastapi import HTTPException, UploadFile
from PIL import Image

from .auth import CurrentUser
from .config import get_settings
from .db import get_db

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
CROPS = ["rubber", "pepper", "cardamom", "coffee", "tea", "nutmeg", "coconut"]
BUCKET_LEAF = "leaf-images"
BUCKET_WILDLIFE = "wildlife-snapshots"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_farm_or_404(farm_id: str, user: CurrentUser, write: bool = False) -> dict:
    """Farmers and cooperatives see only their own farms. Officers and admins may read any farm
    but may not modify it (write=True)."""
    rows = get_db().table("farms").select("*").eq("id", farm_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Farm not found")
    farm = rows[0]
    if farm["user_id"] != user.id and (write or not user.is_staff):
        raise HTTPException(status_code=403, detail="This farm belongs to another user")
    return farm


async def read_image(file: UploadFile) -> tuple[bytes, Image.Image]:
    """Validate type and size, then return (raw bytes, RGB PIL image)."""
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Please upload a JPG, JPEG, PNG or WEBP image.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > get_settings().max_upload_bytes:
        raise HTTPException(status_code=413, detail="Image is larger than %d MB." % get_settings().MAX_UPLOAD_MB)
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except Exception:
        raise HTTPException(status_code=400, detail="Unable to read the uploaded image.")
    return data, image.convert("RGB")


def upload_image(bucket: str, path: str, data: bytes, content_type: str) -> str:
    get_db().storage.from_(bucket).upload(path, data, {"content-type": content_type, "upsert": "true"})
    return path


def signed_url(bucket: str, path: str | None, expires_in: int = 3600) -> str | None:
    if not path:
        return None
    try:
        res = get_db().storage.from_(bucket).create_signed_url(path, expires_in)
        return res.get("signedURL") or res.get("signedUrl")
    except Exception:
        return None
```

  Create `backend/app/notify.py`:

```python
"""Create in-app notifications (table `notifications`) and optionally push them."""
import time
import uuid

import httpx

from .config import get_settings
from .db import get_db

PUSH_SEVERITIES = ("warning", "critical")
PUSH_ATTEMPTS = 3


def _post_with_retry(url: str, **kwargs) -> bool:
    for attempt in range(PUSH_ATTEMPTS):
        try:
            r = httpx.post(url, timeout=10, **kwargs)
            if r.status_code < 400:
                return True
            if r.status_code < 500 and r.status_code != 429:
                return False                       # our request is wrong: do not retry
        except httpx.HTTPError:
            pass
        time.sleep(2 ** attempt)                   # 1 s, 2 s, 4 s
    return False


def _push(profile: dict, title: str, body: str, severity: str) -> list[str]:
    s = get_settings()
    sent = []
    if profile.get("ntfy_topic"):
        ok = _post_with_retry("%s/%s" % (s.NTFY_BASE_URL.rstrip("/"), profile["ntfy_topic"]),
                              content=body.encode("utf-8"),
                              headers={"Title": title.encode("ascii", "ignore").decode(),
                                       "Priority": "urgent" if severity == "critical" else "high",
                                       "Tags": "seedling"})
        if ok:
            sent.append("ntfy")
    if profile.get("expo_push_token"):
        ok = _post_with_retry("https://exp.host/--/api/v2/push/send",
                              json={"to": profile["expo_push_token"], "title": title, "body": body, "sound": "default"})
        if ok:
            sent.append("expo")
    return sent


def notify(user_id: str, kind: str, title: str, body: str, severity: str = "info", farm_id: str | None = None,
           ref_table: str | None = None, ref_id: str | None = None, dedupe_key: str | None = None) -> dict | None:
    """Insert one notification. Returns the row, or None when (user_id, dedupe_key) already exists."""
    db = get_db()
    row = {"user_id": user_id, "kind": kind, "title": title, "body": body, "severity": severity,
           "farm_id": farm_id, "ref_table": ref_table, "ref_id": ref_id,
           "dedupe_key": dedupe_key or str(uuid.uuid4())}
    data = db.table("notifications").upsert(row, on_conflict="user_id,dedupe_key", ignore_duplicates=True).execute().data
    if not data:
        return None
    saved = data[0]
    if get_settings().ENABLE_PUSH and severity in PUSH_SEVERITIES:
        prof = db.table("profiles").select("ntfy_topic,expo_push_token").eq("id", user_id).limit(1).execute().data
        channels = _push(prof[0], title, body, severity) if prof else []
        if channels:
            db.table("notifications").update({"delivered_channels": ["in_app"] + channels}).eq("id", saved["id"]).execute()
    return saved


def notify_officers(district: str | None, **kwargs) -> int:
    """Notify officers of one district; if that district has no officer, notify every officer."""
    db = get_db()
    officers = db.table("profiles").select("id,district").eq("role", "officer").execute().data
    local = [o for o in officers if district and o.get("district") == district]
    count = 0
    for o in (local or officers):
        if notify(user_id=o["id"], **kwargs):
            count += 1
    return count
```

- **Key behaviour of `notify()`:** the pair `(user_id, dedupe_key)` is unique in the database. Calling `notify` twice with the same key inserts one row and returns `None` the second time. Push is sent only when `ENABLE_PUSH=true`, the severity is `warning` or `critical`, and the user has an `ntfy_topic` or `expo_push_token`. Push is tried 3 times with waits of 1, 2 and 4 seconds; a 4xx answer (except 429) is not retried.
- **Verify:** `python -c "from app import common, notify; print(common.CROPS, notify.PUSH_ATTEMPTS)"` prints the 7 crops and `3`.

### Step B-05: Application entry point; delete the old backend files

- **Goal:** the new app starts. Known issues 11 and 20 are fixed. The old files are removed.
- **Files:** `backend/app/main.py` (NEW); `backend/main.py`, `backend/schemes.py`, `backend/disease.py`, `backend/sync_schemes.py` (DELETED).
- **Do:** create `backend/app/main.py`:

```python
import importlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import MODELS_DIR, get_settings

# Routers are loaded by name. A router file that has not been built yet is skipped, so the app
# starts at every step of the build plan. Do not change this list.
ROUTER_MODULES = ["profile", "farms", "weather", "advisory", "schemes", "disease", "officer", "wildlife",
                  "notifications", "forum", "equipment", "news", "dashboard", "jobs"]
JOB_INTERVAL_MINUTES = {"weather_alerts": 180, "news_refresh": 360, "scheme_sync": 7 * 24 * 60, "camera_offline": 10}


def _optional(module_name: str):
    """Import app.<module_name>; return None only when that exact module does not exist yet."""
    full = "app." + module_name
    try:
        return importlib.import_module(full)
    except ModuleNotFoundError as e:
        if e.name != full:
            raise                      # a real missing dependency: show the error
        return None


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = None
    jobs = _optional("services.alert_jobs")
    if get_settings().ENABLE_SCHEDULER and jobs:
        from apscheduler.schedulers.background import BackgroundScheduler
        scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
        for name, minutes in JOB_INTERVAL_MINUTES.items():
            scheduler.add_job(jobs.JOBS[name], "interval", minutes=minutes, id=name, max_instances=1, coalesce=True)
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title="KrishiMitra API", description="Backend API for KrishiMitra", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,                 # auth uses the Authorization header, not cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Camera-Key", "X-Cron-Secret"],
)


@app.get("/")
def root():
    return {"message": "KrishiMitra API is running"}


@app.get("/api/health")
def health_check():
    disease = _optional("services.disease_model")
    return {"status": "healthy", "service": "KrishiMitra Backend", "version": app.version,
            "routers": LOADED_ROUTERS,
            "models": {"disease": disease.model_info()["kind"] if disease else None,
                       "rain_lstm": (MODELS_DIR / "weather" / "rain_lstm.onnx").exists(),
                       "flood_rf": (MODELS_DIR / "weather" / "flood_rf.onnx").exists(),
                       "wildlife_yolo": (MODELS_DIR / "wildlife" / "wildlife_yolov8n.onnx").exists(),
                       "semantic_search": get_settings().ENABLE_SEMANTIC_SEARCH}}


LOADED_ROUTERS = []
for _name in ROUTER_MODULES:
    _module = _optional("routers." + _name)
    if _module is None:
        print("Router not built yet, skipped:", _name)
        continue
    app.include_router(_module.router)
    LOADED_ROUTERS.append(_name)
```

  Then delete the old files:
  ```powershell
  git rm main.py schemes.py disease.py sync_schemes.py
  ```
- **Note:** scheme listing and disease prediction are offline on this branch until steps A-05 and M-02 recreate them. That is expected.
- **Verify:** start the server, then call it from a second PowerShell window.
  ```powershell
  uvicorn app.main:app --reload --port 8000
  ```
  ```powershell
  curl.exe -s http://localhost:8000/api/health
  ```
  Expected: JSON with `"status":"healthy"`, `"routers":[]` and `"models"` with `"disease":null`. The server log prints 14 lines `Router not built yet, skipped: ...`. `curl.exe -s -o NUL -w "%{http_code}" http://localhost:8000/api/test-supabase` prints `404`.

### Step B-06: Test harness

- **Goal:** tests run without network and without a Supabase project. Every later backend step verifies itself with `python -m pytest`.
- **Files (NEW):** `backend/tests/fake_supabase.py`, `backend/tests/conftest.py`.
- **Do:** create `backend/tests/fake_supabase.py`:

```python
"""A tiny in-memory stand-in for the Supabase client, so tests need no network and no project."""
import copy
import re
import uuid
from datetime import datetime, timezone

# child table -> {embedded table: foreign key column in the child}
FOREIGN_KEYS = {
    "cameras": {"farms": "farm_id"},
    "disease_reports": {"farms": "farm_id"},
    "wildlife_events": {"cameras": "camera_id"},
    "forum_posts": {"profiles": "user_id"},
    "forum_replies": {"profiles": "user_id"},
    "equipment": {"profiles": "owner_id"},
    "bookings": {"profiles": "renter_id", "equipment": "equipment_id"},
}
DEFAULTS = {
    "notifications": {"is_read": False, "delivered_channels": ["in_app"]},
    "forum_posts": {"reply_count": 0},
    "wildlife_events": {"acknowledged": False},
    "government_schemes": {"is_active": True},
}
INT_ID_TABLES = {"government_schemes"}


class Result:
    def __init__(self, data, count=None):
        self.data, self.count = data, count


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.rows = db.tables.setdefault(table, [])
        self.filters, self.orders = [], []
        self.op, self.payload = "select", None
        self.columns, self.want_count = "*", False
        self.start, self.stop = 0, None
        self.on_conflict, self.ignore_duplicates = None, False

    # ---- operations ----
    def select(self, columns="*", count=None):
        self.columns, self.want_count = columns, count is not None
        return self

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def upsert(self, payload, on_conflict=None, ignore_duplicates=False):
        self.op, self.payload = "upsert", payload
        self.on_conflict, self.ignore_duplicates = on_conflict, ignore_duplicates
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    # ---- filters ----
    def _f(self, fn):
        self.filters.append(fn)
        return self

    def eq(self, col, val): return self._f(lambda r: r.get(col) == val)
    def neq(self, col, val): return self._f(lambda r: r.get(col) != val)
    def in_(self, col, vals): return self._f(lambda r: r.get(col) in list(vals))
    def gte(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) >= str(val))
    def lte(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) <= str(val))
    def lt(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) < str(val))

    def order(self, col, desc=False):
        self.orders.append((col, desc))
        return self

    def limit(self, n):
        self.stop = self.start + n
        return self

    def range(self, start, end):
        self.start, self.stop = start, end + 1
        return self

    # ---- execution ----
    def _new_row(self, payload):
        row = {**DEFAULTS.get(self.table, {}), **copy.deepcopy(payload)}
        if "id" not in row and self.table not in ("weather_cache",):
            row["id"] = (max([r["id"] for r in self.rows], default=0) + 1) if self.table in INT_ID_TABLES else str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        row.setdefault("created_at", now)
        if self.table == "weather_alerts":
            row.setdefault("issued_at", now)
        return row

    def _project(self, row):
        """Return only the selected columns, like PostgREST does, and resolve embedded tables."""
        if self.columns.strip() == "*":
            return copy.deepcopy(row)
        out = {}
        for part in re.findall(r"\w+\([^)]*\)|[\w*]+", self.columns):
            if "(" in part:
                name, cols = part[:-1].split("(", 1)
                fk = FOREIGN_KEYS[self.table][name]
                parent = next((p for p in self.db.tables.get(name, []) if p.get("id") == row.get(fk)), None)
                out[name] = {c.strip(): parent.get(c.strip()) for c in cols.split(",")} if parent else None
            else:
                out[part] = copy.deepcopy(row.get(part))
        return out

    def execute(self):
        if self.op == "insert":
            payloads = self.payload if isinstance(self.payload, list) else [self.payload]
            new = [self._new_row(p) for p in payloads]
            self.rows.extend(new)
            return Result(copy.deepcopy(new))
        if self.op == "upsert":
            payloads = self.payload if isinstance(self.payload, list) else [self.payload]
            keys = [k.strip() for k in (self.on_conflict or "id").split(",")]
            out = []
            for p in payloads:
                match = next((r for r in self.rows if all(r.get(k) == p.get(k) for k in keys)), None)
                if match and self.ignore_duplicates:
                    continue
                if match:
                    match.update(copy.deepcopy(p))
                    out.append(copy.deepcopy(match))
                else:
                    row = self._new_row(p)
                    self.rows.append(row)
                    out.append(copy.deepcopy(row))
            return Result(out)
        matched = [r for r in self.rows if all(f(r) for f in self.filters)]
        if self.op == "update":
            for r in matched:
                r.update(copy.deepcopy(self.payload))
            return Result(copy.deepcopy(matched))
        if self.op == "delete":
            for r in matched:
                self.rows.remove(r)
            return Result(copy.deepcopy(matched))
        total = len(matched)
        for col, desc in reversed(self.orders):
            matched.sort(key=lambda r: (r.get(col) is None, str(r.get(col))), reverse=desc)
        matched = matched[self.start:self.stop]
        return Result([self._project(r) for r in matched], total if self.want_count else None)


class Bucket:
    def __init__(self, files, name):
        self.files, self.name = files, name

    def upload(self, path, data, options=None):
        self.files[(self.name, path)] = data

    def create_signed_url(self, path, expires_in):
        return {"signedURL": "https://fake.storage/%s/%s?token=test" % (self.name, path)}


class Storage:
    def __init__(self):
        self.files = {}

    def from_(self, name):
        return Bucket(self.files, name)


class FakeSupabase:
    def __init__(self):
        self.tables = {}
        self.storage = Storage()

    def table(self, name):
        return Query(self, name)
```

  Create `backend/tests/conftest.py`:

```python
import io
import os

os.environ.update({"SUPABASE_URL": "https://test.supabase.co", "SUPABASE_SECRET_KEY": "test-secret",
                   "ENABLE_SCHEDULER": "false", "ENABLE_SEMANTIC_SEARCH": "false", "ENABLE_PUSH": "false",
                   "CRON_SECRET": "test-cron-secret"})

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import auth, db
from app.auth import CurrentUser
from app.main import app
from tests.fake_supabase import FakeSupabase

FARMER = CurrentUser(id="11111111-1111-1111-1111-111111111111", email="farmer@test.in", role="farmer", name="Test Farmer", district="Idukki", farmer_category="small")
FARMER2 = CurrentUser(id="22222222-2222-2222-2222-222222222222", email="farmer2@test.in", role="farmer", name="Second Farmer", district="Wayanad", farmer_category="marginal")
OFFICER = CurrentUser(id="33333333-3333-3333-3333-333333333333", email="officer@test.in", role="officer", name="Test Officer", district="Idukki", farmer_category=None)


def png_bytes(color=(40, 160, 60)):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color).save(buf, format="PNG")
    return buf.getvalue()


def fake_weather(rain=(150.0, 120.0, 90.0, 10.0, 0.0, 0.0, 0.0)):
    def provider(lat, lon):
        days = [{"date": "2099-08-%02d" % (i + 1), "rain_mm": mm, "rain_probability_pct": 90, "tmax_c": 29.0, "tmin_c": 22.0,
                 "humidity_pct": 92, "wind_kmh": 25.0, "weather_code": 63} for i, mm in enumerate(rain)]
        past = [{"date": "2099-07-%02d" % (i + 1), "rain_mm": 20.0, "tmax_c": 29.0, "tmin_c": 22.0, "humidity_pct": 90,
                 "wind_kmh": 15.0, "weather_code": 61, "rain_probability_pct": None} for i in range(30)]
        return {"provider": "open-meteo", "current": {"temperature_c": 25.0, "humidity_pct": 92, "rain_mm": 2.0, "wind_kmh": 12.0, "weather_code": 63},
                "past_daily": past, "daily": days}
    return provider


@pytest.fixture
def fake_db(monkeypatch):
    fake = FakeSupabase()
    for u in (FARMER, FARMER2, OFFICER):
        fake.tables.setdefault("profiles", []).append({"id": u.id, "name": u.name, "role": u.role, "district": u.district,
                                                       "farmer_category": u.farmer_category, "expertise": None})
    monkeypatch.setattr(db, "create_client", lambda url, key: fake)
    db.get_db.cache_clear()
    auth.clear_auth_cache()
    try:                                             # these service files appear later in the build
        from app.services import geo
        monkeypatch.setattr(geo, "get_elevation", lambda lat, lon: 900.0)
        from app.services import weather_client
        monkeypatch.setattr(weather_client, "_open_meteo", fake_weather())
    except ImportError:
        pass
    yield fake
    db.get_db.cache_clear()
    app.dependency_overrides.clear()


@pytest.fixture
def client(fake_db):
    return TestClient(app)


@pytest.fixture
def as_user():
    """as_user(FARMER) makes every following request act as that user."""
    def switch(user: CurrentUser):
        app.dependency_overrides[auth.get_current_user] = lambda: user
    return switch


@pytest.fixture
def farm(client, as_user):
    as_user(FARMER)
    r = client.post("/api/farms", json={"name": "Hill Plot", "crop_type": "pepper", "area_ha": 0.8, "district": "Idukki"})
    assert r.status_code == 201, r.text
    return r.json()["farm"]
```

- **What the harness gives each test:** `client` (FastAPI test client on an empty in-memory database with three profiles), `as_user(FARMER | FARMER2 | OFFICER)` to act as a user without a token, `farm` (creates one pepper farm in Idukki as `FARMER`), `fake_db` (direct access to the in-memory tables), and a fixed fake weather forecast with very heavy rain.
- **Do not edit `fake_supabase.py` or `conftest.py` in later steps.** If a later test fails, the router or service is wrong, not the harness (guardrail 7).
- **Verify:** `python -m pytest -q` prints `no tests ran` and exits without an import error.

### Step B-07: District data and geo helper

- **Goal:** one source for the 14 districts, their centre coordinates and the flood-prone index; altitude lookup.
- **Files (NEW):** `backend/app/data/districts.json`, `backend/app/services/geo.py`.
- **Do:** create `backend/app/data/districts.json`:

```json
{
  "Thiruvananthapuram": {"lat": 8.52, "lon": 76.94, "flood_prone_index": 0.4},
  "Kollam": {"lat": 8.89, "lon": 76.61, "flood_prone_index": 0.5},
  "Pathanamthitta": {"lat": 9.26, "lon": 76.79, "flood_prone_index": 0.8},
  "Alappuzha": {"lat": 9.50, "lon": 76.34, "flood_prone_index": 1.0},
  "Kottayam": {"lat": 9.59, "lon": 76.52, "flood_prone_index": 0.8},
  "Idukki": {"lat": 9.85, "lon": 76.97, "flood_prone_index": 0.7},
  "Ernakulam": {"lat": 9.98, "lon": 76.30, "flood_prone_index": 0.8},
  "Thrissur": {"lat": 10.53, "lon": 76.21, "flood_prone_index": 0.7},
  "Palakkad": {"lat": 10.79, "lon": 76.65, "flood_prone_index": 0.5},
  "Malappuram": {"lat": 11.05, "lon": 76.07, "flood_prone_index": 0.6},
  "Kozhikode": {"lat": 11.26, "lon": 75.78, "flood_prone_index": 0.6},
  "Wayanad": {"lat": 11.69, "lon": 76.13, "flood_prone_index": 0.7},
  "Kannur": {"lat": 11.87, "lon": 75.37, "flood_prone_index": 0.5},
  "Kasaragod": {"lat": 12.50, "lon": 74.99, "flood_prone_index": 0.4}
}
```

  Create `backend/app/services/geo.py`:

```python
"""District table and elevation lookup. No dependency on other services."""
import json
from pathlib import Path

import httpx

DISTRICTS = json.loads((Path(__file__).resolve().parent.parent / "data" / "districts.json").read_text(encoding="utf-8"))
ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"


def district_point(district: str | None) -> tuple[float, float] | None:
    d = DISTRICTS.get(district or "")
    return (d["lat"], d["lon"]) if d else None


def flood_prone_index(district: str | None) -> float:
    return DISTRICTS.get(district or "", {}).get("flood_prone_index", 0.5)


def get_elevation(lat: float, lon: float) -> float | None:
    """Metres above sea level from the Open-Meteo elevation API, or None when it cannot be reached."""
    try:
        r = httpx.get(ELEVATION_URL, params={"latitude": lat, "longitude": lon}, timeout=10)
        r.raise_for_status()
        return float(r.json()["elevation"][0])
    except Exception:
        return None
```

- **Assumption:** `flood_prone_index` (0 to 1) is an estimate by the plan author, highest for the low-lying Kuttanad district (Alappuzha). Replace it with KSDMA data when available (HUMAN TASK H-09).
- **Verify:** `python -c "from app.services import geo; print(len(geo.DISTRICTS), geo.district_point('Idukki'), geo.flood_prone_index('Alappuzha'))"` prints `14 (9.85, 76.97) 1.0`.

### Step B-08: Profile router

- **Goal:** `GET/PATCH /api/me`, push topic, admin user list and role change.
- **Files (NEW):** `backend/app/routers/profile.py`.
- **Do:**

```python
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import CurrentUser, clear_auth_cache, get_current_user, require_role
from ..config import get_settings
from ..db import get_db

router = APIRouter(prefix="/api", tags=["Profile"])
PROFILE_COLUMNS = "id,name,role,region,district,phone,farmer_category,expertise,ntfy_topic,created_at"


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    region: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=50)
    farmer_category: Literal["marginal", "small", "other"] | None = None
    expertise: str | None = Field(default=None, max_length=1000)
    expo_push_token: str | None = Field(default=None, max_length=200)


class RoleUpdate(BaseModel):
    role: Literal["farmer", "officer", "cooperative", "admin"]


def _profile(user_id: str) -> dict:
    rows = get_db().table("profiles").select(PROFILE_COLUMNS).eq("id", user_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Profile not found")
    return rows[0]


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user)):
    return {"success": True, "user": {**_profile(user.id), "email": user.email}}


@router.patch("/me")
def update_me(body: ProfileUpdate, user: CurrentUser = Depends(get_current_user)):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    if changes.get("expertise"):
        try:                                   # embeddings.py is built later (Module 4); until then store no vector
            from ..services import embeddings
            vec = embeddings.embed([changes["expertise"]])
        except ImportError:
            vec = None
        changes["expertise_embedding"] = vec[0] if vec else None
    get_db().table("profiles").update(changes).eq("id", user.id).execute()
    clear_auth_cache()
    return {"success": True, "user": {**_profile(user.id), "email": user.email}}


@router.post("/me/ntfy-topic")
def create_ntfy_topic(user: CurrentUser = Depends(get_current_user)):
    topic = "km-" + secrets.token_hex(16)
    get_db().table("profiles").update({"ntfy_topic": topic}).eq("id", user.id).execute()
    return {"success": True, "topic": topic, "subscribe_url": "%s/%s" % (get_settings().NTFY_BASE_URL.rstrip("/"), topic)}


@router.get("/admin/users")
def list_users(role: str | None = None, _: CurrentUser = Depends(require_role("admin"))):
    q = get_db().table("profiles").select(PROFILE_COLUMNS).order("created_at", desc=True).limit(500)
    if role:
        q = q.eq("role", role)
    users = q.execute().data
    return {"success": True, "count": len(users), "users": users}


@router.patch("/admin/users/{user_id}/role")
def set_role(user_id: str, body: RoleUpdate, admin: CurrentUser = Depends(require_role("admin"))):
    if user_id == admin.id and body.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")
    data = get_db().table("profiles").update({"role": body.role}).eq("id", user_id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="User not found")
    clear_auth_cache()
    return {"success": True, "user_id": user_id, "role": body.role}
```

- **Verify:** `python -c "import os; os.environ['ENABLE_SCHEDULER']='false'; from app.main import LOADED_ROUTERS; print(LOADED_ROUTERS)"` prints `['profile']`.

### Step B-09: Farms router

- **Goal:** farm profile and plantation management (the base of every module).
- **Files (NEW):** `backend/app/routers/farms.py`, `backend/tests/test_farms_api.py`.
- **Do:** create `backend/app/routers/farms.py`:

```python
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..common import get_farm_or_404
from ..db import get_db
from ..services import geo

router = APIRouter(prefix="/api/farms", tags=["Farms"])
Crop = Literal["rubber", "pepper", "cardamom", "coffee", "tea", "nutmeg", "coconut"]
Soil = Literal["laterite", "loamy", "clay", "sandy"]


class FarmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    crop_type: Crop
    area_ha: float = Field(gt=0, le=10000)
    district: str = Field(min_length=1, max_length=50)
    location_name: str | None = Field(default=None, max_length=150)
    latitude: float | None = Field(default=None, ge=8.0, le=13.0)
    longitude: float | None = Field(default=None, ge=74.5, le=77.6)
    altitude_m: float | None = Field(default=None, ge=0, le=2700)
    soil_type: Soil | None = None


class FarmUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    crop_type: Crop | None = None
    area_ha: float | None = Field(default=None, gt=0, le=10000)
    district: str | None = Field(default=None, min_length=1, max_length=50)
    location_name: str | None = Field(default=None, max_length=150)
    latitude: float | None = Field(default=None, ge=8.0, le=13.0)
    longitude: float | None = Field(default=None, ge=74.5, le=77.6)
    altitude_m: float | None = Field(default=None, ge=0, le=2700)
    soil_type: Soil | None = None


def _fill_location(row: dict) -> dict:
    """Missing coordinates -> district centre. Missing altitude -> elevation API (may stay None)."""
    if row.get("district") not in geo.DISTRICTS:
        raise HTTPException(status_code=400, detail="Unknown district. Use one of the 14 Kerala districts.")
    if row.get("latitude") is None or row.get("longitude") is None:
        row["latitude"], row["longitude"] = geo.district_point(row["district"])
    if row.get("altitude_m") is None:
        row["altitude_m"] = geo.get_elevation(row["latitude"], row["longitude"])
    return row


@router.get("")
def list_farms(user: CurrentUser = Depends(get_current_user)):
    farms = get_db().table("farms").select("*").eq("user_id", user.id).order("created_at").execute().data
    return {"success": True, "count": len(farms), "farms": farms}


@router.post("", status_code=201)
def create_farm(body: FarmCreate, user: CurrentUser = Depends(get_current_user)):
    row = _fill_location({**body.model_dump(), "user_id": user.id})
    farm = get_db().table("farms").insert(row).execute().data[0]
    return {"success": True, "farm": farm}


@router.get("/{farm_id}")
def get_farm(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    return {"success": True, "farm": get_farm_or_404(farm_id, user)}


@router.patch("/{farm_id}")
def update_farm(farm_id: str, body: FarmUpdate, user: CurrentUser = Depends(get_current_user)):
    farm = get_farm_or_404(farm_id, user, write=True)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    if "district" in changes and "latitude" not in changes:
        changes["latitude"] = changes["longitude"] = changes["altitude_m"] = None
    merged = _fill_location({**farm, **changes})
    changes.update({k: merged[k] for k in ("latitude", "longitude", "altitude_m")})
    updated = get_db().table("farms").update(changes).eq("id", farm_id).execute().data[0]
    return {"success": True, "farm": updated}


@router.delete("/{farm_id}")
def delete_farm(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    get_farm_or_404(farm_id, user, write=True)
    get_db().table("farms").delete().eq("id", farm_id).execute()
    return {"success": True, "deleted_id": farm_id}
```

  Create `backend/tests/test_farms_api.py`:

```python
from tests.conftest import FARMER2, OFFICER


def test_requires_token(client):
    assert client.get("/api/farms").status_code == 401


def test_farm_crud_and_ownership(client, as_user, farm):
    assert farm["latitude"] == 9.85 and farm["altitude_m"] == 900.0
    assert client.get("/api/farms").json()["count"] == 1
    assert client.patch("/api/farms/%s" % farm["id"], json={"area_ha": 1.5}).json()["farm"]["area_ha"] == 1.5
    assert client.post("/api/farms", json={"name": "x", "crop_type": "mango", "area_ha": 1, "district": "Idukki"}).status_code == 422
    as_user(FARMER2)
    assert client.get("/api/farms/%s" % farm["id"]).status_code == 403
    as_user(OFFICER)
    assert client.get("/api/farms/%s" % farm["id"]).status_code == 200
    assert client.delete("/api/farms/%s" % farm["id"]).status_code == 403
```

- **Verify:** `python -m pytest -q` prints `2 passed`.

### Step B-10: Notifications router and a real-token check

- **Goal:** users can list and mark notifications; the whole chain browser token, FastAPI, Supabase is proven once with real services.
- **Files (NEW):** `backend/app/routers/notifications.py`, `backend/scripts/get_token.py`.
- **Do:** create `backend/app/routers/notifications.py`:

```python
from fastapi import APIRouter, Depends, HTTPException, Query

from ..auth import CurrentUser, get_current_user
from ..db import get_db

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(unread_only: bool = False, limit: int = Query(default=30, ge=1, le=100),
                       user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    q = db.table("notifications").select("id,kind,title,body,severity,farm_id,ref_table,ref_id,is_read,created_at").eq("user_id", user.id)
    if unread_only:
        q = q.eq("is_read", False)
    rows = q.order("created_at", desc=True).limit(limit).execute().data
    unread = db.table("notifications").select("id", count="exact").eq("user_id", user.id).eq("is_read", False).limit(1).execute().count or 0
    return {"success": True, "count": len(rows), "unread_count": unread, "notifications": rows}


@router.post("/read-all")
def read_all(user: CurrentUser = Depends(get_current_user)):
    get_db().table("notifications").update({"is_read": True}).eq("user_id", user.id).eq("is_read", False).execute()
    return {"success": True}


@router.post("/{notification_id}/read")
def read_one(notification_id: str, user: CurrentUser = Depends(get_current_user)):
    data = get_db().table("notifications").update({"is_read": True}).eq("id", notification_id).eq("user_id", user.id).execute().data
    if not data:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"success": True, "notification_id": notification_id}
```

  Create `backend/scripts/get_token.py`:

```python
"""Print an access token for manual API testing.  Usage (from backend/):  python scripts/get_token.py
Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, TEST_EMAIL and TEST_PASSWORD in backend/.env."""
import os
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_PUBLISHABLE_KEY"])
session = client.auth.sign_in_with_password({"email": os.environ["TEST_EMAIL"], "password": os.environ["TEST_PASSWORD"]}).session
print(session.access_token)
```

  **HUMAN TASK H-02 (continued):** add to `backend\.env` the publishable key (`SUPABASE_PUBLISHABLE_KEY`) and the email and password of the test farmer from step D-06 (`TEST_EMAIL`, `TEST_PASSWORD`).
- **Verify (needs the real Supabase project and migrations D-02 to D-04):** with the server running,
  ```powershell
  $token = python scripts\get_token.py
  curl.exe -s -H "Authorization: Bearer $token" http://localhost:8000/api/me
  '{"name":"Hill Plot","crop_type":"pepper","area_ha":0.8,"district":"Idukki"}' | Set-Content -Encoding ascii farm.json
  curl.exe -s -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "@farm.json" http://localhost:8000/api/farms
  Remove-Item farm.json
  curl.exe -s -H "Authorization: Bearer $token" http://localhost:8000/api/farms
  curl.exe -s -H "Authorization: Bearer $token" http://localhost:8000/api/notifications
  curl.exe -s -o NUL -w "%{http_code}" http://localhost:8000/api/farms
  ```
  Expected in order: the farmer's profile with `"role":"farmer"`; a created farm with `latitude` 9.85 and a numeric `altitude_m`; a list with `"count":1`; `"count":0,"unread_count":0`; `401`.
  Also run `python -m pytest -q` (still `2 passed`) and check `curl.exe -s http://localhost:8000/api/health` shows `"routers":["profile","farms","notifications"]`.
- If the first call returns 401 with a valid login, report it (guardrail 8) with the output of `python -c "import supabase; print(supabase.__version__)"`; the plan needs version 2.34 or newer.
