import os
import sqlite3
from datetime import datetime, timezone

from fastapi import APIRouter

router = APIRouter(tags=["sqlite"])
PATH = os.environ.get("SQLITE_PATH", "./data/app.db")


def connect():
    os.makedirs(os.path.dirname(PATH) or ".", exist_ok=True)
    conn = sqlite3.connect(PATH)
    conn.execute("create table if not exists visits (id integer primary key autoincrement, at text not null)")
    return conn


@router.get("/api/db/sqlite")
def visits():
    with connect() as conn:
        conn.execute("insert into visits (at) values (?)", (datetime.now(timezone.utc).isoformat(),))
        (count,) = conn.execute("select count(*) from visits").fetchone()
    return {"visits": count}
