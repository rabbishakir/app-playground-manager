import os

from flask import Blueprint, jsonify
from pymongo import MongoClient

bp = Blueprint("mongodb", __name__)
client = MongoClient(os.environ["MONGODB_URL"], serverSelectionTimeoutMS=3000)


@bp.get("/api/db/mongo")
def check():
    try:
        return jsonify(ok=client.admin.command("ping")["ok"] == 1)
    except Exception as e:  # noqa: BLE001
        return jsonify(error=str(e)), 500


def init_app(app):
    app.register_blueprint(bp)
