# KrishiMitra v2 Build Plan: 00 Overview, Architecture, Guardrails

This is file 00 of the KrishiMitra build plan. Read this file first, then follow the files in number order. Every file can be read on its own, but the steps must be done in the order given in section 7 of this file.

| File | Content |
|---|---|
| `INDEX.md` | List of all files and the full step list |
| `00-overview.md` | This file: guardrails, decisions, architecture, repo tree, conventions, step order |
| `01-cleanup.md` | Phase 0: repository cleanup and fixes for every known issue |
| `02-database.md` | Phase 1: full SQL, row-level security, seed data, migration order |
| `03-api-spec.md` | Reference: every endpoint with request, response and errors |
| `04-backend-core.md` | Phase 2: backend package, config, auth, test harness, profile, farms, notifications |
| `05-module2-weather-risk.md` | Phase 4: weather, forecast blending, risk, weather alerts (built before Module 1, see section 7) |
| `06-module1-plantation.md` | Phase 5: advisory rule engine, scheme recommender, scheme admin |
| `07-module3-monitoring.md` | Phase 6: disease detection, officer review, wildlife cameras, edge detector |
| `08-module4-services.md` | Phase 7: forum with semantic search, equipment rental, news, dashboard, jobs |
| `09-ml-work-packages.md` | ML: YOLOv8, LSTM, Random Forest, disease CNN, Sentence-BERT (Colab/Kaggle) |
| `10-frontend.md` | Phase 3 and all page steps: React app, API client, PWA, every screen |
| `11-alerts-security-testing.md` | Alerts design, security and config, tests, end-to-end demo script |
| `12-deployment.md` | Run locally without Docker, optional Docker Compose, free hosting |
| `13-expo-mobile.md` | Phase 2 of the product: React Native (Expo) app |
| `14-roadmap-human-tasks-questions.md` | Roadmap, effort, demo cut-line, HUMAN TASKS, open questions, assumptions |
| `reference/` | Byte-identical copies of every code file printed in these documents, at its final repo path |

**How to use `reference/`:** each step that says "create file X with this content" prints the content in the document, and the same file exists at `reference/<same path>`. The builder may copy the file from `reference/` instead of retyping it. If the two ever differ, the document is right.

---

## 1. Builder guardrails (read before every session)

These rules are for the coding model that implements the plan. They are not suggestions.

1. **One step at a time.** Do the steps in the order of section 7. Finish a step, run its **Verify** check, then start the next step. Never start a step whose earlier steps are not verified.
2. **Touch only the files the step names.** Do not rename, reformat, "improve" or delete any other file. Do not upgrade packages unless a step says so.
3. **Use names exactly as written.** Routes, table names, column names, JSON field names, environment variable names, file names, component names and function names are part of the contract. Do not change spelling, case, plurals or word order. Example: the table is `government_schemes`, not `schemes`; the header is `X-Camera-Key`, not `X-Camera-Token`.
4. **Never invent.** If an endpoint, field, table, column or environment variable is not in `02-database.md` or `03-api-spec.md`, it does not exist. Do not add it. If something seems missing, stop and report (rule 8).
5. **Copy code blocks exactly.** When a step gives a full file, the file content is exactly that block (or the file in `reference/`). Do not shorten it, do not add comments, do not change logic.
6. **Run the Verify check and read the output.** A step is done only when the check gives the expected result. Do not say a check passed unless it was run in this session and the output was seen.
7. **Never weaken a check to make it pass.** Do not delete or edit tests, do not add `try/except` to hide an error, do not change a threshold, do not mark a test as skipped.
8. **How to report a failure.** If a Verify check fails twice after honest attempts to fix it, stop and write a report with exactly these parts: (a) step ID, (b) the command that was run, (c) the full error text, (d) what was tried, (e) the files changed in this step. Then wait. Do not continue to the next step.
9. **HUMAN TASK means stop.** Steps marked **HUMAN TASK** cannot be done by the builder (accounts, keys, datasets, hardware). Print the instruction for the human, wait for the human to confirm, then continue.
10. **Secrets.** Never write a real key, password or token into any file that is tracked by git. Real values go only in `backend/.env`, `frontend/.env` and `edge/.env`, which are ignored by git. Never print a secret in a report.
11. **The browser never writes to the database directly.** All inserts, updates and deletes go through FastAPI. The frontend uses Supabase JS only for sign-in, sign-out, the session and the Realtime notification subscription.
12. **One commit per step**, with the message `<step ID>: <step title>`, for example `B-03: token verification and role guard`. Commit only after the Verify check passed. Never use `git add -A` at the repo root before step C-03 is done (it would re-add ignored files); use the file paths named in the step.
13. **No destructive git commands.** No `git push --force`, no `git reset --hard`, no history rewriting. Work on the branch `v2-rebuild` created in step C-01.
14. **Windows commands.** The developer machine is Windows. Commands are given for PowerShell. Use `python` inside the activated virtual environment, `curl.exe` (not the `curl` alias) and backslashes in paths only where shown.
15. **When a model file is missing, the code must still run.** Every ML feature has a fallback that is already in the given code. Do not add download code and do not commit placeholder model files.

