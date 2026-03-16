from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from services.flood_data import REAL_FLOOD_EVENTS

router = APIRouter()

@router.get("/")
def list_events(region: Optional[str]=Query(None), event_type: Optional[str]=Query(None)):
    evs = REAL_FLOOD_EVENTS
    if region:      evs = [e for e in evs if e["region"] == region]
    if event_type:  evs = [e for e in evs if e["event_type"] == event_type]
    return {"events": evs, "total": len(evs)}

@router.get("/stats/summary")
def stats():
    return {
        "total_events":            len(REAL_FLOOD_EVENTS),
        "total_affected_area_km2": sum(e["affected_area_km2"] for e in REAL_FLOOD_EVENTS),
        "total_affected_population": sum(e["affected_population"] for e in REAL_FLOOD_EVENTS),
        "total_deaths":            sum(e["deaths"] for e in REAL_FLOOD_EVENTS),
        "total_economic_loss_usd": sum(e["economic_loss_usd"] for e in REAL_FLOOD_EVENTS),
        "avg_iou_score":           round(sum(e["iou_score"] for e in REAL_FLOOD_EVENTS)/len(REAL_FLOOD_EVENTS),2),
        "regions_covered":         list(set(e["region"] for e in REAL_FLOOD_EVENTS)),
        "dataset_sources":         list(set(e["source_dataset"] for e in REAL_FLOOD_EVENTS)),
    }

@router.get("/{event_id}")
def get_event(event_id: str):
    ev = next((e for e in REAL_FLOOD_EVENTS if e["id"] == event_id), None)
    if not ev: raise HTTPException(404, "Event not found")
    return ev

@router.get("/{event_id}/geojson")
def event_geojson(event_id: str):
    ev = next((e for e in REAL_FLOOD_EVENTS if e["id"] == event_id), None)
    if not ev: raise HTTPException(404, "Event not found")
    b = ev["bbox"]
    return {"type":"Feature","properties":{"id":ev["id"],"name":ev["name"],
            "affected_area_km2":ev["affected_area_km2"],"iou_score":ev["iou_score"]},
            "geometry":{"type":"Polygon","coordinates":[[
                [b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]],[b[0],b[1]]]]}}
