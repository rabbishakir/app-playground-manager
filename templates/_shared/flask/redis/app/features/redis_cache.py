import os

import redis
from flask import Blueprint, jsonify

bp = Blueprint("redis_cache", __name__)
client = redis.Redis.from_url(os.environ["REDIS_URL"])


@bp.get("/api/cache/hits")
def hits():
    try:
        return jsonify(hits=client.incr("hits"))
    except Exception as e:  # noqa: BLE001
        return jsonify(error=str(e)), 500


def init_app(app):
    app.register_blueprint(bp)