---

## 2. What exists today (verified in the repository on 2026-11-11)

Repository: `KRISHIMITRAv2`, two commits. Facts below were checked against the files, not taken from the slides.

| Area | Verified state |
|---|---|
| `backend/main.py` | FastAPI app. Routes `GET /`, `GET /api/health`, `GET /api/test-supabase`. CORS allows only `http://localhost:5173`. Includes `schemes` and `disease` routers. |
| `backend/schemes.py` | `GET /api/schemes/`, `GET /api/schemes/by-crop/{crop}`, `GET /api/schemes/{scheme_id}` reading table `government_schemes` where `is_active = true`. `by-crop` uses a case-sensitive array match, so `/by-crop/rubber` finds nothing if the row stores `Rubber`. |
| `backend/disease.py` | `POST /api/disease/predict`. Loads Keras model `tomato_disease_mobilenetv2` (config + weights) at import time. `CLASS_NAMES` are `"Class 1"` to `"Class 10"`. No auth, no size limit, nothing stored. |
| `backend/sync_schemes.py` | Empty (0 bytes). |
| `backend/requirements.txt` | `fastapi, uvicorn, supabase, python-dotenv, httpx, beautifulsoup4, python-multipart`. TensorFlow, Keras, NumPy and Pillow are missing although `disease.py` imports them. |
| Model files | `config.json`, `metadata.json`, `model.weights.h5` (24 MB) exist twice: repo root and `backend/models/`. The two copies are byte-identical. Model input 224x224, 10 classes, scaling inside the model. `metadata.json` shows a Keras 3 development build. |
| Tracked junk | `backend/__pycache__/*.cpython-314.pyc` are tracked (so the team used Python 3.14). There is no `.gitignore` at the repo root. |
| `frontend/src/App.jsx` | Routes `/` (LandingPage) and `/app/{crops,schemes,disease,weather,wildlife}` behind a `RequireAuth` that checks the Supabase session. |
| `frontend/src/api.js` | Axios base URL hard-coded to `http://localhost:8000/api`. Calls `POST /api/advisory` and `GET /api/schemes/recommend`; neither exists in the backend. |
| `SchemesPage.jsx` | Uses `fetch("http://localhost:8000/api/schemes/")`. Its district list has 13 districts: **Kozhikode is missing**. |
| `DiseasePredictionPage.jsx` | Uses `http://127.0.0.1:8000`. Holds the real class names in a frontend map keyed 1 to 10. |
| `CropRecommendationPage.jsx`, `AdvisoryForm.jsx`, `AdvisoryResults.jsx` | Complete UI. Sends `soil_type`, `rainfall`, `altitude`. Expects `{ advisories: [{ crop, match_quality, suitability_notes, recommended_varieties }] }`. The form also collects `region` and `farmer_category` but does not send them. |
| `DashboardLayout.jsx` | Reads the user from `localStorage["krishimitra_user"]`. **Nothing in the code ever writes that key**, so the header always shows "Farmer". Logout removes the key and navigates to `/` but **does not call `supabase.auth.signOut()`**, so the session stays alive. |
| `LandingPage.jsx` | Supabase email + password sign-in and sign-up. Sign-up sends `name` and `region` as auth metadata; a comment says a database trigger creates the `profiles` row. The trigger and the table definitions are not in the repository. |
| `WeatherPage.jsx`, `WildlifePage.jsx` | "Coming Soon" placeholders. |
| `components/DiseaseResult.jsx` | Empty (0 bytes). |
| Unused assets | `src/assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg` are not referenced anywhere. |
| Frontend versions | React 19, Vite 8, React Router 7, Tailwind 4, Axios, `@supabase/supabase-js` 2, lucide-react, oxlint. |

