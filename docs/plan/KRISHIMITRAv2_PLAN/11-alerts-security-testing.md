# KrishiMitra v2 Build Plan: 11 Alerts, Security and Configuration, Testing, Demo Script

Read `00-overview.md` first. Sections 1 and 2 describe behaviour that the code in files 04 to 08 already implements; they are the reference for reviewers and for the viva. Section 3 is the test plan with steps X-01 and X-02.

## 1. Alerts: generation, storage, delivery

### 1.1 One pipeline for every alert

```
event source                     domain row                 notify(...)              delivery
-----------------------------    ------------------------   ----------------------   ---------------------------------
weather job / risk endpoint  ->  weather_alerts          -> notifications row     -> Supabase Realtime -> bell + list
edge detector / photo check  ->  wildlife_events         -> notifications row     -> browser Notification (if allowed)
disease predict (referred)   ->  disease_reports         -> notifications (officers) -> ntfy.sh push (optional)
officer review               ->  disease_reports update  -> notifications (farmer)   -> Expo push (mobile phase)
booking request / decision   ->  bookings                -> notifications row
forum reply                  ->  forum_replies           -> notifications row
camera silent, broken links  ->  cameras / schemes       -> notifications row
```

The `notifications` row **is** the alert. If push fails, the alert is still in the app.

### 1.2 Table of alerts

| Trigger | Recipient | Severity | `dedupe_key` | Pushed |
|---|---|---|---|---|
| Weather alert new or escalated | farm owner | moderate = `warning`; high, severe = `critical` | `<farm_id>:<alert_type>:<valid_for>:<risk_level>` | yes |
| Wildlife event stored | farm owner | elephant, wild boar = `critical`; monkey, deer = `warning` | `wildlife:<event_id>` | yes |
| Camera offline | farm owner | `warning` | `camera_offline:<camera_id>:<date>` | yes |
| Disease report referred | officers of the district (or all) | `warning` | `disease_referred:<report_id>` | yes |
| Officer reviewed | report owner | `warning` | `disease_reviewed:<report_id>` | yes |
| Booking requested | equipment owner | `info` | `booking_new:<booking_id>` | no |
| Booking decided | renter | `info` | `booking:<booking_id>:<status>` | no |
| Forum reply | post author | `info` | `forum_reply:<reply_id>` | no |
| Scheme links broken | admins | `warning` | `scheme_sync:<ISO week>` | yes |

### 1.3 De-duplication (three layers)

1. **At the source.** Edge detector: 3 of 5 frames and a 120 second cooldown per animal. Weather: one alert per type per day per farm.
2. **In the domain tables.** `weather_alerts.dedupe_key` is unique; `wildlife_events` are not stored again for the same camera and animal within 300 seconds; advisories are unique per farm, rule and day.
3. **In `notifications`.** Unique `(user_id, dedupe_key)`; `notify()` uses an upsert that ignores duplicates and returns `None`, and then sends no push. Jobs can therefore run any number of times.

### 1.4 Retry

| Hop | Retry rule |
|---|---|
| Edge detector to API | failed upload is written to `edge/outbox/`; retried every 30 s, oldest first, 20 per round; 4xx answers are dropped (they will never succeed); `detected_at` keeps the true time |
| API to weather provider | 3 tries Open-Meteo, 2 tries MET Norway, then stale cache |
| API to push service | 3 tries, waits 1 s, 2 s, 4 s; 4xx (except 429) not retried; result recorded in `delivered_channels` |
| Browser to API | React Query retries a failed read once; Realtime reconnects by itself; a 60 s poll covers missed Realtime messages |
| Jobs | idempotent; the next scheduled run repairs a failed run |

### 1.5 Latency ("near-real-time" requirement)

Wildlife: frame to confirmed event about 2 to 3 seconds (3 hits at 2 frames per second), upload and insert about 1 second, Realtime to the browser about 1 second. Target: under 10 seconds from the animal entering the frame to the bell changing, on a normal connection. Measure it in step X-02 and report the number.

Weather: alerts are computed every 3 hours and whenever the farmer opens the risk view.

### 1.6 Free push, SMS and email options

