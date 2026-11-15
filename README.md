# KrishiMitra v2

KrishiMitra is an AI-powered plantation intelligence, risk management and farmer services platform for Kerala (rubber, pepper, cardamom, coffee, tea, nutmeg, coconut). It is a React PWA backed by a FastAPI service and a Supabase database. Every trained model runs through ONNX Runtime.

**Modules**
1. Plantation Intelligence: crop advisory from a rule base, farm-specific advisories, government scheme recommender (27 verified Central, Kerala and commodity board schemes; search understands vague, misspelt and Malayalam words).
2. Weather and Risk: 7-day forecast with a rain LSTM, flood risk with a Random Forest, automatic alerts.
3. Smart Monitoring: wildlife detection with YOLOv8 at the edge, leaf disease detection with a CNN and an officer review queue.
4. Farmer Services: forum with semantic search (Sentence-BERT), equipment rental with fair booking allocation, agriculture news.

## Repository layout
```
backend/    FastAPI app (app/routers, app/services, app/data), models/, tests/
frontend/   React + Vite + Tailwind PWA (src/pages, src/components, src/api)
edge/       wildlife detector that runs next to a camera
ml/         training scripts, results, dataset notes (not deployed)
supabase/   migrations/ (001..015) and seed/
docs/research/govt_schemes/  scheme data with sources and verification notes
docs/plan/  build plan and reference code
PROGRESS.md build tracker; CLAUDE.md working rules
```

## Requirements
Python 3.11 or newer (3.12 recommended), Node.js 22 (or 20), Git, and a Supabase project (free tier is enough).

## First-time setup
**Database.** In the Supabase SQL editor run `supabase/migrations/001_...sql` to `015_...sql` in order, then the seeds `supabase/seed/seed_disease_catalog.sql` and `supabase/seed/seed_govt_schemes.sql`. (`seed_demo_schemes.sql` holds the old [DEMO] placeholders; `seed_govt_schemes.sql` removes them, so it is not needed.)

**Scheme data.** The schemes live in `docs/research/govt_schemes/schemes.json` (each with its sources and a verification status). After editing that file, rebuild the seed with `python supabase/seed/build_govt_schemes_seed.py` (from the repo root) and run the new `seed_govt_schemes.sql` again; it replaces the earlier rows by name. Officers can also edit schemes in the app (Manage schemes page).

**Backend** (PowerShell, in `backend\`):
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env     # then fill in SUPABASE_URL and SUPABASE_SECRET_KEY
```

**Frontend** (in `frontend\`):
```powershell
copy .env.example .env     # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_API_BASE_URL
npm install
```

Optional demo accounts: `python scripts/seed_demo.py` in `backend\` (farmer, officer, admin; passwords are read from `backend\.env`).

## Run
| Window | Folder | Commands | Address |
|---|---|---|---|
| backend | `backend\` | `.\.venv\Scripts\Activate.ps1` then `uvicorn app.main:app --reload --port 8000` | http://localhost:8000 (API docs at `/docs`) |
| frontend | `frontend\` | `npm run dev` | http://localhost:5173 |
| edge detector (wildlife only) | `edge\` | activate its venv, then `python detector.py` | none |

Open http://localhost:5173. Keep these ports: the backend only accepts the frontend from port 5173 (`CORS_ORIGINS`) and the frontend calls the API on 8000 (`VITE_API_BASE_URL`). If either port is taken, close the other program first, otherwise the site shows "Cannot reach the server".

Set `ENABLE_SCHEDULER=true` in `backend\.env` to run the periodic jobs from the laptop backend.

## Tests
```powershell
cd backend ; python -m pytest -q      # uses a fake database, no Supabase needed
cd frontend ; npm run lint ; npm run build
```

## Model files
| File | Folder | If missing |
|---|---|---|
| `rain_lstm.onnx` + `_meta.json` | `backend/models/weather/` | forecast uses the weather API only (`forecast_method: api`) |
| `flood_rf.onnx` + `_meta.json` | `backend/models/weather/` | risk uses the rule engine (`method: rules`) |
| `wildlife_yolov8n.onnx` | `backend/models/wildlife/` | wildlife image check is disabled |
| disease CNN `.onnx` + class list | `backend/models/disease/` | disease predictions are disabled until the model is added |

`GET /api/health` shows which models are loaded. Training details and measured metrics are in `PROGRESS.md` (ML models table) and `ml/results/`.

## Edge detector
In `edge\`: create a venv, `pip install -r requirements.txt`, copy `.env.example` to `.env`, set `KM_API_URL` and `KM_CAMERA_KEY` (register the camera on the Cameras page; the key is shown once), put the model at `edge/models/`, then run `python detector.py`. Detections are confirmed over several frames and queued locally if the backend is offline.

## Environment variables (names only)
- Backend: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `APP_ENV`, `CORS_ORIGINS`, `MAX_UPLOAD_MB`, `DISEASE_CONFIDENCE_THRESHOLD`, `DISEASE_MARGIN_THRESHOLD`, `WILDLIFE_CONFIDENCE_THRESHOLD`, `WILDLIFE_DEDUPE_SECONDS`, `CAMERA_OFFLINE_MINUTES`, `WEATHER_CACHE_MINUTES`, `WEATHER_USER_AGENT`, `CRON_SECRET`, `ENABLE_SCHEDULER`, `ENABLE_SEMANTIC_SEARCH`, `EMBEDDING_MODEL`, `ENABLE_PUSH`, `NTFY_BASE_URL`
- Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`
- Edge: `KM_API_URL`, `KM_CAMERA_KEY`, `KM_SOURCE`, `KM_CONF`, `KM_FPS`, `KM_WINDOW`, `KM_MIN_HITS`, `KM_COOLDOWN`

The Supabase secret key belongs only in `backend\.env`, never in `frontend\`.

## Deployment (summary)
Backend on Render (`render.yaml`, free web service, `ENABLE_SCHEDULER=false`); frontend on Vercel (`frontend/vercel.json`, root directory `frontend`); set `VITE_API_BASE_URL` to the Render address and add the Vercel address to `CORS_ORIGINS`. Scheduled jobs (`/api/jobs/...` with the `CRON_SECRET` header) are triggered from GitHub Actions on a schedule. Confirm current free-tier limits before relying on them. Full steps: `docs/plan/KRISHIMITRAv2_PLAN/12-deployment.md`.

## Team
Danwanth Yogesh (lead), Christopher Paul Alapatt, Joseph R Vayalat, Jothan Suresh Peter. Guide: Dr. Preetha K. G., RSET.
