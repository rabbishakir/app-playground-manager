import os

import pymysql
from fastapi import APIRouter, HTTPException

router = APIRouter(tags=["mysql"])


def connect():
    return pymysql.connect(
        host=os.environ["MYSQL_HOST"], port=int(os.environ["MYSQL_PORT"]),
        user=os.environ["MYSQL_USER"], password=os.environ["MYSQL_PASSWORD"],
        database=os.environ["MYSQL_DATABASE"], cursorclass=pymysql.cursors.DictCursor,
    )


@router.get("/api/db/mysql")
def check():
    try:
        with connect() as conn, conn.cursor() as cur:
            cur.execute("select now() as now, database() as db")
            row = cur.fetchone()
        return {"now": str(row["now"]), "db": row["db"]}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, str(e))
