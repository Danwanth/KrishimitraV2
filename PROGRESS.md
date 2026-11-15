# KrishiMitra v2 Build Progress
_Last updated: 2026-11-14 · Branch: v2-rebuild · Current step: M-07 · pytest: 18 passed (fake DB)_

## At a glance
| Phase | Steps | Done / total | Status |
|---|---|---|---|
| Cleanup C | C-01..C-07 | 7 / 7 | DONE |
| Database D | D-01..D-06 | 6 / 6 | DONE |
| Backend core B | B-01..B-10 | 10 / 10 | DONE |
| Frontend foundation | F-01..F-08, P-01..P-03, P-20 | 6 / 12 | all pages written; F-07/F-08/P-01..P-03/P-20 await browser checks (Supabase is now live, so Claude can run them) |
| Weather W | W-01..W-07 | 6 / 7 | W-07 page TODO |
| Plantation A | A-01..A-07 | 4 / 7 | backend done; pages TODO |
| Monitoring M | M-01..M-08 | 5 / 8 | M-04, M-07, M-08 TODO |
| Services S | S-01..S-08 | 7 / 8 | backend done; S-08 pages TODO |
| ML | ML-01..ML-05 | 4 / 5 | ML-03, ML-04 done; ML-01 done (4 crops); ML-02 blocked |
| Hardening | X-01, X-02 | 0 / 2 | TODO |
| Deployment | X-03..X-06 | 0 / 4 | TODO |
| Expo E | E-01..E-09 | 0 / 9 | SKIPPED (later phase) |

## Next up
- Claude: browser checks of every page of F-07/F-08/P-01 against live backend; ML-03 LSTM; browser checks need the UI sign-in (Supabase hosted auth)
- Waiting on humans: Roboflow key for ML-02 (H-07b); real logo (H-13); before deploy: regenerate Supabase secret key (it was pasted in chat), Render/Vercel accounts (H-17)

