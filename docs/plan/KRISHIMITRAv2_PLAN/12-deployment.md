# KrishiMitra v2 Build Plan: 12 Deployment

Read `00-overview.md` first. Three levels, in this order: (1) run everything locally without Docker (the core path), (2) optional Docker Compose, (3) free public hosting, which is **required** (team decision: the evaluation uses the public web addresses). Steps X-03 to X-06 are mandatory.

Hosting facts in this file come from provider documentation and third-party summaries read on 2026-11-11. Free tiers change often: **HUMAN TASK H-16** is to open each provider's pricing page and confirm before relying on a number.

## 1. Run locally without Docker (Windows, no virtualisation needed)

Needs: Python 3.12, Node.js 22 (or 20), Git. No WSL, no Docker Desktop, no emulator.

| Window | Folder | Commands | Address |
|---|---|---|---|
| 1 backend | `backend\` | `.\.venv\Scripts\Activate.ps1` then `uvicorn app.main:app --reload --port 8000` | http://localhost:8000 (docs at `/docs`) |
| 2 frontend | `frontend\` | `npm run dev` | http://localhost:5173 |
| 3 edge detector (only for wildlife) | `edge\` | `.\.venv\Scripts\Activate.ps1` then `python detector.py` | none |

With `ENABLE_SCHEDULER=true` in `backend\.env` the laptop backend runs the periodic jobs itself.

**Using a phone on the same Wi-Fi** (to show the PWA or, later, Expo Go):
1. Find the laptop's address: `ipconfig`, "IPv4 Address", for example `192.168.1.10`.
2. Start the backend with `uvicorn app.main:app --host 0.0.0.0 --port 8000` and the frontend with `npm run dev -- --host`.
3. Set `VITE_API_BASE_URL=http://192.168.1.10:8000` in `frontend\.env` and add `http://192.168.1.10:5173` to `CORS_ORIGINS` in `backend\.env`; restart both.
4. Allow Python and Node through Windows Firewall when asked (private networks).
5. On the phone open `http://192.168.1.10:5173`. Note: browsers allow service workers, camera capture prompts and geolocation only on `https` or `localhost`, so "install" and "use my location" need the tunnel below or the hosted site.

