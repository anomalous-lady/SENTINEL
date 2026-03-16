from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from passlib.context import CryptContext
from jose import jwt
from datetime import datetime, timedelta
from config import settings

router = APIRouter()
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")

USERS = {
    "admin":   {"password": pwd.hash("sentinel2024"), "role": "admin"},
    "analyst": {"password": pwd.hash("flood123"),    "role": "analyst"},
    "demo":    {"password": pwd.hash("demo"),         "role": "viewer"},
}

class LoginRequest(BaseModel):
    username: str
    password: str

@router.post("/login")
def login(req: LoginRequest):
    u = USERS.get(req.username)
    if not u or not pwd.verify(req.password, u["password"]):
        raise HTTPException(401, "Invalid credentials")
    token = jwt.encode(
        {"sub": req.username, "role": u["role"],
         "exp": datetime.utcnow() + timedelta(hours=24)},
        settings.SECRET_KEY, algorithm="HS256"
    )
    return {"access_token": token, "token_type": "bearer",
            "username": req.username, "role": u["role"]}

@router.get("/me")
def me():
    return {"username": "admin", "role": "admin", "system": "SENTINEL-FLOOD v4.7.2"}