## Step log
| # | Step | Title | Status | Verified by (command -> result) | Commit | Notes |
|---|---|---|---|---|---|---|
| 1 | C-01 | Create the working branch | DONE | git branch --show-current -> v2-rebuild | | branch v2-rebuild created from main c2d81d3; repo initialised from KRISHIMITRAv2.bundle |
| 2 | C-02 | Remove duplicate model files and tracked bytecode | DONE | git ls-files checks: no pycache, no root model files, 3 files in backend/models -> OK | (this commit) | |
| 3 | C-03 | Add ignore files | DONE | git status --short backend/.env -> empty; git check-ignore -v -> backend/.gitignore rule | (this commit) | |
| 4 | C-04 | Delete the old tomato model | DONE | git ls-files backend/models -> empty | (this commit) | disease.py now broken until B-05/M-01 (expected) |
| 5 | C-05 | Backend requirement files and `.env.example` | DONE | venv (Python 3.11.9) + pip install -r requirements-dev.txt; import check -> imports ok | (this commit) | Python 3.11 used, 3.12 not actually installed |
| 6 | C-06 | Frontend environment file and unused assets | DONE | npm install; npm run build -> built in 276ms | (this commit) | frontend/.env created from example (empty values, H-02) |
| 7 | C-07 | Continuous integration | DONE | git status shows .github/workflows/ci.yml new | (this commit) | backend CI job fails until B-06 (expected); package-lock.json change from npm install reverted to keep npm ci stable on Linux |
| 8 | D-01 | HUMAN: create a fresh Supabase project | DONE | project fklsmlpvovcvuhifyiyj created by user; reachable via MCP | (this commit) |  |
| 9 | D-02 | Extensions, profiles, farms, schemes | DONE | Supabase SQL via MCP execute_sql : profiles columns match plan list | (this commit) | migrations 001-014 were already applied (14 tracked) before the connector was added |
| 10 | D-03 | Module tables | DONE | Supabase SQL via MCP execute_sql : 16 plan tables; realtime publication on notifications = 1 | (this commit) |  |
| 11 | D-04 | Row-level security and storage buckets | DONE | Supabase SQL via MCP execute_sql : 15 policies, 0 tables without RLS, 2 private buckets | (this commit) |  |
| 12 | D-05 | Seed data | DONE | Supabase SQL via MCP execute_sql : disease_catalog 30 rows, government_schemes 5 [DEMO] rows | (this commit) | [DEMO] schemes need real ones (H-05b); catalogue text is draft (H-05) |
| 13 | D-06 | HUMAN: first admin, officer and farmer accounts | DONE | Supabase SQL via MCP execute_sql : roles admin 1, officer 1, farmer 2 | (this commit) | accounts made with backend/scripts/seed_demo.py (admin API): demo.{farmer,farmer2,officer,admin}@example.com; passwords only in backend/.env |
| 14 | B-01 | Package skeleton | DONE | python -c import app... -> package ok | (this commit) |  |
| 15 | B-02 | Settings | DONE | get_settings() with placeholder env vars -> ['http://localhost:5173','http://127.0.0.1:5173'] 5242880 True | (this commit) | verified with in-process placeholder SUPABASE_* (real .env values pending H-02); file = reference copy |
| 16 | B-03 | Database client, token verification, role guard | DONE | python -c import auth -> auth ok | (this commit) | real token tested in B-10 |
| 17 | B-04 | Shared helpers and notifications | DONE | python -c import common, notify -> 7 crops, 3 | (this commit) |  |
| 18 | B-05 | Application entry point; delete old backend files | DONE | uvicorn on :8765 with placeholder env; /api/health -> healthy, routers [], disease null; test-supabase 404; 14 'Router not built yet' lines | (this commit) | old backend files deleted |
| 19 | B-06 | Test harness | DONE | pytest -q with no test files -> '1 warning', no import error | (this commit) | pytest output tail only showed the warning line |
| 20 | B-07 | District data and geo helper | DONE | geo check -> 14 (9.85, 76.97) 1.0 | (this commit) |  |
| 21 | B-08 | Profile router | DONE | LOADED_ROUTERS -> ['profile'] | (this commit) |  |
| 22 | B-09 | Farms router | DONE | python -m pytest -q -> 2 passed | (this commit) |  |
| 23 | B-10 | Notifications router and real-token check | DONE | live: /api/me role farmer; POST /api/farms lat 9.85 alt 633; /api/farms count 1; notifications 0/0; no token -> 401; /api/health lists 14 routers | (this commit) |  |
| 24 | F-01 | Package, environment, constants | DONE | npm run build -> built in | (this commit) | frontend/.env values pending H-02 |
| 25 | F-02 | API client and endpoint functions | DONE | npm run build -> built in; no 'localhost' in src/api/index.js | (this commit) | src/api.js removal landed in the F-01 fix commit |
| 26 | F-03 | Auth and farm contexts | DONE | npm run lint -> exit 0, 0 errors, 1 expected warning (set-state-in-effect) | (this commit) |  |
| 27 | F-04 | State views and guards | DONE | npm run lint -> exit 0, 0 errors | (this commit) |  |
| 28 | F-05 | Notifications hook, bell, farm switcher | DONE | npm run lint -> exit 0, 0 errors | (this commit) |  |
| 29 | F-06 | Role-based layout | DONE | Select-String krishimitra_user in DashboardLayout.jsx -> no matches; lint exit 0 | (this commit) |  |
| 30 | F-07 | Stub pages, routes, providers | IN PROGRESS (build/lint ok, browser check pending) | npm run build -> built in; npm run lint -> exit 0 (1 expected warning). Browser checks (sign-in, role nav, redirects) NOT yet run: need Supabase | (this commit) | |
| 31 | F-08 | Installable PWA | IN PROGRESS (build/lint ok, browser check pending) | npm run build + preview: manifest.webmanifest, sw.js, both icons -> HTTP 200; manifest parsed in browser (name, 3 icons); landing page renders | (this commit) | service-worker activation and offline mode NOT verified (embedded browser refuses SW registration): check once in real Chrome. Icons are generated PLACEHOLDERS (H-13 still open for the real logo) |
| 32 | P-01 | Farms page | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | browser check (add/edit/select farm) pending Supabase |
| 33 | P-02 | Profile page | IN PROGRESS (build/lint ok, browser check pending) | npm run build ok; npm run lint exit 0 | (this commit) | includes ntfy topic setup |
| 34 | P-03 | Notifications page | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | |
| 35 | P-20 | Users and Roles page (admin) | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | |
| 36 | W-01 | Risk engine | DONE | pytest tests/test_risk_engine.py -> 1 passed | (this commit) |  |
| 37 | W-02 | Weather client | DONE | live: _open_meteo -> open-meteo 7 daily/30 past with numeric fields; _met_no -> met-norway 7 daily | (this commit) | DB-cache path (get_weather) not run: needs migration 006 (D-03) |
| 38 | W-03 | Forecast model loader | DONE | forecast_model check -> False False high | (this commit) |  |
| 39 | W-04 | Farm context | DONE | rule_context check -> {'altitude_m': 900, 'area_ha': 1} | (this commit) |  |
| 40 | W-05 | Alert jobs | DONE | JOBS -> ['camera_offline','news_refresh','scheme_sync','weather_alerts'] | (this commit) |  |
| 41 | W-06 | Weather router | DONE | python -m pytest -q -> 4 passed | (this commit) | live weather endpoint check needs B-10 token |
| 42 | W-07 / P-04 | Weather page | IN PROGRESS | build ok, lint exit 0 | (this commit) | Weather page (reference) in; browser check pending Supabase |
| 43 | A-01 | Crop data, rule base, rule engine | DONE | pytest tests/test_advisory_engine.py -> 3 passed | (this commit) | agronomy text is DRAFT (H-05) |
| 44 | A-02 | Advisory router | DONE | pytest  -> 9 passed | (this commit) | live check pending B-10 token |
| 45 | A-03 / P-05, P-06 | Crop Recommendation and Farm Advisory pages | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | Farm Advisory page written against GET /farms/{id}/advisory and /advisories |
| 46 | A-04 | Scheme recommender service | DONE | pytest tests/test_scheme_recommender.py -> 1 passed | (this commit) |  |
| 47 | A-05 | Schemes router | DONE | pytest  -> 11 passed | (this commit) | live check pending DB |
| 48 | A-06 / P-07 | Schemes page with recommendations | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0; no hardcoded localhost left in src | (this commit) | rewritten to use recommendSchemes API |
| 49 | A-07 / P-08 | Manage Schemes page | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | |
| 50 | M-01 | Disease model loader | DONE | model_info() -> available False, 'No disease model files found' (expected before ML-01) | (this commit) |  |
| 51 | M-02 | Disease router | DONE | 'disease' in LOADED_ROUTERS -> True | (this commit) |  |
| 52 | M-03 | Officer router and disease flow test | DONE | python -m pytest -q -> 12 passed | (this commit) | live check needs ML-01 model + token |
| 53 | M-04 / P-09, P-10, P-11 | Disease Detection, History, Review Queue pages | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | all three pages written |
| 54 | M-05 | YOLOv8 ONNX inference helper | DONE | synthetic tensor -> (1, 3, 640, 640) [elephant 0.9 box 540,280,740,440] | (this commit) |  |
| 55 | M-06 | Wildlife router | DONE | python -m pytest -q -> 13 passed | (this commit) | live check needs DB |
| 56 | M-07 | Edge detector | IN PROGRESS | files + edge/.venv done; stock COCO yolov8n.onnx exported (edge/models, backend/models/wildlife; not committed). Backend photo check via yolo_onnx.detect: real elephant photo -> elephant 0.92, blank image -> []. NOT yet run: detector.py loop, event POST, outbox retry (need Supabase DB + camera key) | (see commit) | |
| 57 | M-08 / P-12, P-13 | Cameras and Wildlife Alerts pages | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | Cameras page shows the key once after add or rotate |
| 58 | S-01 | Embeddings service | DONE | live fastembed check -> 384 [0.48 -0.05] (related pair > unrelated) | (this commit) | model downloaded OK; not yet measured on Render memory |
| 59 | S-02 | Forum router | DONE | python -m pytest -q -> 14 passed | (this commit) |  |
| 60 | S-03 | Booking scheduler | DONE | pytest tests/test_booking_scheduler.py -> 1 passed | (this commit) |  |
| 61 | S-04 | Equipment and bookings router | DONE | python -m pytest -q -> 16 passed | (this commit) |  |
| 62 | S-05 | News | DONE | categorise/is_relevant -> weather market False True | (this commit) | refresh_news and /api/news live check need DB + H-08 feed review |
| 63 | S-06 | Dashboard router | DONE | python -m pytest -q -> 17 passed | (this commit) |  |
| 64 | S-07 | Jobs router, re-embedding script | DONE | python -m pytest -q -> 18 passed | (this commit) |  |
| 65 | S-08 / P-14 to P-19 | Forum, post, Equipment, My Equipment, News, Home pages | IN PROGRESS (build/lint ok, browser check pending) | build ok, lint exit 0 | (this commit) | all pages written; browser checks pending |
| any time | ML-01 | Plantation disease CNN | DONE (partial crop coverage) | v2 retrain: test acc 0.991, macro F1 0.993, referred 4.9%, acc-when-confident 1.000; independent tea field photos (220): acc 0.941, referred 28%, acc-when-confident 1.000. Live: POST /api/disease/predict -> 200, model_kind plantation_onnx, /api/health disease plantation_onnx | (this commit) | 14 classes: coffee 5, tea 5, rubber 2, coconut 2. No pepper, cardamom, nutmeg: those farms are always referred to an officer (by design). Field accuracy measured on tea only |
| any time | ML-02 | YOLOv8 wildlife detector | TODO |  | |  |
| after W-01 | ML-03 | Rain LSTM | DONE | trained locally (CPU, 26 y Open-Meteo archive, 14 districts); metrics ml/results/ML-03_metrics.json; GET /api/weather/forecast -> forecast_method api+lstm with lstm_rain_mm per day; /api/health rain_lstm true | (this commit) | RMSE 12.18 vs persistence 15.10 / climatology 13.84 mm; MAE 6.32 vs 8.21 / 8.56 on 2023-2025: target MET |
| after ML-03 | ML-04 | Flood Random Forest | DONE | trained locally; metrics ml/results/ML-04_metrics.json; GET /api/weather/risk -> method random_forest with probabilities; /api/health flood_rf true | (this commit) | label_source=rules (no confirmed flood_events.csv yet, H-09): accuracy 0.973 MET (>=0.85), macro F1 0.644 MISSED (>=0.75): class severe has 5 train / 1 test samples. Model imitates the rule engine; not validated against real floods |
| after S-02 | ML-05 | Sentence-BERT search evaluation | DONE (eval set awaits human review, H-07c) | python ../ml/scripts/eval_forum_search.py -> Sentence-BERT 10/10, TF-IDF 8/10 (target >= 8/10); ml/results/forum_search_eval.md | (this commit) | 20 posts and 10 queries drafted by Claude and ranked in memory with embeddings.rank (not seeded into the database); small set, so treat as indicative |
| 66 | X-01 | Full verification pass | TODO |  | |  |
| 67 | X-02 | End-to-end demo rehearsal | TODO |  | |  |
| 68 | X-03 | README | IN PROGRESS | README.md written with all 11 sections; clean-clone run on a second machine NOT done | (this commit) | render.yaml and frontend/vercel.json added to the repo (copied from reference) |
| 69 | X-04 | Deploy backend (Render) | TODO |  | |  |
| 70 | X-05 | Deploy frontend (Vercel) | TODO |  | |  |
| 71 | X-06 | Scheduled jobs | TODO |  | |  |
| 72+ | E-01 to E-09 | Expo mobile app | SKIPPED |  | | later phase (Expo) |