**Team decisions that override the repository's state:** the team starts a **fresh Supabase project** (step D-01 creates it; nothing from the old project is needed), the old tomato model is **deleted**, and the system is **publicly hosted** (steps X-04 to X-06 are required, not optional).

---

## 3. Decisions (and the reason for each)

| # | Decision | Reason |
|---|---|---|
| 1 | Keep **Supabase** (Auth, Postgres, Storage, Realtime) and **FastAPI**. | Already working, free, and Realtime gives near-real-time alerts without extra infrastructure. |
| 2 | Keep the table names `profiles` and `government_schemes`. The deck's `users` = `profiles`, the deck's `schemes` = `government_schemes`. Primary keys are named `id` (not `farm_id`, `user_id`...). | The existing code and data use these names. Renaming would break working features for no gain. Mapping table is in `02-database.md`. |
| 3 | **All writes go through FastAPI** with the Supabase secret key. Row-level security allows the browser read-only access to its own rows. | One place for validation, role checks and alert side-effects. Small, auditable RLS. |
| 4 | FastAPI verifies the user's Supabase token with `supabase.auth.get_claims(jwt=...)` and reads the role from `profiles.role`. | Works for both new asymmetric (JWKS) and old HS256 projects, with no JWT secret to manage. Verified against `supabase` 2.34. |
| 5 | **One model runtime on the server: ONNX Runtime.** Disease CNN, rain LSTM, flood Random Forest, YOLOv8 and the sentence-embedding model all run as ONNX. | A free web host gives about 512 MB of RAM. TensorFlow or PyTorch alone does not fit. ONNX Runtime with these small models does. One runtime also means one way to load models. |
| 6 | Train the disease CNN and the LSTM in **PyTorch** on Colab/Kaggle and export to ONNX. YOLOv8 uses Ultralytics (also PyTorch). The Random Forest is exported with `skl2onnx`. | The deck fixes the architecture (MobileNetV2 transfer learning, LSTM, Random Forest), not the framework. PyTorch to ONNX export is the most reliable path and Colab has PyTorch preinstalled. |
| 7 | **The old tomato Keras model is deleted.** The disease classifier is a new plantation-crop MobileNetV2 model trained in ML-01 and served as ONNX. | Team decision. The tomato model does not match the project's crops. No TensorFlow is needed anywhere. |
| 8 | **Wildlife detection runs at the edge** (`edge/detector.py` on a laptop or Raspberry Pi next to the camera) and posts confirmed events to the API with a per-camera key. The server also offers a single-photo check. | A free host cannot read video streams all day. The deck itself lists "local inference near cameras" as a mitigation for poor connectivity. |
| 9 | Scheme recommender = **TF-IDF vectors + cosine similarity** plus fixed bonuses for crop and district match. | It is content-based filtering with cosine similarity as the deck says, needs no model download, and every score can be explained in the viva. |
| 10 | Forum search = **Sentence-BERT `all-MiniLM-L6-v2` through `fastembed` (ONNX)**. Vectors are stored in a `double precision[]` column and compared with NumPy. TF-IDF is the automatic fallback. | No PyTorch on the server. NumPy cosine over a few thousand posts takes milliseconds; pgvector would add setup risk for no visible gain at this size. |
| 11 | **LangChain is not used.** | No feature in the two decks needs an LLM, and there is no budget for one. See open question Q7. |
| 12 | Frontend state: **React Query** for server data, `AuthContext` and `FarmContext` for session and selected farm. One Axios client in `src/lib/apiClient.js`. | Uniform loading, error and retry behaviour with little code. |
| 13 | PWA with a **hand-written service worker** and manifest (no build plugin). | The repo uses Vite 8; a hand-written worker has no plugin compatibility risk and is about 50 lines. |
| 14 | Alerts: stored in table `notifications`, shown in-app through Supabase Realtime plus a 60 second poll; optional free push through **ntfy.sh**; Expo push in the mobile phase. | In-app first, as required. ntfy needs no account and no key. SMS costs money; see `11-alerts-security-testing.md`. |
| 15 | Python **3.12** for the backend (3.11 to 3.13 are fine). | All listed wheels exist for it. The old `.pyc` files show 3.14, for which some wheels may be missing on Windows. |
| 16 | Backend host: **Render free web service**; frontend host: **Vercel Hobby** (or Cloudflare Pages). **Public hosting is required** (team decision): the evaluation must use the public web addresses. The laptop plus Cloudflare quick tunnel is only an emergency backup. | See `12-deployment.md` for limits. Hugging Face Spaces is not relied on: in 2026 forum users report that free Docker Spaces now need a paid plan (unconfirmed, so it is only listed as an alternative to check). |

