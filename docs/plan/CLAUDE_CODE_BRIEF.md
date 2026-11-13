# KrishiMitra v2: Build Brief for Claude Code

## Your job

Build KrishiMitra v2 from the build plan in `KRISHIMITRAv2_PLAN.zip` until it is a **working, publicly hosted web demo in which every ML model is trained on real data, exported, served by the backend and used in the UI**. Track all progress in `PROGRESS.md` at the repo root, and keep it current enough that a new session (or a teammate) can resume from it alone.

**About the project.** KrishiMitra is our 4th-year B.Tech CSE group project at RSET, Kochi. It is an AI plantation intelligence, risk management and farmer services platform for Kerala farmers who grow rubber, pepper, cardamom, coffee, tea, nutmeg or coconut. It has four modules:

1. **Plantation Intelligence:** a rule-based advisory system and a scheme recommender.
2. **Weather and Risk:** an LSTM-blended forecast, Random Forest flood risk and alerts.
3. **Smart Monitoring:** YOLOv8 wildlife detection, plus a MobileNetV2 leaf-disease CNN that refers low-confidence cases to an officer.
4. **Farmer Services:** a forum with Sentence-BERT search, an equipment-rental scheduler and a news feed.

The stack is a React + Vite + Tailwind PWA, a FastAPI backend and Supabase. All models are served with ONNX Runtime. The plan has 71 numbered steps plus 5 ML packages, 66 endpoints, 14 migrations and 18 backend tests. It was written for a weaker model, so it is very explicit. Use that.

---

## 0. Start of every session

1. **Resuming?** If `PROGRESS.md` exists, this is a resumed session. Read `CLAUDE.md` and `PROGRESS.md`, then run `git status` and `git log --oneline -15`. Confirm that the last DONE step's commit exists, then continue from the first step that is not DONE. Skip the rest of this section.
2. **Unpack the plan.** Unzip `KRISHIMITRAv2_PLAN.zip` from the repo root into `docs/plan/`. If the zip has a slightly different name, use the zip I put there. Do not commit the zip itself. Ignore `KRISHIMITRAv2_FABLE_PROMPT.md`: it is the prompt that produced the plan, and its paths come from another machine. Move this brief to `docs/plan/CLAUDE_CODE_BRIEF.md` so later sessions can re-read it.
3. **Read the core of the plan.** Read these in full: `docs/plan/KRISHIMITRAv2_PLAN/INDEX.md`, `00-overview.md` and `14-roadmap-human-tasks-questions.md`. The whole plan is about 560 KB, so read every other file only when you reach its steps, and only the sections you need. `reference/` holds byte-identical copies of every code file printed in the plan, at its final repo path. Copy files from there instead of retyping them.
4. **Check the repo against the plan.** Compare the repo with "What exists today" (`00-overview.md` §2, verified on 2026-11-11). Teammates may have pushed since then. If anything differs, list the differences in `PROGRESS.md` and **ask me before overwriting a teammate's work**.
5. **Create the branch and the tracker.** Do step C-01 (create branch `v2-rebuild`). Then create `PROGRESS.md` (§4) and `CLAUDE.md` (§5) and commit them as `progress: create tracker and CLAUDE.md`.
6. **Send me every HUMAN TASK at once.** In **one message**, list every HUMAN TASK the whole build needs (H-01 to H-18, plus any keys you will need for datasets), grouped as "needed now" and "needed before step X". Include exact instructions for each, so I can do them in parallel. Then start the steps that don't depend on them. Never sit idle waiting for me.

---

## 1. Definition of done

### 1.1 Working web demo
- The frontend runs on Vercel, the backend on Render, and the database, auth, storage and realtime on Supabase, as described in `12-deployment.md`. The public URLs are recorded in `PROGRESS.md`.
- Every row of the end-to-end demo script (X-02, `11-alerts-security-testing.md` §3.4) works **on the public URLs**. There are two exceptions, both from the plan: the edge detector runs on the laptop next to the camera, and Sentence-BERT search may be shown from the laptop backend if Render's 512 MB can't hold it.
- The demo accounts (farmer, second farmer, officer, admin) and the demo data from the X-02 preparation list exist. That means farms, forum posts, equipment, a registered camera, refreshed news, and real schemes in place of the `[DEMO]` rows once I've given you the real ones.
- X-01 passes: `python -m pytest -q` reports at least 18 passed, `npm run lint` is clean and `npm run build` succeeds. `docs/TEST_CHECKLIST.md` is filled in, and `README.md` is written per X-03.