## Human tasks
| ID | Task | Needed before | Status | Notes |
|---|---|---|---|---|
| H-01 | Install tools (Python 3.12, Node 22, Git, VC++ redist) | C-05 | TODO | Python 3.10.11 found on this laptop, 3.12 needed for backend venv |
| H-02 | Keys into .env files | B-02, F-01, B-10 | DONE |  |
| H-03 | Create fresh Supabase project (D-01) | D-02 | DONE |  |
| H-04 | Run SQL migrations 001-014 and seeds (or give SUPABASE_DB_URL) | B-10 | DONE |  |
| H-05 | Verify agronomy text (KAU PoP) | final evaluation | TODO | Draft text is NOT verified |
| H-05b | Replace [DEMO] schemes with real ones | final evaluation | TODO |  |
| H-06 | Create role accounts (D-06) | B-10, F-07 | DONE | may be automated by seed_demo.py |
| H-07a | Disease dataset (Kaggle kaggle.json if needed) | ML-01 | TODO |  |
| H-07b | Wildlife dataset (Roboflow API key in ml/.env) | ML-02 | TODO |  |
| H-07c | Forum eval set (drafted by Claude, human confirm) | ML-05 | TODO |  |
| H-08 | News feeds: confirm URLs and terms | S-05 | TODO |  |
| H-09 | Flood events CSV confirmation | ML-04 (optional) | TODO |  |
| H-10 | Camera / edge device choice | M-07 | TODO |  |
| H-13 | App icons 192/512 px | F-08 | TODO |  |
| H-14 | Secret hygiene | deployment | TODO |  |
| H-15 | Demo preparation | X-02 | TODO |  |
| H-16 | Confirm free-tier limits | X-04 | TODO |  |
| H-17 | Hosting accounts: Render, Vercel, GitHub secrets | X-04 | TODO |  |
| H-18 | Expo push | E-09 | SKIPPED | later phase |