---

## 4. Target architecture

```
                         Supabase project (free tier)
                 +------------------------------------------+
                 |  Auth      Postgres (16 tables, RLS)     |
                 |  Storage: leaf-images, wildlife-snapshots|
                 |  Realtime: INSERT on notifications       |
                 +---^----------------^------------------^--+
   sign-in, session  |                | secret key       | Realtime (read own rows)
   (publishable key) |                | (all reads and   |
                     |                |  writes)         |
+--------------------+---+   HTTPS    +------------------+-----------------------+
| React web app (PWA)    |  Bearer    | FastAPI  (backend/app)                   |
| Vite, Tailwind, Router +----------->|  routers: profile farms weather advisory |
| React Query, Axios     |   JSON     |   schemes disease officer wildlife       |
| Vercel / localhost:5173|            |   notifications forum equipment news     |
+------------------------+            |   dashboard jobs                         |
                                      |  services: rule engine, recommender,     |
+------------------------+            |   weather client, risk engine, scheduler |
| Expo app (phase 2)     +----------->|  ONNX Runtime: disease CNN, rain LSTM,   |
| same API, same tokens  |            |   flood RF, YOLOv8n (photo check), MiniLM|
+------------------------+            |  APScheduler + POST /api/jobs/run/{job}  |
                                      +---^-------------+-------------+----------+
+------------------------+  X-Camera-Key  |             |             |
| Edge detector          +----------------+             v             v
| edge/detector.py       |  POST /api/wildlife/events   Open-Meteo    ntfy.sh / Expo push
| OpenCV + YOLOv8n ONNX  |  POST /api/wildlife/heartbeat (fallback:   (optional)
| laptop or Raspberry Pi |                               MET Norway,
+-----------^------------+                               then cache)
            | RTSP / USB / video file
      CCTV / IP camera

Google Colab / Kaggle notebooks (ml/*.py)  --->  .onnx + .json files  --->  backend/models/  (committed to git)
GitHub Actions cron (or cron-job.org)      --->  POST /api/jobs/run/{job} with X-Cron-Secret
```

### 4.1 Data flow in words

