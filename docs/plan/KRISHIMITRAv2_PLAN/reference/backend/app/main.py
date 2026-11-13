import importlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import MODELS_DIR, get_settings

# Routers are loaded by name. A router file that has not been built yet is skipped, so the app
# starts at every step of the build plan. Do not change this list.
ROUTER_MODULES = ["profile", "farms", "weather", "advisory", "schemes", "disease", "officer", "wildlife",
                  "notifications", "forum", "equipment", "news", "dashboard", "jobs"]
JOB_INTERVAL_MINUTES = {"weather_alerts": 180, "news_refresh": 360, "scheme_sync": 7 * 24 * 60, "camera_offline": 10}


def _optional(module_name: str):
    """Import app.<module_name>; return None only when that exact module does not exist yet."""
    full = "app." + module_name
    try:
        return importlib.import_module(full)
    except ModuleNotFoundError as e:
        if e.name != full:
            raise                      # a real missing dependency: show the error
        return None


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = None
    jobs = _optional("services.alert_jobs")
    if get_settings().ENABLE_SCHEDULER and jobs:
        from apscheduler.schedulers.background import BackgroundScheduler
        scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
        for name, minutes in JOB_INTERVAL_MINUTES.items():
            scheduler.add_job(jobs.JOBS[name], "interval", minutes=minutes, id=name, max_instances=1, coalesce=True)
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title="KrishiMitra API", description="Backend API for KrishiMitra", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,                 # auth uses the Authorization header, not cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Camera-Key", "X-Cron-Secret"],
)


@app.get("/")
def root():
    return {"message": "KrishiMitra API is running"}


@app.get("/api/health")
def health_check():
    disease = _optional("services.disease_model")
    return {"status": "healthy", "service": "KrishiMitra Backend", "version": app.version,
            "routers": LOADED_ROUTERS,
            "models": {"disease": disease.model_info()["kind"] if disease else None,
                       "rain_lstm": (MODELS_DIR / "weather" / "rain_lstm.onnx").exists(),
                       "flood_rf": (MODELS_DIR / "weather" / "flood_rf.onnx").exists(),
                       "wildlife_yolo": (MODELS_DIR / "wildlife" / "wildlife_yolov8n.onnx").exists(),
                       "semantic_search": get_settings().ENABLE_SEMANTIC_SEARCH}}


LOADED_ROUTERS = []
for _name in ROUTER_MODULES:
    _module = _optional("routers." + _name)
    if _module is None:
        print("Router not built yet, skipped:", _name)
        continue
    app.include_router(_module.router)
    LOADED_ROUTERS.append(_name)
