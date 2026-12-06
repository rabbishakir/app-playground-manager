import os
import time

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

router = APIRouter(tags=["auth"])
bearer = HTTPBearer(auto_error=False)
SECRET = os.environ["JWT_SECRET"]


class Login(BaseModel):
    username: str
    password: str


def require_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer)):
    try:
        return jwt.decode(cred.credentials, SECRET, algorithms=["HS256"])
    except Exception:  # noqa: BLE001
        raise HTTPException(401, "unauthorized")


@router.post("/api/auth/login")
def login(body: Login):
    # Demo login against ADMIN_USER / ADMIN_PASSWORD from .env. Replace with your user store.
    if body.username == os.environ["ADMIN_USER"] and body.password == os.environ["ADMIN_PASSWORD"]:
        return {"token": jwt.encode({"sub": body.username, "exp": int(time.time()) + 8 * 3600}, SECRET, algorithm="HS256")}
    raise HTTPException(401, "invalid credentials")


@router.get("/api/me")
def me(user: dict = Depends(require_user)):
    return {"user": user}