1. **Sign-in.** The browser signs in with Supabase Auth (publishable key). Supabase returns a session with an access token (JWT).
2. **API calls.** Every request to FastAPI carries `Authorization: Bearer <access token>`. `app/auth.py` verifies the token, loads `profiles.role` and builds a `CurrentUser`. Routers check ownership and role, then use the secret-key client to read or write Postgres and Storage.
3. **Farm context.** The user picks one farm in the header. Its `id` is sent as `farm_id` to weather, advisory, disease, wildlife and scheme recommendation calls. The farm's crop, district, coordinates and altitude drive every module.
4. **Weather.** `weather_client.get_weather(lat, lon)` returns the cached forecast if it is younger than 60 minutes; otherwise it calls Open-Meteo (3 tries), then MET Norway (2 tries), then falls back to the stale cache. The forecast is blended with the LSTM output (if the model file exists) and each day gets a confidence value.
5. **Risk and alerts.** `risk_engine` turns the past 30 days and next 7 days of rain into features. The Random Forest (or the rule fallback) gives a risk level. Threshold rules create rows in `weather_alerts`; each new or escalated alert creates a row in `notifications`.
6. **Advisory.** The rule engine evaluates `advisory_rules.json` for the farm's crop, the current month and the weather context. Fired rules are saved to `advisories` once per rule per day.
7. **Disease.** The farmer uploads a leaf photo. The CNN returns probabilities. If the top probability is at least 0.70 and leads the second by at least 0.15 the report is `diagnosed` and the treatment text comes from `disease_catalog`; otherwise it is `referred`, officers of the district are notified, and an officer later sets it to `reviewed`.
8. **Wildlife.** `edge/detector.py` reads frames at 2 per second, runs YOLOv8n, and reports an animal only when it is seen with confidence at least 0.50 in at least 3 of the last 5 analysed frames. The API de-duplicates (same camera and animal within 300 seconds), stores the snapshot in the private bucket, inserts `wildlife_events` and notifies the farm owner.
9. **Alert delivery.** Inserting into `notifications` is the delivery. The browser receives the row through Supabase Realtime within about a second (and polls every 60 seconds as a safety net). If the user has turned on push, `notify.py` also posts to ntfy.sh or Expo with 3 tries.
10. **Models.** Notebooks produce `.onnx` and `.json` files. A human downloads them and commits them under `backend/models/`. The backend loads each model on first use. `GET /api/health` shows which models are present.

### 4.2 Where each model runs

| Model | Trained on | Runs in production | File(s) | Fallback when the file is missing |
|---|---|---|---|---|
| Disease CNN (MobileNetV2) | Colab/Kaggle GPU | FastAPI, ONNX Runtime, CPU | `backend/models/disease/plantation_disease.onnx`, `labels.json` | none: HTTP 503 with a clear message until ML-01 files are added |
| Rain LSTM | Colab/Kaggle | FastAPI, ONNX Runtime | `backend/models/weather/rain_lstm.onnx`, `rain_lstm_meta.json` | Weather API only; confidence from forecast day |
| Flood Random Forest | Colab/Kaggle CPU | FastAPI, ONNX Runtime | `backend/models/weather/flood_rf.onnx`, `flood_rf_meta.json` | Rule-based risk score in `risk_engine.rule_risk` |
| YOLOv8n wildlife | Colab/Kaggle GPU | Edge device (ONNX Runtime); also FastAPI for single photos | `edge/models/wildlife_yolov8n.onnx`, `labels.json`; copy in `backend/models/wildlife/` | Stock COCO `yolov8n.onnx` (detects elephant only) |
| Sentence-BERT MiniLM | not trained (pretrained) | FastAPI through `fastembed` | downloaded to the fastembed cache on first use (about 90 MB) | TF-IDF cosine search |

---

## 5. Target repository structure

Legend: **N** = new, **C** = changed, **D** = deleted, **M** = moved, (blank) = unchanged.

