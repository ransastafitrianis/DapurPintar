"""Konfigurasi dari environment / file .env (tanpa dependensi tambahan)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv():
    f = BASE_DIR / ".env"
    if not f.exists():
        return
    for line in f.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


_load_dotenv()


def _path(p: str) -> Path:
    p = Path(p)
    return p if p.is_absolute() else (BASE_DIR / p).resolve()


JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-ganti-di-produksi")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

STORAGE_DIR = _path(os.getenv("STORAGE_DIR", "./storage"))
MEDIA_DIR = STORAGE_DIR / "media"
UPLOAD_DIR = STORAGE_DIR / "uploads"
TMP_DIR = STORAGE_DIR / "tmp"
DB_PATH = STORAGE_DIR / "dapurpintar.db"

LADDER = [int(x) for x in os.getenv("LADDER", "240,360,480").split(",") if x.strip()]
SEGMENT_SECONDS = int(os.getenv("SEGMENT_SECONDS", "4"))

MEDIA_URL = os.getenv("MEDIA_URL", "/media").rstrip("/")
KEY_URL_BASE = os.getenv("KEY_URL_BASE", "/api/keys").rstrip("/")

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "500")) * 1024 * 1024

for d in (STORAGE_DIR, MEDIA_DIR, UPLOAD_DIR, TMP_DIR):
    d.mkdir(parents=True, exist_ok=True)
