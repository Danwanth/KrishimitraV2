# KrishiMitra v2 Build Plan: 14 Roadmap, Human Tasks, Open Questions, Assumptions

Read `00-overview.md` first. This file is for the team lead and the guide as much as for the builder.

## 1. Phased roadmap

Effort is in person-days for a student who also has classes (about 3 productive hours a day), with the coding model doing the typing and the student running the checks and the HUMAN TASKS. Owners follow the role split in the Intermediate Presentation.

| Phase | Steps | Depends on | Owner (support) | Effort | Done when |
|---|---|---|---|---|---|
| 0 Cleanup | C-01 to C-07 | nothing | Danwanth | 1 | clean branch, CI file in place |
| 1 Database | D-01 to D-06 | phase 0 | Christopher | 2 | 16 tables, RLS, seeds, four accounts |
| 2 Backend core | B-01 to B-10 | phases 0, 1 | Christopher (Danwanth) | 3 | real-token check of B-10 passes |
| 3 Frontend foundation | F-01 to F-08, P-01 to P-03, P-20 | phase 2 | Jothan (Joseph) | 5 | sign-in, roles, farms, profile, notifications, PWA |
| 4 Module 2 Weather and Risk | W-01 to W-07 | phases 2, 3 | Christopher | 4 | weather page live with alerts |
| 5 Module 1 Plantation Intelligence | A-01 to A-07 | phase 4 | Joseph | 5 | crop recommendation fixed, advisory, scheme recommender, scheme admin |
| 6 Module 3 Monitoring and Protection | M-01 to M-08 | phases 2, 3 | Danwanth | 7 | disease flow with referral; camera, events, edge detector |
| 7 Module 4 Services and Community | S-01 to S-08 | phases 2, 3 (dashboard also 4, 5) | Jothan | 7 | forum, equipment, news, dashboard, jobs |
| ML-01 Disease CNN | ML-01 | data (H-07a) | Danwanth (Joseph for catalogue text) | 6 | files in `backend/models/disease/`, metrics saved |
| ML-02 YOLOv8 | ML-02 | data (H-07b) | Danwanth | 7 | files in `edge/models/`, metrics saved |
| ML-03 LSTM, ML-04 Random Forest | ML-03, ML-04 | W-01 (features file) | Christopher | 5 | files in `backend/models/weather/`, metrics saved |
| ML-05 Search evaluation | ML-05 | S-02 | Jothan | 1 | hit-rate table |
| 8 Hardening | X-01, X-02, H-05 text verification | phases 3 to 7 | all | 4 | 18+ tests green, checklist filled, demo rehearsed twice |
| 9 Deployment | X-03 to X-06 | phase 8 | Danwanth | 2 | public web address works end to end |
| 10 Expo app | E-01 to E-09 | phase 9 | Jothan, Danwanth | 10 | phone app with camera upload and alerts |

Total without the Expo app: about 59 person-days, roughly 4 calendar weeks for four people working in parallel (phases 4 to 7 and the ML packages overlap). The Expo app adds about 2 weeks for two people.

Dependency picture:

```
C -> D -> B -> F --+--> W --> A --------+
                   +--> M (disease) ----+--> S-06 dashboard --> X-01/X-02 --> X-03..X-06 --> E
                   +--> M (wildlife) ---+
                   +--> S (forum, equipment, news)
ML-01, ML-02 need only data; ML-03/04 need W-01; all ML output is optional for every other step
```

Parallel work rule: one person (and one builder session) per module branch cut from `v2-rebuild` after phase 3 (`v2-weather`, `v2-plantation`, `v2-monitoring`, `v2-services`); merge back in the order W, A, M, S. The files of different modules do not overlap, and `main.py` never needs editing, so merges are conflict-free except `package-lock.json`.

## 2. Minimum viable demo cut-line

If time runs out, this is what must work for the final evaluation, in priority order. Everything above the line is required; items below the line are dropped from the bottom up.

| # | Must work | Steps needed | Acceptable fallback |
|---|---|---|---|
| 1 | Sign-in, roles, farm profile, dashboard shell | C, D, B, F, P-01, P-19 | none |
| 2 | Weather forecast, risk level, weather alerts in-app | W-01 to W-07 | rule-based risk and API-only forecast (no LSTM, no Random Forest files) |
| 3 | Crop recommendation and farm advisory | A-01 to A-03 | none (pure rules) |
| 4 | Scheme recommendation | A-04 to A-06 | none |
| 5 | Disease detection with confidence, treatment, referral and officer review (new plantation model from ML-01) | ML-01, M-01 to M-04 | model covering only the crops that have data; other crops are always referred to the officer |
| 6 | Wildlife alert chain: detector, event, snapshot, notification | M-05 to M-08 | stock COCO model (elephant only) with a video file as the camera |
| 7 | Evaluation numbers for the disease model, YOLOv8 and one weather model | ML-01, ML-02 and ML-03 or ML-04 | report what was trained; say what was not |
| 8 | **Public deployment** (frontend on Vercel, backend on Render, database on Supabase; team decision: required) | X-04 to X-06 | laptop backend behind a Cloudflare tunnel only as an emergency fallback |
| ----- | **cut-line** | | |
| 9 | Forum with semantic search | S-01, S-02, P-14, P-15 | TF-IDF search |
| 10 | Equipment rental with allocation | S-03, S-04, P-16, P-17 | |
| 11 | News feed | S-05, P-18 | |
| 12 | Push to phone, PWA install | P-02, F-08 | in-app alerts only |
| 13 | Manage Schemes, Users pages | P-08, P-20 | SQL editor |
| 14 | Expo app | E steps | PWA on the phone |

