import os

import redis
from fastapi import APIRouter, HTTPException

router = APIRouter(tags=["redis"])
client = redis.Redis.from_url(os.environ["REDIS_URL"])


@router.get("/api/cache/hits")
def hits():
    try:
        return {"hits": client.incr("hits")}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, str(e))
