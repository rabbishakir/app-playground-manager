from flasgger import Swagger


def init_app(app):
    Swagger(app, template={"info": {"title": "@@APP_NAME@@", "version": "0.1.0"}})