| Channel | Cost | Setup | Status in this plan |
|---|---|---|---|
| In-app (Realtime + bell + browser Notification while the tab is open) | free | none | **built** |
| **ntfy.sh** push to the ntfy phone app | free public server, no account, no key (rate limits apply; check ntfy.sh docs) | user taps "Turn on phone alerts" and subscribes to a private topic | **built**, enabled with `ENABLE_PUSH=true` |
| Expo push | free | needs the Expo app (file 13) | built on the server; used in the mobile phase |
| Telegram bot | free | bot token from BotFather; user must start the bot | not built; alternative to ntfy if the guide prefers a familiar app |
| Email (for example Resend or Brevo free tier) | free tier with daily limits | API key, verified sender | not built; suitable for officers |
| SMS in India | paid, and commercial SMS needs DLT registration | provider account | **not built**; see open question Q6 |
| Web Push (alerts when the browser is closed) | free | VAPID keys, push handler in `sw.js`, subscription table | not built; listed as a stretch task in file 14 |

Privacy note for ntfy: topics on the public server are readable by anyone who knows the topic name, so the topic is 32 random hex characters, shown only to its owner, never returned by RLS, and can be regenerated.

---

## 2. Security and configuration

### 2.1 Environment variables (names only)

**Backend (`backend/.env`, host dashboard in production)**

| Name | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | yes | project URL |
| `SUPABASE_SECRET_KEY` | yes | secret (service role) key; bypasses RLS; server only |
| `APP_ENV` | no | `development` or `production` |
| `CORS_ORIGINS` | yes in production | comma-separated exact origins of the web app |
| `MAX_UPLOAD_MB` | no | image size limit, default 5 |
| `DISEASE_CONFIDENCE_THRESHOLD`, `DISEASE_MARGIN_THRESHOLD` | no | 0.70 and 0.15 |
| `WILDLIFE_CONFIDENCE_THRESHOLD`, `WILDLIFE_DEDUPE_SECONDS` | no | 0.50 and 300 |
| `CAMERA_OFFLINE_MINUTES` | no | 15 |
| `WEATHER_CACHE_MINUTES`, `WEATHER_USER_AGENT` | no | 60; generic client name sent to MET Norway |
| `CRON_SECRET` | yes for jobs | shared secret for `POST /api/jobs/run/*` |
| `ENABLE_SCHEDULER` | no | `true` on an always-on machine, `false` on a sleeping host |
| `ENABLE_SEMANTIC_SEARCH`, `EMBEDDING_MODEL` | no | forum embeddings |
| `ENABLE_PUSH`, `NTFY_BASE_URL` | no | push delivery |
| `SUPABASE_PUBLISHABLE_KEY`, `TEST_EMAIL`, `TEST_PASSWORD` | local testing only | used by `scripts/get_token.py`, never set in production |

