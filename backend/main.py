"""
SENTINEL-FLOOD — FastAPI Backend v4.7.2
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from contextlib import asynccontextmanager
from loguru import logger

from config import settings
from database import init_db
from routers import analysis, events, ai_assistant, auth, alerts, datasets

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🛰️  SENTINEL-FLOOD backend starting...")
    try:
        init_db()
        logger.info("✅  Database tables ready")
    except Exception as e:
        logger.warning(f"DB init skipped (no DB yet?): {e}")
    yield
    logger.info("⛔  SENTINEL-FLOOD shutting down")

app = FastAPI(
    title="SENTINEL-FLOOD API",
    description="Real-time SAR flood detection — DeepLabv3+ ResNet101",
    version="4.7.2",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tightened per env in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router,         prefix="/api/auth",     tags=["Auth"])
app.include_router(analysis.router,     prefix="/api/analysis", tags=["Analysis"])
app.include_router(events.router,       prefix="/api/events",   tags=["Flood Events"])
app.include_router(ai_assistant.router, prefix="/api/ai",       tags=["AI Assistant"])
app.include_router(alerts.router,       prefix="/api/alerts",   tags=["Alerts"])
app.include_router(datasets.router,     prefix="/api/datasets", tags=["Datasets"])

@app.get("/health", tags=["System"])
async def health():
    return {
        "status": "operational",
        "version": "4.7.2",
        "model": "DeepLabv3+ ResNet101",
        "coverage": "120,000 km²",
    }

@app.get("/", tags=["System"])
async def root():
    return {"message": "SENTINEL-FLOOD API — visit /docs for interactive API"}
