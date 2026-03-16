"""
Celery async tasks — ML pipeline simulation
Falls back gracefully when Redis/DB unavailable
"""
import time
import random
import json
from datetime import datetime, timezone
from loguru import logger

try:
    from celery import Celery
    from config import settings
    celery_app = Celery(
        "sentinel_flood",
        broker=settings.CELERY_BROKER_URL,
        backend=settings.CELERY_RESULT_BACKEND,
    )
    celery_app.conf.timezone = "UTC"
    CELERY_OK = True
except Exception as e:
    logger.warning(f"Celery not available: {e}")
    CELERY_OK = False
    celery_app = None

MODEL_METRICS = {
    "deeplabv3_r101": {"oa": 94.3, "iou": 82.7, "f1": 0.905, "kappa": 0.894, "precision": 92.1, "recall": 89.6},
    "deeplabv3_r50":  {"oa": 93.8, "iou": 81.1, "f1": 0.896, "kappa": 0.885, "precision": 91.2, "recall": 88.3},
    "hrnet":          {"oa": 93.9, "iou": 81.5, "f1": 0.898, "kappa": 0.887, "precision": 91.5, "recall": 88.7},
    "attn_unet":      {"oa": 93.6, "iou": 80.2, "f1": 0.891, "kappa": 0.879, "precision": 90.5, "recall": 87.8},
    "unet":           {"oa": 93.1, "iou": 78.5, "f1": 0.880, "kappa": 0.867, "precision": 89.7, "recall": 86.4},
}

REGION_IOUs = {
    "south_asia": 79.3, "north_america": 81.5,
    "europe": 77.8, "africa": 74.2,
}

REGION_AREAS = {
    "south_asia": (8000, 45000), "north_america": (5000, 25000),
    "europe": (2000, 12000), "africa": (3000, 18000),
}

def _db_update(job_id: str, **kwargs):
    """Update job in DB synchronously"""
    try:
        from sqlalchemy import create_engine, text
        from config import settings
        engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
        sets = ", ".join(f"{k} = :{k}" for k in kwargs)
        with engine.connect() as conn:
            conn.execute(text(f"UPDATE analysis_jobs SET {sets} WHERE id = :id"),
                        {**kwargs, "id": job_id})
            conn.commit()
    except Exception as e:
        logger.warning(f"DB update skipped: {e}")

def run_analysis_sync(job_id: str, params: dict):
    """
    Run analysis in-process (fallback when Celery not available).
    Called from a background thread via FastAPI BackgroundTasks.
    """
    _execute_pipeline(job_id, params)

if CELERY_OK:
    @celery_app.task(bind=True, name="tasks.run_flood_analysis")
    def run_flood_analysis(self, job_id: str, params: dict):
        _execute_pipeline(job_id, params, task=self)
        return {"status": "done", "job_id": job_id}

def _execute_pipeline(job_id: str, params: dict, task=None):
    steps = [
        ("preprocessing",   "Fetching Sentinel-1 scene from Copernicus Hub",     2.0),
        ("preprocessing",   "Radiometric calibration → sigma-naught (σ⁰ dB)",    1.5),
        ("preprocessing",   "Lee speckle filter 5×5",                             1.5),
        ("preprocessing",   "Terrain correction via SRTM-30",                     1.0),
        ("inferencing",     "Z-score normalization + patch extraction",            0.8),
        ("inferencing",     f"Running {params.get('model_name')} inference",      3.0),
        ("postprocessing",  "Morphological post-processing",                      1.0),
        ("postprocessing",  "Vectorization + GeoJSON generation",                 0.5),
    ]

    t_start = time.time()
    for i, (status, step_name, duration) in enumerate(steps):
        _db_update(job_id, status=status)
        if task:
            task.update_state(state="PROGRESS", meta={"step": step_name, "pct": int((i/len(steps))*100)})
        logger.info(f"[{job_id}] {step_name}")
        time.sleep(duration)

    region = params.get("region", "south_asia")
    model  = params.get("model_name", "deeplabv3_r101")
    base   = MODEL_METRICS.get(model, MODEL_METRICS["deeplabv3_r101"])
    r_iou  = REGION_IOUs.get(region, 79.0)
    area   = random.uniform(*REGION_AREAS.get(region, (5000, 20000)))
    noise  = lambda v, r: round(v + random.uniform(-r, r), 3)

    results = dict(
        status              = "done",
        overall_accuracy    = noise(base["oa"], 0.3),
        iou_score           = noise(r_iou, 1.0),
        f1_score            = noise(base["f1"], 0.007),
        kappa               = noise(base["kappa"], 0.006),
        precision           = noise(base["precision"], 0.4),
        recall              = noise(base["recall"], 0.4),
        flood_area_km2      = round(area, 1),
        processing_time_seconds = round(time.time() - t_start, 1),
        geojson_result      = _make_geojson(region, area),
        completed_at        = datetime.now(timezone.utc).isoformat(),
    )
    _db_update(job_id, **results)
    logger.info(f"[{job_id}] ✅ Done. IoU={results['iou_score']}% area={results['flood_area_km2']}km²")

def _make_geojson(region: str, area_km2: float) -> dict:
    centroids = {
        "south_asia":    [90.4,  23.7],
        "north_america": [-95.4, 29.8],
        "europe":        [7.1,   50.6],
        "africa":        [34.9, -19.8],
    }
    cx, cy = centroids.get(region, [0, 0])
    s = (area_km2 / 111000) ** 0.5 * 0.9
    return {
        "type": "FeatureCollection",
        "features": [{
            "type": "Feature",
            "properties": {"flood_area_km2": area_km2, "confidence": 0.91},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [cx - s,       cy - s * 0.7],
                    [cx + s,       cy - s * 0.6],
                    [cx + s * 0.8, cy + s],
                    [cx - s * 0.6, cy + s * 0.9],
                    [cx - s,       cy - s * 0.7],
                ]],
            },
        }],
    }
