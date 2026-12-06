import os

from fastapi import APIRouter, HTTPException
from pymongo import MongoClient

router = APIRouter(tags=["mongodb"])
client = MongoClient(os.environ["MONGODB_URL"], serverSelectionTimeoutMS=3000)


@router.get("/api/db/mongo")
def check():
    try:
        return {"ok": client.admin.command("ping")["ok"] == 1}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, str(e))