## ML models
| Package | Data (source, licence, images per class) | Trained where | Metrics vs target | Files in repo | Served (health flag / API check) | Status |
|---|---|---|---|---|---|---|
| ML-01 Disease CNN | see ml/DATASETS.md | local RTX 4060 | v2: test acc 0.991, macro F1 0.993, referred 4.9%, acc-when-confident 1.000 (targets 0.90 / 0.88 / 0.95 / <=0.20 all MET); tea field photos acc 0.941 (v1 was 0.17) | backend/models/disease/plantation_disease.onnx + labels.json | /api/health disease plantation_onnx; live predict check ok | DONE (14 classes, 4 crops) |
| ML-02 YOLOv8n | not found without Roboflow key | - | - | stock COCO yolov8n (elephant only) in edge/models and backend/models/wildlife (not committed) | /api/health wildlife_yolo true; photo check: real elephant 0.92, blank image none | BLOCKED (needs ROBOFLOW_API_KEY, H-07b) |
| ML-03 Rain LSTM | Open-Meteo archive 2000-2025, 14 districts, 132,958 rows (CC BY 4.0 data) | local CPU | RMSE 12.18 / MAE 6.32 mm vs persistence 15.10 / 8.21 and climatology 13.84 / 8.56 (2023-2025): MET | backend/models/weather/rain_lstm.onnx + _meta.json | forecast_method api+lstm, lstm_rain_mm per day | DONE |
| ML-04 Flood RF | same weather data; labels from the rule engine (label_source rules) | local CPU | accuracy 0.973 (target 0.85) MET; macro F1 0.644 (target 0.75) MISSED, severe class has 5 train samples | backend/models/weather/flood_rf.onnx + _meta.json | risk method random_forest + probabilities; label_source is in flood_rf_meta.json and ML-04_metrics.json, not in the API (field not in contract) | DONE (target partly missed) |
| ML-05 Sentence-BERT | pretrained all-MiniLM-L6-v2 via fastembed | - | top-3 hit rate 10/10 vs TF-IDF 8/10 (target 8/10): MET on a small Claude-drafted set | ml/scripts/eval_forum_search.py, ml/results/forum_search_eval.md | embeddings check ok (384 dims) | DONE |
Hardware: NVIDIA GeForce RTX 4060 Laptop GPU detected (CUDA training possible locally).