**Frontend (`frontend/.env`, host dashboard in production)**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`. Everything starting with `VITE_` is public in the built site; never put a secret there.

**Edge (`edge/.env`)**: `KM_API_URL`, `KM_CAMERA_KEY`, `KM_SOURCE`, `KM_MODEL`, `KM_LABELS`, `KM_CONF`, `KM_FPS`, `KM_WINDOW`, `KM_MIN_HITS`, `KM_COOLDOWN`.

**CI secrets (GitHub repository settings)**: `API_BASE_URL`, `CRON_SECRET`.

### 2.2 What must never be committed

`backend/.env`, `frontend/.env`, `edge/.env`; any Supabase secret key or JWT secret; camera keys; camera stream addresses with passwords; ntfy topics; `edge/outbox/` snapshots; raw datasets; `.venv/`, `node_modules/`. The root `.gitignore` (step C-03) covers them. Before every push: `git status --short` must not list any `.env` file.

**HUMAN TASK H-14:** if a secret key was ever committed or shared in a chat or screenshot, rotate it in the Supabase dashboard (API Keys) and update the `.env` files. Check the old history once: `git log --all --oneline -- "*.env"` must print nothing.

### 2.3 Authentication and authorisation

| Topic | Rule |
|---|---|
| Sign-in | Supabase Auth, email and password. The frontend holds the session; tokens refresh automatically. |
| Token check | `app/auth.py`: `Authorization: Bearer` required; `get_claims` verifies signature and expiry; result cached per token for 60 s. |
| Role source | `profiles.role`, read by the server. Sign-up always creates `farmer`. Only an admin can change a role (API), or the project owner (SQL). The first admin is created by SQL (step D-06). |
| Role checks | `require_role("officer", "admin")` on staff endpoints; `require_role("admin")` on user management. |
| Ownership | `get_farm_or_404` on every per-farm endpoint; explicit owner checks for cameras (through the farm), equipment, bookings, reports, posts. |
| Database | RLS on all tables; browsers have read-only policies; no browser writes; `cameras.api_key_hash`, `profiles.ntfy_topic`, `expo_push_token` and embeddings are not selectable by browsers. |
| Machine clients | cameras: random 32-byte key, SHA-256 stored, sent in `X-Camera-Key`, rotatable, can be switched off. Jobs: `X-Cron-Secret`, compared in constant time; jobs disabled when the secret is empty. |
| CORS | exact origins from `CORS_ORIGINS`; no wildcard; `allow_credentials=False` because no cookies are used; only the needed methods and headers. |

### 2.4 Input and upload limits

| Input | Limit |
|---|---|
| Images | `image/jpeg`, `image/png`, `image/webp` only; at most `MAX_UPLOAD_MB` (5 MB) checked on the server; must decode with Pillow; buckets also limit size and type |
| Storage paths | built by the server from UUIDs (`<user_id>/<farm_id>/<report_id>.jpg`); the client's file name is never used in a path |
| Image access | private buckets; signed URLs valid 1 hour |
| Text | length limits on every field (Pydantic models and SQL checks) |
| Enumerations | crops, soils, roles, statuses, animals, categories validated by Pydantic `Literal` and SQL `check` |
| Coordinates | Kerala bounding box |
| Booking dates | not in the past, at most 30 days, end on or after start |
| Query sizes | `limit` parameters capped (50 to 200) |

React escapes all text it renders; never use `dangerouslySetInnerHTML`. News summaries have HTML tags stripped on the server. Outbound links use `rel="noopener noreferrer"`.

### 2.5 Known limits (state them honestly if asked)

- No rate limiting on the API (a free host and a student project); the cron secret and auth protect the expensive endpoints. A stretch task adds `slowapi`.
- The public ntfy server is a third party; alert text passes through it.
- The equipment owner's phone number is visible to signed-in users, by design, so renters can call.
- Officers can read every farmer's farms and disease reports in the state, not only their district (assumption A6).

---

## 3. Testing

### 3.1 Backend tests (pytest, no network)

The harness (`tests/fake_supabase.py`, `tests/conftest.py`) replaces Supabase with an in-memory store and the weather provider with a fixed forecast, so the suite runs in under a second on any machine and in CI.

| File | Cases covered |
|---|---|
| `test_farms_api.py` | 401 without token; create with district default coordinates and altitude; list; update; invalid crop 422; other farmer 403; officer may read but not delete |
| `test_risk_engine.py` | heavy 3-day rain gives high or severe; dry month gives low; alert types and levels at the thresholds; dry spell and heat |
| `test_weather_api.py` | 7 days with confidence; risk level; alerts created once and not duplicated on a second call |
| `test_advisory_engine.py` | low-altitude and high-altitude crop ranking; rules fire for the right crop, month and condition; weather rules silent without weather |
| `test_advisory_api.py` | response shape the existing UI needs; advisories saved once per day |
| `test_scheme_recommender.py` | crop match ranks first; other-crop scheme penalised; empty profile works |
| `test_schemes_api.py` | `/recommend` is reachable (route order); by-crop is case-insensitive; 404; farmer cannot create |
| `test_disease_api.py` | confident result gives treatment; close probabilities give `referred` with no treatment; bad file type 400; farmer blocked from queue; officer reviews once (second try 409); farmer is notified |
| `test_wildlife_api.py` | key shown once and hash hidden; missing and wrong key 401; event stored; duplicate suppressed; history with camera name; acknowledge; heartbeat |
| `test_forum_api.py` | post; TF-IDF search finds the right post and hides embeddings; officer reply is an expert answer; reply count |
| `test_booking_scheduler.py` | priority order and overlap handling against an existing approved booking |
| `test_equipment_api.py` | cannot book own equipment; cost; invalid dates 422; only owner allocates; marginal farmer wins; booking over approved dates 409 |
| `test_dashboard_api.py` | every dashboard section present |
| `test_jobs_api.py` | job refused without secret; runs with secret; unknown job 404 |

Additional cases the builder may add **after** all steps pass (new files only, never editing the given tests): a camera set `inactive` gets 403; `confidence` below 0.50 gets 400; image over 5 MB gets 413; admin cannot remove their own admin role; cancelling an approved booking frees the dates.

### 3.2 Frontend checks

Automated on every push (CI): `npm run lint` (no errors) and `npm run build`.

Manual checklist, run at 360 px and at desktop width, as farmer, officer and admin:

| Area | Check |
|---|---|
| Auth | sign up, sign in, wrong password message, sign out, Back button after sign out, direct visit to `/app/weather` when signed out goes to `/` |
| Roles | farmer does not see the Officer section; officer and admin do; URLs of staff pages redirect a farmer |
| Farms | add, edit, select, delete; header dropdown follows |
| Each page | loading skeleton appears, error box with "Try again" appears when the backend is stopped, empty state appears on a new account |
| Forms | required fields, length limits, server messages shown, buttons disabled while saving |
| PWA | installable, works offline for visited read pages, sign-out clears cached data |
| Realtime | a new alert raises the bell count without reload |

### 3.3 Step X-01: Full verification pass

- **Do:**
  ```powershell
  cd backend;  python -m pytest -q
  cd ..\frontend;  npm run lint;  npm run build
  ```
- **Verify:** `18 passed` (more if cases were added); lint without errors; build succeeds; `curl.exe -s http://localhost:8000/api/health` lists 14 routers; the manual checklist of 3.2 is filled in and saved as `docs/TEST_CHECKLIST.md` with date and tester name.