### 1.2 All ML models working
"Working" means a real model, trained on real data, exported to the exact file the plan names, loaded by the backend, shown as present in `GET /api/health`, used through the UI, and with its metrics saved in `ml/results/`.

| Package | Done when |
|---|---|
| ML-01 Disease CNN | `backend/models/disease/plantation_disease.onnx` and `labels.json` are in place, and `disease_model.model_info()` reports `plantation_onnx`. Every class in `labels.json` has a `disease_catalog` row. A clear leaf photo is diagnosed with treatment text, and a blurry one is referred to the officer queue. |
| ML-02 YOLOv8n | The 4-class `wildlife_yolov8n.onnx` and `labels.json` are in `backend/models/wildlife/` and `edge/models/`. The single-photo check finds the animal. `edge/detector.py` running on a video sends exactly one event per animal appearance and none on a no-animal video. |
| ML-03 Rain LSTM | `GET /api/weather/forecast` returns `forecast_method: "api+lstm"` with `lstm_rain_mm` per day. The metrics compare the LSTM with the persistence and climatology baselines. |
| ML-04 Flood Random Forest | `GET /api/weather/risk` returns `method: "random_forest"` with `probabilities`, and `label_source` is reported truthfully. |
| ML-05 Sentence-BERT | Semantic forum search works, and `ml/results/forum_search_eval.md` has the hit-rate table comparing Sentence-BERT with TF-IDF. |

**Hard rules for the models:**
- No mock models, random-weight models, stub classifiers or hard-coded predictions.
- No metric you did not compute in this project.
- If a model can't be finished (for example, a dataset needs my API key), mark it **BLOCKED** in `PROGRESS.md` with exactly what is needed. Never fake it.
- If a target in `09-ml-work-packages.md` is missed, record the real number and what limited it.

---

## 2. How to work

The plan's builder guardrails (`00-overview.md` §1) apply, with these adjustments.

**Following the plan**
- **The plan is the contract.** Routes, tables, columns, env var names, JSON fields, file names and the step order (`00-overview.md` §7) come from the plan. Never invent an endpoint, field or table.
- **The plan's code was tested only in a sandbox**, never against live Supabase, Open-Meteo, Render or real model files (see `14` §6). If a Verify check fails because the plan's code is wrong, make the smallest fix that keeps the contract, and log it under *Deviations* with the reason.
- **Verify every step.** Run the step's **Verify** check and read the output before you mark it DONE. Never claim a check passed unless you ran it in this session. After each backend group, pytest should report these totals: B-09 `2`, W-06 `4`, A-05 `11`, M-03 `12`, M-06 `13`, S-02 `14`, S-04 `16`, S-06 `17`, S-07 `18`.
- **Never weaken a test or a check.** That means no deleting or editing the given tests, no skips, no changed thresholds, and no `try/except` that hides errors. Extra tests may be added in new files once all steps pass.

**When something blocks you**
- **On failure:** after two honest attempts to fix it, write the plan's failure report in `PROGRESS.md`: step ID, command, full error, what you tried and files changed. Tell me, then continue with the next step that doesn't depend on the failed one.
- **On a HUMAN TASK:** tell me exactly what to do and mark it WAITING. Continue with unblocked work, and pick it up again when I confirm.
- **Long jobs** such as dataset downloads and training run in the background, with logs in `ml/results/*.log`. Keep building meanwhile.

**Repo hygiene**
- **Git:** work on branch `v2-rebuild`, with one commit per step named `<ID>: <title>`. `PROGRESS.md` is updated **in the same commit**. Push `v2-rebuild` when CI or deployment needs it. Never push to `main`, never force-push, never rewrite history, and ask me before any merge.
- **Secrets:** real values live only in `backend/.env`, `frontend/.env`, `edge/.env` and `ml/.env` (all git-ignored).
  - Never print a secret, and never put one in `PROGRESS.md`, `CLAUDE.md`, a commit or the chat.
  - When you need a key, ask me to add it to the right `.env` file, then check only that it is present.
  - The Supabase **secret** key must never reach `frontend/`.
