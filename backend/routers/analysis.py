"""
/api/analysis — Flood analysis pipeline
"""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
import uuid, threading
from datetime import datetime, timezone

from database import get_db, AnalysisJob

router = APIRouter()

class AnalysisRequest(BaseModel):
    region: str = "south_asia"
    model_name: str = "deeplabv3_r101"
    polarization: str = "VV+VH"
    confidence_threshold: float = 0.5
    loss_function: str = "focal"
    speckle_window: int = 5
    bbox: Optional[list] = None

@router.post("/start")
def start_analysis(req: AnalysisRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    job_id = str(uuid.uuid4())
    job = AnalysisJob(
        id=job_id, status="queued",
        region_name=req.region, model_name=req.model_name,
        polarization=req.polarization, confidence_threshold=req.confidence_threshold,
        loss_function=req.loss_function, speckle_window=req.speckle_window,
        created_at=datetime.now(timezone.utc),
    )
    db.add(job); db.commit()

    # Try Celery, fall back to thread
    try:
        from tasks import run_flood_analysis, CELERY_OK
        if CELERY_OK:
            task = run_flood_analysis.delay(job_id, req.dict())
            job.celery_task_id = task.id; db.commit()
        else:
            raise RuntimeError("Celery not available")
    except Exception:
        from tasks import run_analysis_sync
        t = threading.Thread(target=run_analysis_sync, args=(job_id, req.dict()), daemon=True)
        t.start()

    return {"job_id": job_id, "status": "queued",
            "message": f"Analysis queued for {req.region}",
            "estimated_time_seconds": 15}

@router.get("/status/{job_id}")
def get_status(job_id: str, db: Session = Depends(get_db)):
    job = db.query(AnalysisJob).filter(AnalysisJob.id == job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    out = {"job_id": job_id, "status": job.status,
           "region": job.region_name, "model": job.model_name,
           "created_at": str(job.created_at)}
    if job.status == "done":
        out["results"] = {
            "overall_accuracy": job.overall_accuracy,
            "iou_score": job.iou_score, "f1_score": job.f1_score,
            "kappa": job.kappa, "precision": job.precision,
            "recall": job.recall, "flood_area_km2": job.flood_area_km2,
            "processing_time_seconds": job.processing_time_seconds,
            "geojson": job.geojson_result,
        }
    if job.status == "failed":
        out["error"] = job.error_message
    return out

@router.get("/jobs")
def list_jobs(db: Session = Depends(get_db)):
    jobs = db.query(AnalysisJob).order_by(AnalysisJob.created_at.desc()).limit(20).all()
    return {"jobs": [{"id": j.id, "status": j.status, "region": j.region_name,
                      "model": j.model_name, "created_at": str(j.created_at),
                      "flood_area_km2": j.flood_area_km2} for j in jobs]}

@router.get("/metrics/summary")
def metrics_summary():
    return {
        "models": [
            {"name":"DeepLabv3+ ResNet101","key":"deeplabv3_r101","oa":94.3,"iou":82.7,"f1":0.905,"kappa":0.894,"precision":92.1,"recall":89.6,"params_m":58.2,"gflops":276.1,"inference_ms":89,"training_h":31},
            {"name":"HRNet","key":"hrnet","oa":93.9,"iou":81.5,"f1":0.898,"kappa":0.887,"precision":91.5,"recall":88.7,"params_m":65.9,"gflops":291.5,"inference_ms":95,"training_h":34},
            {"name":"DeepLabv3+ ResNet50","key":"deeplabv3_r50","oa":93.8,"iou":81.1,"f1":0.896,"kappa":0.885,"precision":91.2,"recall":88.3,"params_m":39.8,"gflops":198.4,"inference_ms":68,"training_h":24},
            {"name":"Attention U-Net","key":"attn_unet","oa":93.6,"iou":80.2,"f1":0.891,"kappa":0.879,"precision":90.5,"recall":87.8,"params_m":32.8,"gflops":163.7,"inference_ms":52,"training_h":22},
            {"name":"U-Net","key":"unet","oa":93.1,"iou":78.5,"f1":0.880,"kappa":0.867,"precision":89.7,"recall":86.4,"params_m":31.0,"gflops":152.3,"inference_ms":47,"training_h":18},
            {"name":"Random Forest","key":"random_forest","oa":89.5,"iou":61.7,"f1":0.763,"kappa":0.741,"precision":78.4,"recall":73.2,"params_m":None,"gflops":None,"inference_ms":12,"training_h":2},
            {"name":"Otsu Threshold","key":"otsu","oa":86.2,"iou":52.4,"f1":0.687,"kappa":0.658,"precision":71.3,"recall":65.8,"params_m":None,"gflops":None,"inference_ms":1,"training_h":0},
        ],
        "cross_regional": [
            {"region":"South Asia (Monsoon)","iou":79.3,"f1":0.884},
            {"region":"North America (Riverine)","iou":81.5,"f1":0.898},
            {"region":"Europe (Coastal)","iou":77.8,"f1":0.875},
            {"region":"Africa (Pluvial)","iou":74.2,"f1":0.852},
        ],
    }