### 3.4 Step X-02: End-to-end demo script (rehearse twice before the final evaluation)

**Preparation (HUMAN TASK H-15), the day before:** backend and frontend running **from the public Render and Vercel addresses**; Supabase project awake; accounts from D-06; farmer has the pepper farm "Hill Plot" in Idukki; officer has `expertise` filled; the officer account has listed one sprayer; five forum posts exist; `news_refresh` has run; one camera is registered and `edge\.env` holds its key; an elephant video and a diseased-leaf photo and a blurry leaf photo are on the laptop; a phone has the installed PWA (and ntfy if used). Open three browser windows: farmer, officer (private window), admin.

| # | Minutes | Actor | Action | Expected on screen | Shows |
|---|---|---|---|---|---|
| 1 | 1 | farmer | Sign in; Home dashboard | name, farm, weather and risk card, today's advisory | auth, farm profile, unified dashboard |
| 2 | 1 | farmer | My Farms: add a second farm (Tea, Wayanad), switch in header | dashboard changes to the new farm | per-farm context |
| 3 | 2 | farmer | Weather and Risk | 7-day table with confidence, risk level with reasons, alerts; point at "Method" line | Module 2: forecast, LSTM blend, Random Forest or rules, alerts |
| 4 | 1 | farmer | Farm Advisory, then Crop Recommendation (laterite, 2500 mm, 400 m) | rule messages for pepper this month; ranked crops | Module 1: expert system |
| 5 | 1 | farmer | Government Schemes, "Recommended for me", type "replanting" | ranked list with match percent and reasons | content-based filtering + cosine |
| 6 | 2 | farmer | Disease Detection: upload the clear photo | diagnosis, confidence, treatment | Module 3: CNN + catalogue |
| 7 | 2 | farmer, officer | Upload the blurry photo; switch to officer window: bell shows 1; Review Queue; send review; back to farmer: bell, Disease History | "Sent for officer review"; officer sees the case; farmer sees the officer's note | low-confidence referral, RBAC, alerts |
| 8 | 3 | farmer | Start `python detector.py`; play the elephant video to the webcam; watch the farmer window | within about 10 s the bell rises; Wildlife Alerts shows the snapshot; the phone gets a push if enabled | YOLOv8, multi-frame confirmation, near-real-time alert, snapshot history |
| 9 | 1 | farmer | Keep the video playing 30 s more | no second alert (cooldown and server de-duplication) | false-alarm and duplicate control |
| 10 | 2 | farmer, officer | Forum: search with different words than a post's title; open the post; officer replies | post found; "People who can help"; reply marked "Expert answer" | Sentence-BERT search, expert recommendation |
| 11 | 2 | farmers, officer | Equipment: both farmers request overlapping dates; officer: My Equipment, "Allocate fairly" | marginal farmer approved, other rejected; notifications | priority-queue scheduling |
| 12 | 1 | farmer | News; then turn Wi-Fi off and reload Weather on the phone PWA | news list; last forecast still readable offline | news aggregation, PWA and cached data |
| 13 | 1 | admin | Users and Roles; Manage Schemes (show link status) | role select; scheme table | admin-updatable schemes |
| 14 | 2 | presenter | Slides: `ml/results/*_metrics.json` numbers; `/docs` page of the API | mAP/precision/recall, RMSE/MAE, accuracy/F1; documented API | evaluation plan, modular documented APIs |

Total about 22 minutes. If time is short keep rows 1, 3, 5, 6, 7, 8 (the minimum demo, see file 14).

**Fallbacks during the demo:** no internet for weather: the stale-cache banner is itself a feature to show. Camera fails: use Cameras, "Check a photo" with an elephant image, or `KM_SOURCE=<video file>`. Hosted backend asleep or slow: switch `VITE_API_BASE_URL` to the laptop backend (keep a second built frontend ready).
