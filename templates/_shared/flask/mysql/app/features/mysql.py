import os

import pymysql
from flask import Blueprint, jsonify

bp = Blueprint("mysql", __name__)


@bp.get("/api/db/mysql")
def check():
    try:
        conn = pymysql.connect(
            host=os.environ["MYSQL_HOST"], port=int(os.environ["MYSQL_PORT"]), user=os.environ["MYSQL_USER"],
            password=os.environ["MYSQL_PASSWORD"], database=os.environ["MYSQL_DATABASE"], cursorclass=pymysql.cursors.DictCursor,
        )
        with conn, conn.cursor() as cur:
            cur.execute("select now() as now, database() as db")
            row = cur.fetchone()
        return jsonify(now=str(row["now"]), db=row["db"])
    except Exception as e:  # noqa: BLE001
        return jsonify(error=str(e)), 500


def init_app(app):
    app.register_blueprint(bp)
