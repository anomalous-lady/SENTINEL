from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db, Alert
from datetime import datetime, timezone
import uuid

router = APIRouter()

SEED_ALERTS = [
    {"severity":"CRITICAL","title":"Active Monsoon Flooding","description":"Brahmaputra basin flooding expanding — 28,000 km² inundated. 2.1M people at risk. Sentinel-1A pass in 4h.","region":"South Asia","flood_area_km2":28000},
    {"severity":"HIGH",    "title":"West Africa Pluvial Event","description":"Rapid inundation expanding in Niger delta region. SAR analysis triggered.","region":"West Africa","flood_area_km2":15000},
    {"severity":"MEDIUM",  "title":"North Sea Coastal Warning","description":"Storm surge forecast along Netherlands and UK coasts. Pre-emptive monitoring activated.","region":"Northwest Europe","flood_area_km2":3200},
    {"severity":"LOW",     "title":"Routine Monitoring — Houston","description":"Harvey anniversary monitoring. No anomalous backscatter detected.","region":"North America","flood_area_km2":800},
]

def seed_alerts(db: Session):
    if db.query(Alert).count() == 0:
        for a in SEED_ALERTS:
            db.add(Alert(id=str(uuid.uuid4()), **a,
                         created_at=datetime.now(timezone.utc)))
        db.commit()

@router.get("/")
def list_alerts(db: Session = Depends(get_db)):
    seed_alerts(db)
    alerts = db.query(Alert).filter(Alert.is_active == True).order_by(Alert.created_at.desc()).all()
    return {
        "alerts": [{"id": str(a.id), "severity": a.severity, "title": a.title,
                    "description": a.description, "region": a.region,
                    "area_km2": a.flood_area_km2, "is_acknowledged": a.is_acknowledged,
                    "created_at": str(a.created_at)} for a in alerts],
        "total": len(alerts),
    }

@router.post("/{alert_id}/acknowledge")
def ack(alert_id: str, db: Session = Depends(get_db)):
    a = db.query(Alert).filter(Alert.id == alert_id).first()
    if a:
        a.is_acknowledged = True; db.commit()
    return {"acknowledged": True}