- **Windows laptop:** the plan's commands are PowerShell. If your shell is Git Bash, translate them (for example `source .venv/Scripts/activate`). The backend virtual environment uses Python 3.12.
- **Out of scope:** E-01 to E-09 (the Expo app). Mark them SKIPPED (later phase).

**Allowed speed-ups (use them only when the condition is met)**
- If I've put `SUPABASE_DB_URL` (the Postgres connection string) in `backend/.env`, you may apply migrations 001 to 014 and the seeds yourself, with `psql` or a small psycopg script, and run the verification queries of D-02 to D-05. Otherwise, give me the exact paste order for the Supabase SQL editor.
- You may create the demo accounts and demo data with a new `backend/scripts/seed_demo.py`. It uses the Supabase admin API for accounts and the FastAPI endpoints for data, never direct table writes. Demo passwords go only in `backend/.env` as `DEMO_*` variables. Log this as an addition to the plan.
- If the GitHub, Vercel or Render CLIs are installed and logged in, you may use them for X-04 to X-06. Otherwise, give me the dashboard steps from `12-deployment.md`.
- If you have a browser tool (Playwright or similar), click through the X-02 demo script yourself on localhost and on the public URLs. Otherwise, give me the checklist to run.

---

## 3. Getting every ML model working

**Order.** Start finding datasets for ML-01 and ML-02 on day one, because the disease feature has no fallback. Train ML-03 and ML-04 as soon as W-01 is done. Run ML-05 after S-02.

**ML environment**
- Create a separate environment at `ml/.venv` with `torch` and `torchvision`, plus `ultralytics`, `onnx`, `onnxruntime`, `scikit-learn`, `skl2onnx`, `pandas` and `requests`. Use the CUDA build of torch if `nvidia-smi` works, otherwise the CPU build.
- **Never** add torch, ultralytics or tensorflow to `backend/requirements.txt`. Render's free tier has 512 MB, and the backend uses only ONNX Runtime.

**Notebook scripts.** `ml/01_*.py` to `ml/04_*.py` are written for Colab: they use `/content/` paths and `# !pip` lines. Make them runnable locally as well, through one path setting that defaults to the Colab paths. Do not change the model, features, hyperparameters, splits, thresholds or export format. On Windows, use `num_workers=0` or an `if __name__ == "__main__":` guard. Log this as a deviation.

**ML-03 Rain LSTM and ML-04 Flood Random Forest:** train both locally. The data comes from the Open-Meteo archive, which needs no key, and a CPU is enough.
- For ML-04's labels, you may draft `ml/data/flood_events.csv` (`district,start_date,end_date,severity` plus a `source` URL for every row) from documented public sources such as KSDMA, IMD and government reports.
- Train with that file **only after I confirm it** (H-09). Until then, use the rule labels and state `label_source: "rules"` plainly.

**ML-01 Disease CNN:**
- **Finding data:**
  - Use the dataset leads in `09` §ML-01, and confirm that each one really exists.
  - Check its licence allows academic use, and that "pepper" means *Piper nigrum*, not bell pepper.
  - Hugging Face and Mendeley usually download without an account. Kaggle needs my `kaggle.json`, so ask for it.
- **Preparing data:**
  - Rename the folders to the exact `disease_catalog` class keys, such as `coffee__leaf_rust`, with at least 150 images per class.
  - Record every source in `ml/DATASETS.md`.
  - Train on whichever crops reach the threshold.
- **Training:**
  - Time one epoch first. Train locally if there is a GPU, or if the CPU estimate for the full run is under about 3 hours.
  - Otherwise, build `ml/notebooks/01_disease_cnn.ipynb` and a dataset zip, and give me exact Colab steps. Then integrate the files I bring back.

