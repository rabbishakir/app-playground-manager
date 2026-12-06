import os

import psycopg
from fastapi import APIRouter, HTTPException

router = APIRouter(tags=["postgresql"])


def connect():
    return psycopg.connect(os.environ["DATABASE_URL"])


@router.get("/api/db/postgres")
def check():
    try:
        with connect() as conn:
            now, db = conn.execute("select now(), current_database()").fetchone()
        return {"now": str(now), "db": db}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, str(e))
