import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config
from .db import init_db
from .routers import auth_routes, keys, recipes, telemetry

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(title="DapurPintar API", version="1.0.0",
              description="Backend tutorial memasak berbasis video: HLS adaptif, enkripsi AES-128, watermark.")

app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["*"],
                   allow_headers=["*"], expose_headers=["Content-Length"])


@app.on_event("startup")
def _startup():
    init_db()


@app.get("/api/health")
def health():
    return {"status": "ok"}


app.include_router(auth_routes.router)
app.include_router(recipes.router)
app.include_router(keys.router)
app.include_router(telemetry.router)

# Segmen & playlist HLS. Untuk pengembangan dilayani langsung oleh FastAPI;
# untuk simulasi CDN, layani folder yang sama lewat Nginx (lihat nginx/nginx.conf).
# Segmen sudah terenkripsi AES-128, kuncinya hanya lewat /api/keys (butuh JWT).
app.mount(config.MEDIA_URL, StaticFiles(directory=config.MEDIA_DIR), name="media")