## 3. HUMAN TASKS (things the builder cannot do)

| ID | Task | Exact instruction | Needed before |
|---|---|---|---|
| H-01 | Install tools | Install Python 3.12 (python.org, tick "Add to PATH"), Node.js 22 LTS, Git. If `onnxruntime` fails with a DLL error install "Microsoft Visual C++ Redistributable 2015-2022 x64". | C-05 |
| H-02 | Keys into `.env` files | Supabase dashboard, Project Settings, API Keys. `backend\.env`: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CRON_SECRET` (random), later `SUPABASE_PUBLISHABLE_KEY`, `TEST_EMAIL`, `TEST_PASSWORD`. `frontend\.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`. Never paste keys into chat with the builder. | B-02, F-01, B-10 |
| H-03 | Create a fresh Supabase project | Step D-01: new project, copy the three keys, set Site URL. Team decision: the old project is not reused. | D-02 |
| H-04 | Run SQL | Paste and run `supabase/migrations/001` to `014` in order, then the seed files, in the Supabase SQL editor; run the verification queries of D-02 to D-05. | B-10 |
| H-05 | Verify agronomy text | Check `disease_catalog` treatments, `advisory_rules.json` messages and `crop_requirements.json` numbers against the KAU Package of Practices and commodity boards; correct; get the guide's sign-off. | final evaluation |
| H-05b | Replace demo schemes | After D-05 replace the `[DEMO]` rows in `government_schemes` with real, verified schemes (or import the CSV exported from the old project). | final evaluation |
| H-06 | Create role accounts | Step D-06: four accounts, set admin and officer by SQL. | B-10, F-07 |
| H-07a | Disease dataset | Collect per `09-ml-work-packages.md` ML-01: class folders named by class key, at least 150 images each, licences recorded, Kerala field photos; run notebook 01; commit outputs. | ML-01 |
| H-07b | Wildlife dataset | ML-02: four classes, at least 400 images each, background images; run notebook 02; copy outputs. | ML-02 |
| H-07c | Forum evaluation set | 20 posts, 10 queries, expected results. | ML-05 |
| H-08 | News feeds | Open each URL in `news_feeds.json`; replace dead feeds; confirm each site's terms allow showing headlines with a link. | S-05 |
| H-09 | Flood and weather ground truth | Compile `flood_events.csv` from KSDMA reports; if obtainable, IMD district rainfall; replace the estimated `flood_prone_index` values. | ML-04 (optional for the app) |
| H-10 | Camera and edge device | Choose the video source, place the model in `edge\models\`, fill `edge\.env`, run the detector (step M-07). | M-07 |
| H-11 | (removed) | The tomato model was deleted, so no TensorFlow install is needed. | |
| H-12 | (removed) | No tomato class order to confirm. | |
| H-13 | App icons | Two PNG icons 192 and 512 px in `frontend/public/icons/`. | F-08 |
| H-14 | Secret hygiene | Rotate any key that was ever committed or shared; confirm no `.env` in git history. | deployment |
| H-15 | Demo preparation | Section 3.4 of `11-alerts-security-testing.md`. | X-02 |
| H-16 | Confirm free-tier limits | Open the pricing pages of Supabase, Render, Vercel (and Hugging Face if considered) and the Open-Meteo terms; update the numbers in the README if they changed. | X-04 |
| H-17 | Hosting accounts (required) | Render, Vercel, GitHub secrets (steps X-04 to X-06); Supabase Site URL. | X-04 |
| H-18 | Expo push | Check current Expo Go push support; create a development build with EAS if needed. | E-09 |

## 4. Open questions (need an answer from the team or the guide)

| ID | Question | Default used by the plan until answered |
|---|---|---|
| Q1 | ~~Keep the existing Supabase project or start fresh?~~ **DECIDED: start fresh.** See D-01. | Fresh project. |
| Q2 | ~~Tomato class order~~ **No longer relevant: the tomato model is deleted.** | n/a |
| Q3 | **DECIDED: new ML models replace the tomato model.** Remaining question: for which plantation crops can leaf images actually be obtained by the deadline? | Train on whichever catalogue classes reach 150 images; crops without a trained class are referred to the officer. |
| Q4 | Which camera hardware exists: an IP camera with RTSP, a Raspberry Pi with camera, or only a laptop webcam and phone? | Laptop webcam or a video file. |
| Q5 | Can the team get KSDMA flood records and IMD rainfall data? | Open-Meteo archive data; Random Forest trained on rule-derived labels and reported as such. |
| Q6 | Is SMS delivery required by the guide? It costs money and commercial SMS in India needs DLT registration. | No SMS; in-app plus free ntfy push. |
| Q7 | The Intermediate deck lists LangChain in the software stack. Is an LLM feature (for example a question-answering assistant over the advisory rules and schemes) required? | Not built: no deck feature needs it and it has running costs. If required, add one endpoint `POST /api/assistant/ask` as a separate, later work package. |
| Q8 | Is a Malayalam interface or Malayalam forum search required? | English only; multilingual embedding model is a setting. |
| Q9 | What may a "Cooperative" account do that a farmer may not? | Same permissions as a farmer, labelled as a cooperative, listed among experts. |
| Q10 | Should officers see only their own district's farmers and cases? | Officers see all; the queue shows their district first. |
| Q11 | The decks name five advisory crops (rubber, pepper, cardamom, coffee, tea) in some slides and add nutmeg in others; the project brief also lists coconut. Are all seven in scope? | Seven crops for farms and advisory; disease classes only where data exists. |
| Q12 | Are the target numbers in `09-ml-work-packages.md` acceptable to the guide? The decks give metrics but no targets. | Targets as written. |
| Q13 | ~~Public hosting or laptop demo?~~ **DECIDED: publicly hosted.** Steps X-04 to X-06 are mandatory. | Vercel + Render + Supabase. |
| Q14 | Should email confirmation stay on for sign-up? | Left as the project has it; off is easier for the demo. |
| Q15 | Is online payment for equipment rental in scope? | No; cost is informational. |
| Q16 | Who verifies treatment and advisory text (H-05), and may the app show chemical names and concentrations to farmers? | Text shown with the line "Confirm with your Krishi Bhavan before applying any chemical". |

## 5. Assumptions made

| ID | Assumption |
|---|---|
| A1 | `government_schemes.id` is an integer and the table has the columns the current frontend reads (`name`, `description`, `department`, `category`, `benefit`, `eligibility`, `crops`, `districts`, `documents`, `application_url`, `source_url`, `last_verified`, `is_active`). Inferred from `SchemeCards.jsx`, `SchemesPage.jsx` and `schemes.py`; the table definition is not in the repository. |
| A2 | `profiles.id` equals `auth.users.id`. Other existing columns are unknown; migration 002 only adds columns. |
| A3 | Python 3.12 is used although the old bytecode shows 3.14. |
| A4 | "Periodic refresh" of schemes means checking source links and flagging stale entries, not scraping scheme content. |
| A5 | Forum embeddings are stored as a float array and compared in the API process; the forum stays below a few thousand posts. |
| A6 | Cooperatives have farmer permissions; officers and admins can read all farms and disease reports but not cameras or snapshots. |
| A7 | No payments, deposits or delivery logistics for equipment. |
| A8 | District centre coordinates and `flood_prone_index` values are the plan author's estimates. A farm without coordinates is treated as located at its district centre, which is coarse for hill districts. |
| A9 | Alert thresholds other than the IMD one-day rain categories (3-day totals, heat, wind, dry spell), the risk-score weights and the confidence formula are design choices of this plan, not published standards. |
| A10 | "Retrain regularly" is a documented manual procedure once per term. |
| A11 | ML target numbers are set by this plan. |
| A12 | The free backend host has about 512 MB of memory and sleeps when idle; Sentence-BERT is off there by default. |
| A13 | The interface is English. |
| A14 | All agronomy content (crop requirements, rules, catalogue) is draft text from general knowledge and needs expert verification (H-05). |
| A15 | One main crop per farm. A farmer with mixed crops adds one farm entry per crop block. |
| A16 | Dataset names in ML-01 and ML-02 and the news feed URLs are search leads recalled by the plan author; they were not opened or verified. |
| A17 | External services could not be called from the environment where the plan was written. Code that talks to Supabase, Open-Meteo, MET Norway, ntfy, Expo and RSS feeds follows their documented interfaces and is verified by the live checks in steps B-10, W-02, S-01, S-05 and M-07, not by the automated tests. |

## 6. What was verified while writing this plan, and what was not

| Verified by running it | Not run (verify at the step named) |
|---|---|
| All backend Python files import and the 18 pytest cases pass, at every stage of the build order | Calls to the real Supabase project (B-10) |
| All 14 migrations and both seeds run, twice, on PostgreSQL 16 with stand-ins for Supabase's `auth` and `storage` schemas; RLS behaviour for farmer and officer; the booking overlap constraint | The same SQL on a real Supabase project with existing tables (D-02 to D-05) |
| JSON examples in `03-api-spec.md` are real outputs of the code | Live weather providers and the exact Open-Meteo variable names (W-02) |
| Frontend foundation files and five full pages build and lint with the repository's dependency versions | The 15 pages given as specifications; behaviour in a real browser (each P step) |
| YOLO post-processing on a synthetic tensor; Random Forest export to ONNX and loading through `forecast_model.flood_risk` | The four training notebooks end to end (ML steps); real model files |
| | `edge/detector.py` with a real camera (M-07); Docker files; Render, Vercel and GitHub Actions configuration; everything in `13-expo-mobile.md` |
