from fastapi import APIRouter
router = APIRouter()

@router.get("/")
def list_datasets():
    return {"datasets": [
        {"name":"Sen1Floods11","description":"4,831 labeled 512×512 chips across 11 global flood events. Primary benchmark.","url":"https://github.com/cloudtostreet/Sen1Floods11","chips":4831,"area_km2":120000,"events":11,"license":"CC BY 4.0"},
        {"name":"Copernicus EMS","description":"ESA Emergency Management Service rapid mapping activations. 500+ events globally.","url":"https://emergency.copernicus.eu/mapping/list-of-activations-rapid","license":"CC BY 4.0"},
        {"name":"ISRO NRSC Flood Atlas","description":"Indian flood mapping — Kerala 2018, Assam/Bihar events. Resourcesat-2 + Sentinel-1.","url":"https://bhuvan.nrsc.gov.in/","license":"Gov of India Open Data"},
        {"name":"UNOSAT Flood Footprint","description":"UN Satellite Centre flood analysis for humanitarian response.","url":"https://unosat.org/products/","license":"CC BY-IGO 3.0"},
    ]}

@router.get("/download-instructions")
def download_instructions():
    return {
        "sen1floods11": {"command":"python ml/datasets.py --download","size_gb":4.2,"requires":"Google Earth Engine account (free)"},
        "sentinel1_raw": {"command":"python ml/datasets.py --download-sentinel1 --event harvey_2017","size_gb":2.1,"requires":"Copernicus account (free) — set COPERNICUS_USER + COPERNICUS_PASSWORD in .env"},
    }