## Demo readiness (X-02 script, rows 1-14)
| Row | What it shows | Works locally | Works on public URL | Notes |
|---|---|---|---|---|
(rows to be filled from 11-alerts-security-testing.md section 3.4 at step X-02)

## Deployment
Frontend URL: - · Backend URL: - · API docs: - · Last deploy: - · Env var names set: -

## Repo differences found vs plan §2
- Working folder had no .git; repo was rebuilt from KRISHIMITRAv2.bundle (main = c2d81d3, 2 commits, matches the plan). Text files match the bundle; a few image/svg files in the loose copy had been corrupted by CRLF conversion and were restored from git. No teammate edits were overwritten.
- Local copy had backend/__pycache__ deleted already (C-02 removes it from git anyway).
- Untracked extra file: KRISHIMITRAv2_FUNCTIONS.md (team roadmap doc, left untracked and untouched).
- Local machine: Python 3.10.11 on PATH (plan wants 3.12 for backend); Node 22.14; git 2.52; no gh/vercel/psql CLIs found.

## Deviations from the plan
| Date | Step | Change | Reason |
|---|---|---|---|
| 2026-11-15 | i18n phase 1 | Interface language switch English / Malayalam (not in the plan): react-i18next, src/i18n/en.json + ml.json (504 keys each), LanguageToggle in header, login page and Profile; choice saved in localStorage (km_lang) and <html lang>; option labels (crops, districts, animals, statuses) translated in the UI only, stored/API values unchanged; dates via ml-IN locale; Noto Sans Malayalam as font fallback; npm run check:i18n fails on missing keys. API text (schemes, advisories, news) stays English (phase 2). Phone header: brand and log out moved off the bar on small screens (header was 532 px on a 375 px screen). Malayalam wording needs review by a fluent reader | user request |
| 2026-11-15 | A-04/A-05 ext | Real scheme data replaces the [DEMO] rows: 27 Central, Kerala and commodity board schemes researched and checked against official pages (myScheme, keralaagriculture.gov.in rate tables, Coffee/Coconut/Spices Board pages, PIB, Lok Sabha); per-scheme status and sources in docs/research/govt_schemes/schemes.json; Debt Relief Commission loaded inactive (unverified). New columns level, purpose, how_to_apply text[], keywords text[] (migration 015, applied); seed_govt_schemes.sql generated by supabase/seed/build_govt_schemes_seed.py. Recommender method changed: query words are spell-corrected against the scheme vocabulary (difflib, same first letter so Malayalam words like vazha/mazha stay apart) and expanded with need synonyms incl. transliterated Malayalam (aana, vaypa, kaattupanni, thengu...); scheme text adds purpose, level and keywords (x2); with a query the typed need is scored on its own, normalised to the best match, weights text 0.75 / crop 0.15 / district 0.10 (no query: unchanged profile ranking 0.55/0.30/0.15); /recommend also returns `understood` (corrections, added terms). Scheme cards expand to show why, benefits, eligibility, how-to-apply steps, documents, then the official link | user request: real schemes and search that works for vague farmer queries |
| 2026-11-13 | setup | Repo root is Desktop\krishimitra\KRISHIMITRAv2 with git initialised from the bundle; origin remote set to the GitHub URL in KRISHIMITRAv2_FUNCTIONS.md (no push yet) | no .git existed |
| 2026-11-14 | ML-04 | label_source is not returned by GET /api/weather/risk (not in contract); recorded in flood_rf_meta.json, ML-04_metrics.json and this file | no invented API fields |
| 2026-11-14 | W-06 | forecast returns 6 daily rows instead of 7 in the early hours (plan code drops the provider day that is already past in IST) | left unchanged |
| 2026-11-14 | F-08 | icon-192/512.png generated as placeholders by ml/scripts/make_placeholder_icons.py | H-13 (real logo) not supplied yet |
| 2026-11-14 | ML-01/03/04 | ml/01,03,04 scripts take paths from KM_* env vars (defaults = Colab paths); 01 also has optional KM_FIELD evaluation block and clears the split dir; 03 skips the download when kerala_daily_weather.csv exists (ml/scripts/fetch_weather.py handles HTTP 429 and pandas 3 interpolation); ml/run_local.py launcher enables DataLoader workers on Windows | local Windows run; model, features, hyperparameters, splits, thresholds, export unchanged |

