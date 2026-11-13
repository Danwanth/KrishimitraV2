# KrishiMitra v2 Build Plan: 01 Cleanup and Fixes (Phase 0)

Read `00-overview.md` first (guardrails, conventions). This file removes the junk from the repository and prepares the ground. No feature changes yet.

All commands are PowerShell, run from the repository root `KRISHIMITRAv2\` unless a step says otherwise.

## 1. Where every known issue gets fixed

| # | Known issue | Fixed in step |
|---|---|---|
| 1 | Crop Recommendation UI calls `POST /api/advisory`, which does not exist | A-02 (endpoint), P-05 (page) |
| 2 | `api.js` calls `GET /api/schemes/recommend`, which does not exist | A-05 (endpoint), F-02 (client), P-07 (page) |
| 3 | Weather and Wildlife pages are placeholders | W-06 + P-04, M-06 + P-13 |
| 4 | `sync_schemes.py` is empty | S-07 (`run_scheme_sync` job), old file deleted in B-05 |
| 5 | `DiseaseResult.jsx` is empty | P-09 |
| 6 | Disease model is tomato, not plantation crops | C-04 (delete the old model), ML-01 (new plantation model), M-01 (loader) |
| 7 | Backend `CLASS_NAMES` are placeholders, real names only in the frontend | C-04 (`labels.json`), M-01, D-05 (catalogue names) |
| 8 | No treatment advice, no low-confidence referral | D-05 (`disease_catalog`), M-02, M-03 |
| 9 | `requirements.txt` lacks tensorflow, keras, numpy, pillow | C-05 (server uses ONNX Runtime; no TensorFlow anywhere) |
| 10 | URLs hard-coded to localhost | F-01, F-02 (`VITE_API_BASE_URL`) |
| 11 | CORS only allows `localhost:5173` | B-02, B-05 (`CORS_ORIGINS`) |
| 12 | Model files committed twice | C-02, C-04 |
| 13 | `.pyc` files tracked | C-02, C-03 |
| 14 | User info read from `localStorage` separately from the Supabase session | F-03, F-06 |

Extra problems found while reading the code (not in the original list):

| # | Problem | Fixed in step |
|---|---|---|
| 15 | Logout does not call `supabase.auth.signOut()`; the session survives | F-03, F-06 |
| 16 | `localStorage["krishimitra_user"]` is read but never written | F-06 (removed) |
| 17 | District list in `SchemesPage.jsx` has 13 districts; Kozhikode is missing | F-01 (`DISTRICTS` constant), P-07 |
| 18 | `GET /api/schemes/by-crop/{crop}` is case-sensitive | A-05 |
| 19 | A new route `/api/schemes/recommend` placed after `/{scheme_id}` would return 422 | A-05 (route order) |
| 20 | `GET /api/test-supabase` tells anyone whether secrets are loaded | B-05 (route removed) |
| 21 | Disease endpoint has no auth and no upload size limit | B-04, M-02 |
| 22 | No `.gitignore` at the repo root | C-03 |
| 23 | The old tomato model's class order was unconfirmed | No longer relevant: the tomato model is deleted in C-04 (decision: new plantation models only) |
| 24 | `beautifulsoup4` is installed but unused | C-05 |

---

## 2. Steps

### Step C-01: Create the working branch

- **Goal:** all work happens on one branch so `main` stays as it is.
- **Files:** none.
- **Do:**
  ```powershell
  git status
  git checkout -b v2-rebuild
  ```
  If `git status` shows uncommitted changes, stop and report (guardrail 8).
- **Verify:** `git branch --show-current` prints `v2-rebuild`.

### Step C-02: Remove duplicate model files and tracked bytecode

- **Goal:** fix known issues 12 and 13.
- **Files (deleted from git):** `config.json`, `metadata.json`, `model.weights.h5` at the repo root; `backend/__pycache__/*.pyc`.
- **Do:**
  ```powershell
  git rm config.json metadata.json model.weights.h5
  git rm -r --cached backend/__pycache__
  Remove-Item -Recurse -Force backend\__pycache__ -ErrorAction SilentlyContinue
  ```
  The copies in `backend/models/` are byte-identical and stay.
- **Verify:**
  ```powershell
  git ls-files | Select-String -Pattern "pycache|\.pyc$"      # prints nothing
  git ls-files config.json metadata.json model.weights.h5      # prints nothing
  git ls-files backend/models                                  # prints 3 files
  ```

### Step C-03: Add ignore files

- **Goal:** secrets, bytecode, `node_modules` and local artefacts can never be committed.
- **Files:** `.gitignore` (NEW, repo root), `backend/.gitignore` (CHANGED).
- **Do:** create `.gitignore` at the repo root with exactly this content:

```text
# secrets
.env
*.env
!.env.example

# python
__pycache__/
*.pyc
.venv/
venv/
.pytest_cache/

# node
node_modules/
dist/

# editors / OS
.vscode/
.idea/
.DS_Store
Thumbs.db

# local artefacts
edge/outbox/
edge/models/
ml/data/
ml/out/
*.pt
```

  Replace the content of `backend/.gitignore` with exactly:

```text
.env
*.env
!.env.example
__pycache__/
*.pyc
.venv/
venv/
.pytest_cache/
.vscode/
```

- **Verify:**
  ```powershell
  New-Item -ItemType File backend\.env -Force | Out-Null
  git status --short backend/.env        # prints nothing (the file is ignored)
  git check-ignore -v backend/.env       # prints the matching ignore rule
  ```
  Leave the empty `backend\.env`; step B-02 fills it.

### Step C-04: Delete the old tomato model

- **Goal:** fix known issue 7. Decision made by the team: the tomato model is **not kept**; the disease classifier is a new plantation-crop model trained in ML-01.
- **Files:** `backend/models/config.json`, `backend/models/metadata.json`, `backend/models/model.weights.h5` (DELETED).
- **Do:**
  ```powershell
  git rm backend/models/config.json backend/models/metadata.json backend/models/model.weights.h5
  ```
  (If C-02 already removed the root-level copies, that is fine; this step only removes the `backend/models/` copies.)
- **Verify:** `git ls-files backend/models` prints nothing.
- **Note:** `backend/disease.py` still imports the old model and stops working now. That is expected: it is deleted in B-05 and replaced in M-01 and M-02. Until ML-01 is finished, `POST /api/disease/predict` answers HTTP 503 "No disease model files found".

### Step C-05: Backend requirement files and `.env.example`

- **Goal:** fix known issue 9; list every environment variable in one place.
- **Files:** `backend/requirements.txt` (CHANGED), `backend/requirements-dev.txt` (NEW), `backend/.env.example` (NEW).
- **Do:** replace `backend/requirements.txt` with exactly:

```text
# Verified together on 2026-11-11 with Python 3.13: fastapi 0.162, supabase 2.34, onnxruntime 1.31,
# scikit-learn 1.9, numpy 2.5, fastembed 0.9, pydantic-settings 2.16, APScheduler 3.11, feedparser 6.0
fastapi>=0.115
uvicorn[standard]
python-multipart
python-dotenv
pydantic-settings>=2.4
supabase>=2.34
httpx
numpy
pillow
onnxruntime
scikit-learn
fastembed
feedparser
apscheduler>=3.10,<4
```

  Create `backend/requirements-dev.txt`:

```text
-r requirements.txt
pytest
```

  Create `backend/.env.example`:

```text
# Copy to backend/.env and fill in. NEVER commit backend/.env.
SUPABASE_URL=
SUPABASE_SECRET_KEY=
APP_ENV=development
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
MAX_UPLOAD_MB=5
DISEASE_CONFIDENCE_THRESHOLD=0.70
DISEASE_MARGIN_THRESHOLD=0.15
WILDLIFE_CONFIDENCE_THRESHOLD=0.50
WILDLIFE_DEDUPE_SECONDS=300
CAMERA_OFFLINE_MINUTES=15
WEATHER_CACHE_MINUTES=60
WEATHER_USER_AGENT=KrishiMitra/1.0 student-project
CRON_SECRET=
ENABLE_SCHEDULER=true
ENABLE_SEMANTIC_SEARCH=true
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
ENABLE_PUSH=false
NTFY_BASE_URL=https://ntfy.sh
# Only for backend/scripts/get_token.py (local testing). Not read by the API.
SUPABASE_PUBLISHABLE_KEY=
TEST_EMAIL=
TEST_PASSWORD=
```

- **Verify:**
  ```powershell
  cd backend
  py -3.12 -m venv .venv
  .\.venv\Scripts\Activate.ps1
  python -m pip install --upgrade pip
  pip install -r requirements-dev.txt
  python -c "import fastapi, supabase, onnxruntime, sklearn, numpy, PIL, fastembed, feedparser, apscheduler, pydantic_settings; print('imports ok')"
  ```
  Expected last line: `imports ok`. If Python 3.12 is not installed this is **HUMAN TASK H-01** (see `14-roadmap-human-tasks-questions.md`). If `onnxruntime` fails to import on Windows with a DLL error, install the "Microsoft Visual C++ Redistributable 2015-2022 (x64)" and retry (also H-01).

### Step C-06: Frontend environment file and unused assets

- **Goal:** prepare known issue 10; delete files nothing references.
- **Files:** `frontend/.env.example` (NEW); `frontend/src/assets/hero.png`, `frontend/src/assets/react.svg`, `frontend/src/assets/vite.svg`, `frontend/public/icons.svg` (DELETED).
- **Do:** create `frontend/.env.example`:

```text
# Copy to frontend/.env and fill in. The publishable key is safe in the browser; the SECRET key is not and never goes here.
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_API_BASE_URL=http://localhost:8000
```

  ```powershell
  git rm frontend/src/assets/hero.png frontend/src/assets/react.svg frontend/src/assets/vite.svg frontend/public/icons.svg
  ```
  If `frontend\.env` does not exist, copy `frontend\.env.example` to `frontend\.env`. The two Supabase values are filled by a human (**HUMAN TASK H-02**).
- **Verify:**
  ```powershell
  cd frontend
  npm install
  npm run build
  ```
  The build ends with `built in`. (The app still has the old hard-coded URLs; they are replaced in F-01 and F-02.)

### Step C-07: Continuous integration

- **Goal:** every push runs the backend tests and the frontend lint and build.
- **Files:** `.github/workflows/ci.yml` (NEW).
- **Do:** create the file with exactly:

```yaml
name: ci
on: [push, pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: backend } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r requirements-dev.txt
      - run: python -m pytest -q
  frontend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: frontend } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22" }
      - run: npm ci
      - run: npm run lint
      - run: npm run build
        env:
          VITE_SUPABASE_URL: https://example.supabase.co
          VITE_SUPABASE_PUBLISHABLE_KEY: ci-placeholder
          VITE_API_BASE_URL: http://localhost:8000
```

- **Verify:** the file exists and `git status --short` shows it as new. The backend job fails until step B-06 adds the tests folder; that is expected. From B-06 on, the job must be green after every push.
