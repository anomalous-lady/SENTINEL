"""
Database — sync SQLAlchemy (psycopg2) + simple table creation
No asyncpg needed, works reliably in Docker
"""
from sqlalchemy import (
    create_engine, Column, String, Float, DateTime,
    Integer, Boolean, Text, JSON
)
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime, timezone
from config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    echo=(settings.APP_ENV == "development"),
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    """Create all tables - called at startup"""
    Base.metadata.create_all(bind=engine)

# ══════════════════════════════════════════════════════════
# MODELS
# ══════════════════════════════════════════════════════════

class FloodEvent(Base):
    __tablename__ = "flood_events"
    id            = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name          = Column(String(200), nullable=False)
    region        = Column(String(100))
    country       = Column(String(100))
    event_type    = Column(String(50))
    start_date    = Column(String(20))
    end_date      = Column(String(20))
    affected_area_km2     = Column(Float)
    affected_population   = Column(Integer)
    economic_loss_usd     = Column(Float)
    deaths                = Column(Integer)
    source_dataset        = Column(String(100))
    metadata_json         = Column(JSON)
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AnalysisJob(Base):
    __tablename__ = "analysis_jobs"
    id             = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    status         = Column(String(30), default="queued")
    region_name    = Column(String(200))
    model_name     = Column(String(100))
    polarization   = Column(String(20))
    confidence_threshold = Column(Float, default=0.5)
    loss_function  = Column(String(50))
    speckle_window = Column(Integer, default=5)
    overall_accuracy     = Column(Float)
    iou_score      = Column(Float)
    f1_score       = Column(Float)
    kappa          = Column(Float)
    precision      = Column(Float)
    recall         = Column(Float)
    flood_area_km2 = Column(Float)
    processing_time_seconds = Column(Float)
    geojson_result = Column(JSON)
    error_message  = Column(Text)
    celery_task_id = Column(String(200))
    created_at     = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    completed_at   = Column(DateTime)


class Alert(Base):
    __tablename__ = "alerts"
    id          = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    severity    = Column(String(20))
    title       = Column(String(300))
    description = Column(Text)
    region      = Column(String(200))
    flood_area_km2       = Column(Float)
    is_active   = Column(Boolean, default=True)
    is_acknowledged = Column(Boolean, default=False)
    created_at  = Column(DateTime, default=lambda: datetime.now(timezone.utc))
