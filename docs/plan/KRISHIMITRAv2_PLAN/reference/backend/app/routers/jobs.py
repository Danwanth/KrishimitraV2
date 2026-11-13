import secrets

from fastapi import APIRouter, Header, HTTPException

from ..config import get_settings
from ..services.alert_jobs import JOBS

router = APIRouter(prefix="/api/jobs", tags=["Jobs"])


@router.post("/run/{job_name}")
def run_job(job_name: str, x_cron_secret: str | None = Header(default=None)):
    """Called by an external scheduler (cron-job.org or GitHub Actions) because free hosts sleep."""
    expected = get_settings().CRON_SECRET
    if not expected or not x_cron_secret or not secrets.compare_digest(x_cron_secret, expected):
        raise HTTPException(status_code=401, detail="Invalid cron secret")
    if job_name not in JOBS:
        raise HTTPException(status_code=404, detail="Unknown job. Use one of: " + ", ".join(JOBS))
    return {"success": True, "job": job_name, "result": JOBS[job_name]()}