**ML-02 YOLOv8n:**
- **Finding data:**
  - Collect datasets for `elephant`, `wild_boar`, `monkey` and `deer`. Roboflow Universe needs my API key in `ml/.env`; also check Open Images and LILA BC.
  - Remap them to the fixed class ids, aim for at least 400 images per class, and add 5 to 10% background images.
  - Record licences in `ml/DATASETS.md`.
- **Training:** 80 epochs at 640 px is impractical on a CPU. Train locally only if a CUDA GPU is present. Otherwise, prepare the Colab notebook and dataset zip for me.
- **Meanwhile:** wire up the stock COCO `yolov8n` fallback from M-07 (it detects elephants only) so the full alert chain can be demonstrated. Replace it with the trained 4-class model as soon as that is ready.

**ML-05 Sentence-BERT:**
- Draft the 20 forum posts and 10 differently-worded queries (H-07c) as demo content and seed them.
- Run the comparison with `ENABLE_SEMANTIC_SEARCH` set to `true` and then `false`.
- On Render, try semantic search **on** and watch the memory graph. If it goes over 512 MB, turn it off there and note that the demo shows it from the laptop backend (plan assumption A12).

**After each model:**
1. Copy the files to the plan's folder and run the package's **Verify** command from `09`.
2. Restart the backend and confirm `/api/health`.
3. Save the metrics as `ml/results/<package>_metrics.json`.
4. Update the ML table in `PROGRESS.md`, marking each target as met or missed.

Agronomy text verification (H-05) stays a human task. Flag it in `PROGRESS.md` and don't present draft treatment text as verified.

---

## 4. `PROGRESS.md` format

Use this structure, and update it in the same commit as every step:

```markdown
# KrishiMitra v2 Build Progress
_Last updated: <YYYY-MM-DD HH:MM IST> · Branch: v2-rebuild · Current step: <ID> · pytest: <n> passed_

## At a glance
| Phase | Steps | Done / total | Status |
(phases: Cleanup C, Database D, Backend core B, Frontend foundation F + P-01..P-03 + P-20, Weather W, Plantation A,
 Monitoring M, Services S, ML, Hardening X-01/X-02, Deployment X-03..X-06, Expo E)

## Next up
- Claude: <next 1-3 steps>
- Waiting on humans: <H-xx: what, needed before which step>

## Step log
(one row per step in INDEX.md, in order, including ML-01..ML-05 and E-01..E-09)
| # | Step | Title | Status | Verified by (command -> result) | Commit | Notes |
Status values: TODO · IN PROGRESS · DONE · WAITING (human) · BLOCKED · SKIPPED

## Human tasks
| ID | Task | Needed before | Status | Notes |

## ML models
| Package | Data (source, licence, images per class) | Trained where | Metrics vs target | Files in repo | Served (health flag / API check) | Status |

## Demo readiness (X-02 script, rows 1-14)
| Row | What it shows | Works locally | Works on public URL | Notes |

## Deployment
Frontend URL · Backend URL · API docs (/docs) URL · Last deploy · Env var NAMES set on each host (never values)

## Repo differences found vs plan §2
## Deviations from the plan
| Date | Step | Change | Reason |

## Failure reports
(step ID · command · full error · what was tried · files changed)

## Session log
| Date | Steps completed | Notes |
```

## 5. `CLAUDE.md`

Keep it under 40 lines. Include:
- a one-paragraph project summary;
- **"Read `PROGRESS.md` first, then `docs/plan/CLAUDE_CODE_BRIEF.md`, then the plan section for the current step"**;
- where the plan lives;
- the rules from §2 in brief (contract names, verify before DONE, never weaken tests, secrets, one commit per step with `PROGRESS.md` updated);
- the run and test commands for backend, frontend and edge.

## 6. If time runs short

Follow the demo cut-line in `14` §2. Items 1 to 8 come first, in this order: sign-in and farms, weather and risk, advisory, schemes, disease with referral, the wildlife alert chain, ML evaluation numbers, and public deployment. Only after those come the forum, equipment, news, push notifications and the admin pages.

## 7. Reporting to me

At the end of each phase, send a short summary:
- what now works;
- the pytest count;
- what is blocked;
- exactly what you need from me next.

Be candid about anything weaker than planned.

Start now with §0.