```
KRISHIMITRAv2/
  .gitignore                                   N
  README.md                                    N   (how to run; written in step X-03)
  docker-compose.yml                           N   (optional)
  render.yaml                                  N
  config.json                                  D   (duplicate of backend/models/config.json)
  metadata.json                                D   (duplicate)
  model.weights.h5                             D   (duplicate, 24 MB)
  .github/workflows/ci.yml                     N
  .github/workflows/cron.yml                   N
  backend/
    .env.example                               N
    .gitignore                                 C
    Dockerfile                                 N   (optional)
    requirements.txt                           C
    requirements-dev.txt                       N
    main.py                                    D   (replaced by app/main.py)
    schemes.py                                 D   (replaced by app/routers/schemes.py)
    disease.py                                 D   (replaced by app/routers/disease.py + app/services/disease_model.py)
    sync_schemes.py                            D   (replaced by run_scheme_sync in app/services/alert_jobs.py)
    __pycache__/                               D   (untracked and ignored)
    app/
      __init__.py                              N
      main.py  config.py  db.py  auth.py  common.py  notify.py            N
      data/
        districts.json  crop_requirements.json  advisory_rules.json  news_feeds.json   N
      routers/
        __init__.py                            N
        profile.py  farms.py  notifications.py                            N
        weather.py  advisory.py  schemes.py                               N
        disease.py  officer.py  wildlife.py                               N
        forum.py  equipment.py  news.py  dashboard.py  jobs.py            N
      services/
        __init__.py                            N
        geo.py  risk_engine.py  weather_client.py  forecast_model.py      N
        farm_context.py  alert_jobs.py                                    N
        advisory_engine.py  scheme_recommender.py                         N
        disease_model.py  yolo_onnx.py                                    N
        embeddings.py  booking_scheduler.py  news_fetcher.py              N
    models/
      disease/   plantation_disease.onnx  labels.json     N  (from notebook 01, HUMAN TASK)
      weather/   rain_lstm.onnx  rain_lstm_meta.json  flood_rf.onnx  flood_rf_meta.json   N  (notebooks 03, 04)
      wildlife/  wildlife_yolov8n.onnx  labels.json       N  (notebook 02)
    scripts/
      get_token.py  reembed_forum.py           N
    tests/
      __init__.py  conftest.py  fake_supabase.py                          N
      test_farms_api.py  test_risk_engine.py  test_weather_api.py         N
      test_advisory_engine.py  test_advisory_api.py                       N
      test_scheme_recommender.py  test_schemes_api.py                     N
      test_disease_api.py  test_wildlife_api.py  test_forum_api.py        N
      test_booking_scheduler.py  test_equipment_api.py                    N
      test_dashboard_api.py  test_jobs_api.py                             N
  edge/
    detector.py  yolo_onnx.py  requirements.txt  .env.example             N
    models/                                    N   (ignored by git; holds the .onnx used at the edge)
  ml/
    01_disease_cnn.py  02_wildlife_yolov8.py  03_rain_lstm.py  04_flood_rf.py   N  (notebook cells)
    DATASETS.md                                N   (dataset names, links, licences; written by humans)
    results/                                   N   (metrics.json of each package, search evaluation)
  supabase/
    migrations/001_extensions_and_helpers.sql ... 014_storage.sql         N  (14 files)
    seed/seed_disease_catalog.sql  seed/seed_demo_schemes.sql             N
  docs/TEST_CHECKLIST.md                       N   (filled in step X-01)
  frontend/
    .env.example                               N
    Dockerfile                                 N   (optional)
    vercel.json                                N
    index.html                                 C   (manifest, theme colour)
    package.json  package-lock.json            C   (adds @tanstack/react-query)
    public/
      manifest.webmanifest  sw.js              N
      icons/icon-192.png  icons/icon-512.png   N   (HUMAN TASK: provide the two images)
      icons.svg                                D   (unused)
    src/
      main.jsx                                 C
      App.jsx                                  C
      api.js                                   D   (replaced by src/api/index.js)
      index.css
      api/index.js                             N
      lib/supabaseClient.js
      lib/constants.js  lib/apiClient.js       N
      context/AuthContext.jsx  context/FarmContext.jsx                    N
      hooks/useNotifications.js                N
      layouts/DashboardLayout.jsx              C
      layouts/navItems.js                      N
      assets/hero.png  react.svg  vite.svg     D   (unused)
      components/
        AdvisoryForm.jsx                       C   (uses shared constants)
        AdvisoryResults.jsx
        SchemeCards.jsx                        C   (shows score and reasons when present)
        DiseaseResult.jsx                      C   (was empty; now the result card)
        common/StateViews.jsx  Guards.jsx  FarmSwitcher.jsx  NotificationBell.jsx   N
        FarmForm.jsx  AdvisoryList.jsx  CameraForm.jsx  PostForm.jsx  EquipmentForm.jsx  BookingForm.jsx  SchemeForm.jsx   N
      pages/
        LandingPage.jsx                        C   (small: redirect when signed in)
        CropRecommendationPage.jsx             C   (import path)
        SchemesPage.jsx                        C
        DiseasePredictionPage.jsx              C
        WeatherPage.jsx                        C   (rewritten)
        WildlifePage.jsx                       C   (rewritten)
        HomePage.jsx  FarmsPage.jsx  AdvisoryPage.jsx  DiseaseHistoryPage.jsx  CamerasPage.jsx   N
        ForumPage.jsx  ForumPostPage.jsx  EquipmentPage.jsx  MyEquipmentPage.jsx  NewsPage.jsx   N
        NotificationsPage.jsx  ProfilePage.jsx                            N
        officer/ReviewQueuePage.jsx  officer/ManageSchemesPage.jsx        N
        admin/UsersPage.jsx                    N
  mobile/                                      N   (Expo app, phase 2, see 13-expo-mobile.md)
```

