# KrishiMitra v2 Build Plan: Index

A step-by-step plan to turn the current `KRISHIMITRAv2` repository into the full platform described in the Intermediate and Design presentations. It is written to be executed by a low-cost coding model, one step at a time, with a human doing the tasks marked **HUMAN TASK**.

**Start with `00-overview.md`** (guardrails, decisions, architecture, repo tree, step order). Then follow the step order below.

## Files

| File | Content | Maps to the brief's required item |
|---|---|---|
| `00-overview.md` | Builder guardrails, verified current state, decisions, architecture, target repo tree, conventions, strict step order | 1, 2, 15 |
| `01-cleanup.md` | Fix table for every known issue; steps C-01 to C-07 | 3 |
| `02-database.md` | Table reconciliation, 14 migrations, RLS per role, seeds, column reference; steps D-01 to D-06 | 4 |
| `03-api-spec.md` | All 66 endpoints with auth, request, response examples, errors | 5 |
| `04-backend-core.md` | Config, auth and RBAC, helpers, notifications, test harness, profile, farms; steps B-01 to B-10 | 6, 10 |
| `05-module2-weather-risk.md` | Providers, cache, retry, fallback, thresholds, blending, risk, alerts; steps W-01 to W-07 | 6 |
| `06-module1-plantation.md` | Rule base format and rules, crop scoring, cosine scheme scoring; steps A-01 to A-07 | 6 |
| `07-module3-monitoring.md` | Disease thresholds and referral, officer queue, cameras, event ingestion, edge detector; steps M-01 to M-08 | 6 |
| `08-module4-services.md` | Semantic search, expert recommendation, booking scheduler, news, dashboard, jobs; steps S-01 to S-08 | 6 |
| `09-ml-work-packages.md` | Five ML packages with notebooks, targets, export, loading, fallbacks; ML-01 to ML-05 | 7 |
| `10-frontend.md` | API client, state, routes, role navigation, PWA, every screen; steps F-01 to F-08, P-01 to P-20 | 8 |
| `11-alerts-security-testing.md` | Alert pipeline, de-duplication, retry, push options; env vars, CORS, JWT, RBAC, upload limits; tests; demo script; steps X-01, X-02 | 9, 10, 11 |
| `12-deployment.md` | Local without Docker, optional Compose, free hosting; steps X-03 to X-06 | 12 |
| `13-expo-mobile.md` | Expo app: screens, shared contract, camera upload, push, Expo Go; steps E-01 to E-09 | 13 |
| `14-roadmap-human-tasks-questions.md` | Roadmap, effort, demo cut-line, HUMAN TASKS H-01 to H-18, open questions Q1 to Q16, assumptions A1 to A17, what was and was not verified | 14, 16 |
| `reference/` | Every code file printed in the documents, at its final repository path, byte-identical | |

## Complete step list, in execution order

