from flask import Flask, jsonify
@@IMPORTS@@

FEATURES = [
@@USES@@
]


def create_app():
    app = Flask(__name__)

    @app.get("/health")
    def health():
        """Health check
        ---
        responses:
          200:
            description: ok
        """
        return jsonify(status="ok")

    @app.get("/")
    def root():
        return jsonify(app="@@APP_NAME@@", template="@@TEMPLATE@@", features=[f.__name__.split(".")[-1] for f in FEATURES])

    for feature in FEATURES:
        feature.init_app(app)
    return app
