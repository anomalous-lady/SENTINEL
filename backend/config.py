from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    APP_ENV: str = "development"
    SECRET_KEY: str = "sentinel-flood-dev-secret-change-in-production"
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://frontend:5173",
    ]

    DATABASE_URL: str = "postgresql://sentinel:sentinel_pass@db:5432/sentinel_flood"
    REDIS_URL: str = "redis://redis:6379/0"
    CELERY_BROKER_URL: str = "redis://redis:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://redis:6379/1"

    COPERNICUS_USER: str = ""
    COPERNICUS_PASSWORD: str = ""

    # Google Gemini API key
    # Get free at: https://aistudio.google.com/app/apikey
    GEMINI_API_KEY: str = ""

    MODEL_WEIGHTS_PATH: str = "./ml/weights/deeplabv3_resnet101_best.pth"
    USE_LOCAL_STORAGE: bool = True
    LOCAL_STORAGE_PATH: str = "./data/tiles"
    FLOOD_AREA_ALERT_KM2: float = 100.0

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
