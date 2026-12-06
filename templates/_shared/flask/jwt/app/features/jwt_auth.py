import os
import time
from functools import wraps

import jwt
from flask import Blueprint, g, jsonify, request

bp = Blueprint("auth", __name__)
SECRET = os.environ["JWT_SECRET"]


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        try:
            g.user = jwt.decode(header.removeprefix("Bearer "), SECRET, algorithms=["HS256"])
        except Exception:  # noqa: BLE001
            return jsonify(error="unauthorized"), 401
        return fn(*args, **kwargs)

    return wrapper


@bp.post("/api/auth/login")
def login():
    # Demo login against ADMIN_USER / ADMIN_PASSWORD from .env. Replace with your user store.
    body = request.get_json(silent=True) or {}
    if body.get("username") == os.environ["ADMIN_USER"] and body.get("password") == os.environ["ADMIN_PASSWORD"]:
        return jsonify(token=jwt.encode({"sub": body["username"], "exp": int(time.time()) + 8 * 3600}, SECRET, algorithm="HS256"))
    return jsonify(error="invalid credentials"), 401


@bp.get("/api/me")
@login_required
def me():
    return jsonify(user=g.user)


def init_app(app):
    app.register_blueprint(bp)