**Public HTTPS address for the laptop (plan B for the demo, free, no account):** install `cloudflared` (one `.exe` from Cloudflare's download page) and run `cloudflared tunnel --url http://localhost:8000`. It prints an `https://<random>.trycloudflare.com` address that forwards to the laptop backend. Put it in `VITE_API_BASE_URL` of the hosted or local frontend and in `KM_API_URL` of a remote edge device. The address changes on every start.

### Step X-03: README

- **Goal:** a new team member can run the project from the README alone.
- **File:** `README.md` (NEW, repo root).
- **Do:** write the README with exactly these sections, copying the commands from this plan: 1. What KrishiMitra is (3 sentences and the four modules). 2. Repository layout (the top two levels of the tree in `00-overview.md`, section 5). 3. Requirements (Python 3.12, Node 22, a Supabase project). 4. First-time setup: database (run `supabase/migrations/*.sql` in order, then the seed), backend (`.env` from `.env.example`, venv, `pip install -r requirements-dev.txt`), frontend (`.env`, `npm install`). 5. Run (the table above). 6. Tests (`python -m pytest -q`, `npm run lint`, `npm run build`). 7. Model files (table from `09-ml-work-packages.md`: file, folder, fallback). 8. Edge detector (setup from step M-07). 9. Environment variables (names from `11-alerts-security-testing.md`, section 2.1; no values). 10. Deployment (link to this file's sections 3 and 4 summarised in 10 lines). 11. Team and guide.
- **Verify:** on a second machine or a fresh clone in another folder, following only the README reaches a working sign-in page and a passing `python -m pytest -q`.

## 2. Optional: Docker Compose

Only for machines where Docker already works. Nothing in the plan depends on it.

`backend/Dockerfile`

```text
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FASTEMBED_CACHE_PATH=/app/.cache/fastembed
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY models ./models
RUN useradd --create-home appuser && mkdir -p /app/.cache && chown -R appuser /app
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
```

`frontend/Dockerfile`

```text
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_API_BASE_URL=http://localhost:8000
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
RUN printf 'server {\n  listen 80;\n  root /usr/share/nginx/html;\n  location / { try_files $uri /index.html; }\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
```

`docker-compose.yml` (repo root)

```yaml
# OPTIONAL. The project runs without Docker (see 12-deployment.md, section 1).
services:
  backend:
    build: { context: ./backend }
    env_file: ./backend/.env
    environment:
      CORS_ORIGINS: http://localhost:5173
    ports: ["8000:8000"]
  frontend:
    build:
      context: ./frontend
      args:
        VITE_SUPABASE_URL: ${VITE_SUPABASE_URL}
        VITE_SUPABASE_PUBLISHABLE_KEY: ${VITE_SUPABASE_PUBLISHABLE_KEY}
        VITE_API_BASE_URL: http://localhost:8000
    ports: ["5173:80"]
    depends_on: [backend]
```

Run: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the shell (or a root `.env` file that is ignored by git), then `docker compose up --build`. Web app on http://localhost:5173, API on http://localhost:8000. The edge detector is not containerised (it needs the camera device).

These three files were written but not built in the plan's environment (no Docker there). If `docker compose up --build` fails, report it (guardrail 8); do not change the non-Docker path to fix it.

## 3. Free hosting

| Part | Host | Why | Free-tier limits that matter |
|---|---|---|---|
| Database, auth, storage, realtime | Supabase (already used) | | 500 MB database, 1 GB storage, 5 GB egress per month, project pauses after 7 days without activity |
| Frontend (static files) | Vercel Hobby (alternative: Cloudflare Pages) | free static hosting with HTTPS, builds from GitHub | Vercel Hobby is for personal, non-commercial use; about 100 GB transfer. Cloudflare Pages: unlimited static requests |
| Backend API + model serving | Render free web service | runs a Python web service from the repo without Docker on the laptop | 512 MB RAM, less than one CPU, **sleeps after 15 minutes without requests and takes about a minute to wake**, 750 instance hours per month, limited bandwidth |
| Periodic jobs | GitHub Actions schedule (alternative: cron-job.org) | free scheduler that also wakes the service | scheduled workflows can start late by several minutes and are disabled after 60 days without repository activity |
| Edge detector | the team's laptop or a Raspberry Pi | needs the camera | none |

**Model serving on the free host.** All models are ONNX files inside the repository and are loaded lazily, one by one, on first use. Memory guidance for 512 MB: ONNX Runtime with the disease, LSTM, Random Forest and YOLO models fits; the sentence-embedding model adds roughly 150 to 250 MB when loaded and must be downloaded again after every cold start because the free disk is not kept. Therefore on Render set `ENABLE_SEMANTIC_SEARCH=false` first (forum search then uses TF-IDF). Turn it on only after checking the memory graph in the Render dashboard stays below the limit. For the final evaluation the full feature set (including Sentence-BERT) is shown from the laptop backend if the host cannot hold it. This trade-off is assumption A12.

Alternative to check (H-16): Hugging Face Spaces offers more memory on its basic CPU tier, but in 2026 users report that free Docker Spaces now require a paid plan. If it is free for the account, the `backend/Dockerfile` runs there unchanged (set the Space's port to 8000).

### Step X-04: Deploy the backend to Render

- **File:** `render.yaml` (NEW, repo root):

```text
services:
  - type: web
    name: krishimitra-api
    runtime: python
    plan: free
    rootDir: backend
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT
    healthCheckPath: /api/health
    envVars:
      - key: PYTHON_VERSION
        value: 3.12.7
      - key: APP_ENV
        value: production
      - key: ENABLE_SCHEDULER
        value: "false"
      - key: SUPABASE_URL
        sync: false
      - key: SUPABASE_SECRET_KEY
        sync: false
      - key: CORS_ORIGINS
        sync: false
      - key: CRON_SECRET
        sync: false
```

- **HUMAN TASK H-17:**
  1. Merge `v2-rebuild` into the branch Render should deploy (or point Render at `v2-rebuild`). Push to GitHub.
  2. render.com: sign up with GitHub (no card needed for the free plan at the time of writing). New, Blueprint, pick the repository; Render reads `render.yaml`.
  3. Enter the values it asks for: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CRON_SECRET` (the same long random string), `CORS_ORIGINS` (the Vercel address from X-05; use a placeholder now and correct it after X-05).
  4. In the service's Environment tab add `ENABLE_SEMANTIC_SEARCH=false` and, if push is wanted, `ENABLE_PUSH=true`.
  5. Wait for "Live". Note the address, for example `https://krishimitra-api.onrender.com`.
- **Verify:** `curl.exe -s https://<render address>/api/health` returns `"status":"healthy"` with 14 routers and the model flags you expect. `curl.exe -s https://<render address>/api/schemes/` lists schemes. The first call after a pause may take about a minute.

### Step X-05: Deploy the frontend to Vercel

- **File:** `frontend/vercel.json` (NEW):

```json
{
  "rewrites": [{ "source": "/((?!assets/|icons/|sw.js|manifest.webmanifest|favicon.svg).*)", "destination": "/index.html" }],
  "headers": [{ "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }]
}
```

- **HUMAN TASK H-17 (continued):**
  1. vercel.com: sign up with GitHub. Add New, Project, import the repository.
  2. Root Directory: `frontend`. Framework preset: Vite. Build command `npm run build`, output `dist` (defaults).
  3. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL` = the Render address (no trailing slash).
  4. Deploy. Note the address, for example `https://krishimitra.vercel.app`.
  5. Back in Render set `CORS_ORIGINS` to exactly that address (no trailing slash) and redeploy.
  6. In Supabase, Authentication, URL Configuration: set Site URL to the Vercel address and add it to Redirect URLs (needed for confirmation emails).
- **Verify:** open the Vercel address on a phone: sign in works; `/app/weather` loads (after the backend wakes); reloading on `/app/weather` does not give a 404 (the rewrite works); the browser offers "Install app"; DevTools console shows no CORS error.

### Step X-06: Scheduled jobs and keeping the project awake

- **File:** `.github/workflows/cron.yml` (NEW):

```yaml
# Wakes the backend and runs the periodic jobs. Needs two repository secrets:
#   API_BASE_URL  (for example https://krishimitra-api.onrender.com)   and   CRON_SECRET
name: cron
on:
  schedule:
    - cron: "15 */3 * * *"      # every 3 hours (UTC)
  workflow_dispatch:
jobs:
  run-jobs:
    runs-on: ubuntu-latest
    steps:
      - name: Wake the service (free hosts sleep)
        run: curl -fsS --retry 5 --retry-delay 20 --max-time 90 "${{ secrets.API_BASE_URL }}/api/health"
      - name: Weather alerts
        run: curl -fsS --max-time 300 -X POST -H "X-Cron-Secret: ${{ secrets.CRON_SECRET }}" "${{ secrets.API_BASE_URL }}/api/jobs/run/weather_alerts"
      - name: News refresh
        run: curl -fsS --max-time 300 -X POST -H "X-Cron-Secret: ${{ secrets.CRON_SECRET }}" "${{ secrets.API_BASE_URL }}/api/jobs/run/news_refresh"
      - name: Camera offline check
        run: curl -fsS --max-time 120 -X POST -H "X-Cron-Secret: ${{ secrets.CRON_SECRET }}" "${{ secrets.API_BASE_URL }}/api/jobs/run/camera_offline"
```

- **HUMAN TASK H-17 (continued):** GitHub repository, Settings, Secrets and variables, Actions: add `API_BASE_URL` (Render address, no trailing slash) and `CRON_SECRET`. Actions tab: run the workflow "cron" once by hand.
- **Why:** the hosted backend has `ENABLE_SCHEDULER=false` because a sleeping service cannot run timers. The workflow wakes it every 3 hours and runs the weather, news and camera jobs; the weekly scheme check can be run by hand from the Actions tab by adding a step or with curl. The calls also count as activity for the Supabase project.
- **Verify:** the manual run is green; its log shows three JSON results; new rows appear in `news_items`.

## 4. Demo-day configuration (public hosting is required)

| Part | Where | Reason |
|---|---|---|
| Frontend | Vercel (and the installed PWA on a phone), public HTTPS address | required: examiners open this address |
| Backend | **Render free web service** (public HTTPS address, `ENABLE_SCHEDULER=false`, cron by GitHub Actions) | required: the demo must work from the public addresses |
| Database | Supabase, public | |
| Edge detector | the laptop (or Raspberry Pi) next to the camera, posting events to the public backend URL | needs the camera; set `KM_API_URL` in `edge\.env` to the Render address |
| Emergency fallback | the laptop backend behind a Cloudflare quick tunnel | only if Render is down; needs a rebuilt frontend with `VITE_API_BASE_URL` set to the tunnel address |

**Cold start:** the free Render service sleeps after 15 minutes. 15 minutes before the slot open `<render address>/api/health` until it answers, then open the Supabase dashboard so that project is awake. The X-06 workflow keeps both active in the days before. The semantic search model may not fit in 512 MB: leave `ENABLE_SEMANTIC_SEARCH=false` on the host (TF-IDF search is used and is still correct) unless H-16 shows enough memory.

Keep a second frontend build ready for the tunnel fallback (redeploy on Vercel with `VITE_API_BASE_URL` = tunnel address).
