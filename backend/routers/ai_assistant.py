"""
/api/ai — Gemini-powered flood analysis assistant (ARIA)
Uses Google Gemini 1.5 Flash — free tier available at aistudio.google.com
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from config import settings
from services.flood_data import REAL_FLOOD_EVENTS

router = APIRouter()

SYSTEM_PROMPT = """You are ARIA (Advanced Remote-sensing Intelligence Assistant), the AI core of the SENTINEL-FLOOD platform — a production SAR flood detection system used by disaster response agencies worldwide.

You have deep expertise in:
- Sentinel-1 C-band SAR imagery, dual polarization (VV+VH)
- Deep learning segmentation: DeepLabv3+, U-Net, HRNet, Attention U-Net
- SAR preprocessing: radiometric calibration, Lee speckle filtering, terrain correction
- Flood hydrology and disaster management
- Sen1Floods11 benchmark (4,831 chips, 120,000 km², 11 global flood events)

SENTINEL-FLOOD system performance:
- Best model: DeepLabv3+ ResNet101 — 94.3% accuracy, 82.7% IoU, F1=0.905
- Processing time: ~15 min per 250×250km Sentinel-1 tile

Real flood events in database:
- Hurricane Harvey 2017 (Houston TX) — 22,000 km², $125B damage
- Brahmaputra Floods 2020 (Bangladesh/India) — 35,000 km²
- Cyclone Idai 2019 (Mozambique) — 3,000 km², 1,302 deaths
- Western European Floods 2021 (Germany/Belgium) — $46B damage
- Kerala Floods 2018 (India) — 14,000 km², worst in 100 years
- Pakistan Mega-Floods 2022 — 160,000 km², 33M affected (largest recorded)
- Nigeria Floods 2022 — 12,000 km², 1.4M displaced

Be precise, technical, and actionable. Keep responses concise and focused."""


def _get_gemini_client():
    """Initialize Gemini client"""
    try:
        import google.generativeai as genai
        genai.configure(api_key=settings.GEMINI_API_KEY)
        return genai.GenerativeModel(
            model_name="gemini-1.5-flash",
            system_instruction=SYSTEM_PROMPT,
        )
    except ImportError:
        raise HTTPException(503, "google-generativeai not installed — rebuild Docker image")


class ChatMsg(BaseModel):
    role: str      # "user" or "assistant" (we map to Gemini's "model")
    content: str

class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMsg]] = []
    context: Optional[dict] = None


@router.post("/chat")
def chat(req: ChatRequest):
    if not settings.GEMINI_API_KEY:
        return {
            "response": (
                "⚠️ **ARIA not configured** — add `GEMINI_API_KEY=AIza...` to your `.env` file.\n\n"
                "**Get a free key in 30 seconds:**\n"
                "1. Go to **aistudio.google.com/app/apikey**\n"
                "2. Click **Create API Key**\n"
                "3. Copy the key (starts with `AIza`)\n"
                "4. Add to `.env`: `GEMINI_API_KEY=AIzaSy...`\n"
                "5. Run `docker-compose restart backend worker`\n\n"
                "The free tier gives you **15 requests/min, 1M tokens/day** — more than enough."
            ),
            "suggested_actions": ["View Models", "View Datasets"]
        }

    try:
        model = _get_gemini_client()

        # Build Gemini chat history
        # Gemini uses "user" / "model" roles (not "assistant")
        gemini_history = []
        for m in (req.history or []):
            gemini_history.append({
                "role": "user" if m.role == "user" else "model",
                "parts": [m.content]
            })

        # Inject dashboard context into the user message
        user_content = req.message
        if req.context:
            ctx = "\n".join(f"- {k}: {v}" for k, v in req.context.items() if v)
            user_content = f"[Current dashboard context:\n{ctx}]\n\nQuestion: {req.message}"

        # Start chat with history, send new message
        chat_session = model.start_chat(history=gemini_history)
        response = chat_session.send_message(user_content)
        reply = response.text

        # Suggest UI actions based on content
        actions = []
        if any(w in reply.lower() for w in ["analyz", "process", "run inference"]):
            actions.append("Run Analysis")
        if any(w in reply.lower() for w in ["export", "geojson", "download", "shapefile"]):
            actions.append("Export Results")
        if any(w in reply.lower() for w in ["historical", "past event", "harvey", "kerala", "pakistan"]):
            actions.append("View Events")
        if any(w in reply.lower() for w in ["model", "architecture", "deeplabv3", "u-net"]):
            actions.append("View Models")

        return {"response": reply, "suggested_actions": actions or None}

    except Exception as e:
        error_msg = str(e)
        if "API_KEY_INVALID" in error_msg or "invalid" in error_msg.lower():
            return {"response": "❌ Invalid Gemini API key. Check your key at aistudio.google.com/app/apikey", "suggested_actions": None}
        if "quota" in error_msg.lower():
            return {"response": "⚠️ Gemini free tier quota exceeded. Wait a minute and try again.", "suggested_actions": None}
        raise HTTPException(500, f"Gemini API error: {error_msg}")


@router.post("/analyze-event")
def analyze_event(event_id: str):
    """Get AI analysis of a specific historical flood event"""
    ev = next((e for e in REAL_FLOOD_EVENTS if e["id"] == event_id), None)
    if not ev:
        raise HTTPException(404, "Event not found")

    if not settings.GEMINI_API_KEY:
        return {
            "event_id": event_id,
            "analysis": f"Add GEMINI_API_KEY to .env to get AI analysis of {ev['name']}.\nGet a free key at: aistudio.google.com/app/apikey"
        }

    try:
        import google.generativeai as genai
        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel("gemini-1.5-flash")

        prompt = (
            f"You are a disaster response expert. Analyze this flood event:\n\n"
            f"Event: {ev['name']}\n"
            f"Type: {ev['event_type']}\n"
            f"Period: {ev['start_date']} to {ev['end_date']}\n"
            f"Flooded area: {ev['affected_area_km2']:,} km²\n"
            f"Population affected: {ev['affected_population']:,}\n"
            f"Deaths: {ev['deaths']}\n"
            f"Economic loss: ${ev['economic_loss_usd']:,.0f}\n"
            f"SAR model IoU: {ev['iou_score']}%\n"
            f"Key SAR challenges: {', '.join(ev['key_challenges'])}\n\n"
            f"Provide: (1) Severity assessment, (2) SAR detection analysis — why did it achieve {ev['iou_score']}% IoU, "
            f"(3) Response recommendations. Keep to 3 short paragraphs."
        )

        response = model.generate_content(prompt)
        return {"event_id": event_id, "analysis": response.text}

    except Exception as e:
        raise HTTPException(500, f"Gemini error: {str(e)}")


@router.get("/status")
def ai_status():
    """Check if AI is configured and working"""
    if not settings.GEMINI_API_KEY:
        return {
            "configured": False,
            "model": "gemini-1.5-flash",
            "message": "Add GEMINI_API_KEY to .env — free at aistudio.google.com/app/apikey"
        }
    try:
        import google.generativeai as genai
        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel("gemini-1.5-flash")
        resp = model.generate_content("Reply with just: OK")
        return {"configured": True, "model": "gemini-1.5-flash", "test": resp.text.strip()}
    except Exception as e:
        return {"configured": False, "model": "gemini-1.5-flash", "error": str(e)}