---

## 6. Conventions used everywhere

**Canonical values.** These exact strings are used in the database, the API and the frontend.

| Thing | Allowed values |
|---|---|
| Role (`profiles.role`) | `farmer`, `officer`, `cooperative`, `admin` |
| Crop (`farms.crop_type`) | `rubber`, `pepper`, `cardamom`, `coffee`, `tea`, `nutmeg`, `coconut` |
| Soil | `laterite`, `loamy`, `clay`, `sandy` |
| Farmer category | `marginal` (below 1 ha), `small` (1 to 2 ha), `other` |
| District | `Thiruvananthapuram`, `Kollam`, `Pathanamthitta`, `Alappuzha`, `Kottayam`, `Idukki`, `Ernakulam`, `Thrissur`, `Palakkad`, `Malappuram`, `Kozhikode`, `Wayanad`, `Kannur`, `Kasaragod` |
| Risk level | `low`, `moderate`, `high`, `severe` |
| Severity (advisories, notifications) | `info`, `warning`, `critical` |
| Weather alert type | `heavy_rain`, `flood`, `heat`, `wind`, `dry_spell` |
| Animal | `elephant`, `wild_boar`, `monkey`, `deer` |
| Disease report status | `diagnosed`, `referred`, `reviewed` |
| Camera status | `active`, `inactive`, `offline` |
| Booking status | `pending`, `approved`, `rejected`, `cancelled`, `completed` |
| Equipment status | `available`, `maintenance`, `retired` |
| Notification kind | `weather`, `wildlife`, `disease`, `booking`, `forum`, `system` |
| Disease class key | `<crop>__<disease>` with two underscores, for example `pepper__foot_rot`, `coffee__healthy` |

Scheme rows (`government_schemes.crops`, `.districts`) keep their existing display spelling (`Rubber`, `Black Pepper`, `All districts of Kerala`). Code compares them case-insensitively and maps `pepper` to `Black Pepper`.

**API conventions.**