## Failure reports
(none)

## Session log
| Date | Steps completed | Notes |
|---|---|---|
| 2026-11-15 | i18n phase 1 (English / Malayalam switch) | check:i18n ok (374 keys used); lint 0 errors; build ok; browser check in Malayalam on dashboard, schemes, weather, equipment, profile at desktop and 375 px; switch back to English ok |
| 2026-11-15 | scheme data + vague search (A-04/A-05 extension) | 27 schemes verified and loaded to Supabase (26 active); migration 015 applied; tests/test_scheme_search_vague.py 14 cases; full pytest 94 passed; frontend lint 0 errors, build ok; browser check as demo farmer: 'aana vazha nashippichu' ranks wild-animal compensation first on a pepper farm |
| 2026-11-14 | all remaining frontend pages written (P-02, P-03, P-20, advisory, schemes, history, review queue, manage schemes, cameras, forum, equipment, news) | lint 0 errors, build ok; backend pytest 18 passed; test_weather_api made hermetic (monkeypatches lstm/rf off) because ML-03/04 models are now present |
| 2026-11-14 | live API check, demo data, ML-05 | 17 endpoints used by the new pages returned 200 with demo tokens (in-process TestClient against the real database); `seed_demo.py data` seeded forum (3 posts, 2 replies), equipment (2), 1 camera, news refresh (26 items fetched; one feed, Down To Earth, failed XML parsing: H-08 review); ML-05 measured |
| 2026-11-13 | C-01, tracker, CLAUDE.md | plan unpacked to docs/plan/, brief saved as docs/plan/CLAUDE_CODE_BRIEF.md |























