| # | Step | Title | File |
|---|---|---|---|
| 1 | C-01 | Create the working branch | 01 |
| 2 | C-02 | Remove duplicate model files and tracked bytecode | 01 |
| 3 | C-03 | Add ignore files | 01 |
| 4 | C-04 | Delete the old tomato model | 01 |
| 5 | C-05 | Backend requirement files and `.env.example` | 01 |
| 6 | C-06 | Frontend environment file and unused assets | 01 |
| 7 | C-07 | Continuous integration | 01 |
| 8 | D-01 | HUMAN: create a fresh Supabase project | 02 |
| 9 | D-02 | Extensions, profiles, farms, schemes | 02 |
| 10 | D-03 | Module tables | 02 |
| 11 | D-04 | Row-level security and storage buckets | 02 |
| 12 | D-05 | Seed data | 02 |
| 13 | D-06 | HUMAN: first admin, officer and farmer accounts | 02 |
| 14 | B-01 | Package skeleton | 04 |
| 15 | B-02 | Settings | 04 |
| 16 | B-03 | Database client, token verification, role guard | 04 |
| 17 | B-04 | Shared helpers and notifications | 04 |
| 18 | B-05 | Application entry point; delete old backend files | 04 |
| 19 | B-06 | Test harness | 04 |
| 20 | B-07 | District data and geo helper | 04 |
| 21 | B-08 | Profile router | 04 |
| 22 | B-09 | Farms router | 04 |
| 23 | B-10 | Notifications router and real-token check | 04 |
| 24 | F-01 | Package, environment, constants | 10 |
| 25 | F-02 | API client and endpoint functions | 10 |
| 26 | F-03 | Auth and farm contexts | 10 |
| 27 | F-04 | State views and guards | 10 |
| 28 | F-05 | Notifications hook, bell, farm switcher | 10 |
| 29 | F-06 | Role-based layout | 10 |
| 30 | F-07 | Stub pages, routes, providers | 10 |
| 31 | F-08 | Installable PWA | 10 |
| 32 | P-01 | Farms page | 10 |
| 33 | P-02 | Profile page | 10 |
| 34 | P-03 | Notifications page | 10 |
| 35 | P-20 | Users and Roles page (admin) | 10 |
| 36 | W-01 | Risk engine | 05 |
| 37 | W-02 | Weather client | 05 |
| 38 | W-03 | Forecast model loader | 05 |
| 39 | W-04 | Farm context | 05 |
| 40 | W-05 | Alert jobs | 05 |
| 41 | W-06 | Weather router | 05 |
| 42 | W-07 / P-04 | Weather page | 05, 10 |
| 43 | A-01 | Crop data, rule base, rule engine | 06 |
| 44 | A-02 | Advisory router | 06 |
| 45 | A-03 / P-05, P-06 | Crop Recommendation and Farm Advisory pages | 06, 10 |
| 46 | A-04 | Scheme recommender service | 06 |
| 47 | A-05 | Schemes router | 06 |
| 48 | A-06 / P-07 | Schemes page with recommendations | 06, 10 |
| 49 | A-07 / P-08 | Manage Schemes page | 06, 10 |
| 50 | M-01 | Disease model loader | 07 |
| 51 | M-02 | Disease router | 07 |
| 52 | M-03 | Officer router and disease flow test | 07 |
| 53 | M-04 / P-09, P-10, P-11 | Disease Detection, History, Review Queue pages | 07, 10 |
| 54 | M-05 | YOLOv8 ONNX inference helper | 07 |
| 55 | M-06 | Wildlife router | 07 |
| 56 | M-07 | Edge detector | 07 |
| 57 | M-08 / P-12, P-13 | Cameras and Wildlife Alerts pages | 07, 10 |
| 58 | S-01 | Embeddings service | 08 |
| 59 | S-02 | Forum router | 08 |
| 60 | S-03 | Booking scheduler | 08 |
| 61 | S-04 | Equipment and bookings router | 08 |
| 62 | S-05 | News | 08 |
| 63 | S-06 | Dashboard router | 08 |
| 64 | S-07 | Jobs router, re-embedding script | 08 |
| 65 | S-08 / P-14 to P-19 | Forum, post, Equipment, My Equipment, News, Home pages | 08, 10 |
| any time | ML-01 | Plantation disease CNN | 09 |
| any time | ML-02 | YOLOv8 wildlife detector | 09 |
| after W-01 | ML-03 | Rain LSTM | 09 |
| after ML-03 | ML-04 | Flood Random Forest | 09 |
| after S-02 | ML-05 | Sentence-BERT search evaluation | 09 |
| 66 | X-01 | Full verification pass | 11 |
| 67 | X-02 | End-to-end demo rehearsal | 11 |
| 68 | X-03 | README | 12 |
| 69 | X-04 | Deploy backend (Render) | 12 |
| 70 | X-05 | Deploy frontend (Vercel) | 12 |
| 71 | X-06 | Scheduled jobs | 12 |
| 72+ | E-01 to E-09 | Expo mobile app | 13 |

Expected `python -m pytest -q` result after each backend group: B-09 `2 passed`, W-06 `4 passed`, A-05 `11 passed`, M-03 `12 passed`, M-06 `13 passed`, S-02 `14 passed`, S-04 `16 passed`, S-06 `17 passed`, S-07 `18 passed`.
