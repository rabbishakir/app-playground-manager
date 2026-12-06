import os

import psycopg
from flask import Blueprint, jsonify

bp = Blueprint("postgresql", __name__)


@bp.get("/api/db/postgres")
def check():
    try:
        with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
            now, db = conn.execute("select now(), current_database()").fetchone()
        return jsonify(now=str(now), db=db)
    except Exception as e:  # noqa: BLE001
        return jsonify(error=str(e)), 500


def init_app(app):
    app.register_blueprint(bp)
