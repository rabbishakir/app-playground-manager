from fastapi import FastAPI
@@IMPORTS@@

app = FastAPI(title="@@APP_NAME@@", version="0.1.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/")
def root():
    return {"app": "@@APP_NAME@@", "template": "@@TEMPLATE@@", "docs": "/docs"}


for _feature in [
@@USES@@
]:
    app.include_router(_feature.router)
