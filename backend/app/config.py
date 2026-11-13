from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BACKEND_DIR / "models"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(BACKEND_DIR / ".env"), extra="ignore")

    SUPABASE_URL: str
    SUPABASE_SECRET_KEY: str
    APP_ENV: str = "development"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    MAX_UPLOAD_MB: int = 5
    DISEASE_CONFIDENCE_THRESHOLD: float = 0.70
    DISEASE_MARGIN_THRESHOLD: float = 0.15
    WILDLIFE_CONFIDENCE_THRESHOLD: float = 0.50
    WILDLIFE_DEDUPE_SECONDS: int = 300
    CAMERA_OFFLINE_MINUTES: int = 15
    WEATHER_CACHE_MINUTES: int = 60
    WEATHER_USER_AGENT: str = "KrishiMitra/1.0 student-project"
    CRON_SECRET: str = ""
    ENABLE_SCHEDULER: bool = True
    ENABLE_SEMANTIC_SEARCH: bool = True
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    ENABLE_PUSH: bool = False
    NTFY_BASE_URL: str = "https://ntfy.sh"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
