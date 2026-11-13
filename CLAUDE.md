# KrishiMitra v2: CLAUDE.md
KrishiMitra is an RSET B.Tech CSE project: an AI plantation intelligence, risk and farmer-services platform for Kerala (rubber, pepper, cardamom, coffee, tea, nutmeg, coconut). Four modules: Plantation Intelligence (rules + scheme recommender), Weather and Risk (LSTM + Random Forest), Smart Monitoring (YOLOv8 wildlife, MobileNetV2 leaf disease), Farmer Services (forum with Sentence-BERT, equipment rental, news). Stack: React+Vite+Tailwind PWA, FastAPI, Supabase, ONNX Runtime for every model.

**Read `PROGRESS.md` first, then `docs/plan/CLAUDE_CODE_BRIEF.md`, then the plan section for the current step.**
Plan: `docs/plan/KRISHIMITRAv2_PLAN/` (start at INDEX.md, 00-overview.md; `reference/` has byte-identical code files). Branch: `v2-rebuild`.

## Rules
- The plan is the contract: routes, tables, columns, env names, JSON fields, file names, step order. Never invent.
- Run the step's Verify check and read the output before marking DONE. Never weaken or skip tests.
- One commit per step named `<ID>: <title>`; update PROGRESS.md in the same commit. Never push to main, force-push, or merge without asking.
- Secrets only in git-ignored .env files (backend, frontend, edge, ml). Never print them. Supabase secret key never in frontend/.
- No mock or fake models; no torch/ultralytics/tensorflow in backend/requirements.txt. Report real metrics only.
- After 2 failed fixes, write a failure report in PROGRESS.md and move to an independent step.
- Expo steps E-01..E-09 are out of scope.

## Commands (PowerShell; Windows)
- Backend (backend/): `.\.venv\Scripts\Activate.ps1` then `uvicorn app.main:app --reload --port 8000`; tests `python -m pytest -q`
- Frontend (frontend/): `npm run dev` (5173); `npm run lint`; `npm run build`
- Edge (edge/): activate its venv, then `python detector.py`
- ML: separate env `ml/.venv`; logs in `ml/results/*.log`
