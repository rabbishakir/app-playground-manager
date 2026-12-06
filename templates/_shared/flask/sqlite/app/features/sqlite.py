import os
import sqlite3
from datetime import datetime, timezone

from flask import Blueprint, jsonify

bp = Blueprint("sqlite", __name__)
PATH = os.environ.get("SQLITE_PATH", "./data/app.db")


@bp.get("/api/db/sqlite")
def visits():
    os.makedirs(os.path.dirname(PATH) or ".", exist_ok=True)
    with sqlite3.connect(PATH) as conn:
        conn.execute("create table if not exists visits (id integer primary key autoincrement, at text not null)")
        conn.execute("insert into visits (at) values (?)", (datetime.now(timezone.utc).isoformat(),))
        (count,) = conn.execute("select count(*) from visits").fetchone()
    return jsonify(visits=count)


def init_app(app):
    app.register_blueprint(bp)