- Base path `/api`. JSON in, JSON out, except file uploads (`multipart/form-data`).
- Every success body contains `"success": true`. Lists also contain `"count"`.
- Every error body is `{"detail": "<message a user can read>"}` (FastAPI default). Validation errors (HTTP 422) have a list in `detail`; the frontend client turns it into one message.
- Status codes: 200 OK, 201 created, 400 bad input, 401 no or bad token, 403 wrong role or not the owner, 404 not found, 409 conflict with current state, 413 file too large, 422 validation, 503 a dependency (weather provider, model file) is unavailable.
- Auth: `Authorization: Bearer <Supabase access token>` on every endpoint except `GET /`, `GET /api/health`, `GET /api/schemes/`, `GET /api/schemes/by-crop/{crop}`, `GET /api/schemes/{scheme_id}` and `GET /api/news`. Camera ingestion uses `X-Camera-Key`. Jobs use `X-Cron-Secret`.
- IDs are UUID strings, except `government_schemes.id` which is an integer.
- Timestamps are ISO 8601 in UTC. Dates are `YYYY-MM-DD`. Weather days are India time (`Asia/Kolkata`).
- Images are never returned as storage paths. The API returns `image_url`, a signed URL valid for 1 hour.

**Step format.** Every step in files 01 to 13 has: an ID, **Goal**, **Files**, **Do**, **Verify**. IDs: `C-` cleanup, `D-` database, `B-` backend core, `F-` frontend foundation, `W-` weather (Module 2), `A-` advisory and schemes (Module 1), `M-` monitoring (Module 3), `S-` services (Module 4), `P-` frontend pages, `ML-` machine learning, `X-` deployment and wrap-up, `E-` Expo.

**Commands.** Backend commands run in `backend\` with the virtual environment active. Frontend commands run in `frontend\`.

```powershell
# backend, first time
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt

# backend, every time
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000      # run the API
python -m pytest -q                             # run the tests (no network, no Supabase needed)

# frontend
cd frontend
npm install
npm run dev                                     # http://localhost:5173
npm run lint
npm run build
```

If PowerShell refuses to run `Activate.ps1`, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

---

## 7. Strict step order

Do the steps in exactly this order. The file that holds each group is shown. Module 2 (weather) is built **before** Module 1 (advisory) because the advisory engine reads the weather context; the product module numbers are unchanged.

| Order | Steps | File | Result when done |
|---|---|---|---|
| 1 | C-01 to C-07 | `01-cleanup.md` | Clean repo, no duplicates, no tracked junk, requirements fixed |
| 2 | D-01 to D-06 | `02-database.md` | All tables, RLS, buckets and seed data in Supabase |
| 3 | B-01 to B-10 | `04-backend-core.md` | New backend package runs; auth, profile, farms, notifications work; tests run |
| 4 | F-01 to F-08 | `10-frontend.md` | API client, contexts, role-based layout, routes with stub pages, PWA shell |
| 5 | P-01 to P-03, P-20 | `10-frontend.md` | Farms, profile, notifications and admin users pages |
| 6 | W-01 to W-07 | `05-module2-weather-risk.md` | Forecast, risk, weather alerts; weather page (P-04) |
| 7 | A-01 to A-07 | `06-module1-plantation.md` | Crop recommendation fixed, farm advisory, scheme recommender; pages P-05 to P-08 |
| 8 | M-01 to M-08 | `07-module3-monitoring.md` | Disease prediction with referral, officer queue, cameras, events, edge detector; pages P-09 to P-13 |
| 9 | S-01 to S-08 | `08-module4-services.md` | Forum, equipment, news, dashboard, jobs; pages P-14 to P-19 |
| 10 | ML-01 to ML-05 | `09-ml-work-packages.md` | Trained model files in `backend/models/` (can run in parallel with orders 3 to 9; needs humans) |
| 11 | X-01 to X-06 | `11-alerts-security-testing.md`, `12-deployment.md` | Full test pass, demo script rehearsed, deployed |
| 12 | E-01 to E-09 | `13-expo-mobile.md` | Expo app (only after order 11 is complete) |

The full list of step IDs with titles is in `INDEX.md`.
