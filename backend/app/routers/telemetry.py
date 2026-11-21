"""Pengukuran sisi pemutar: waktu mulai putar, frekuensi buffering, bandwidth.
Dipakai untuk membandingkan 'video utuh' vs 'per langkah' (checkpoint 90%)."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..auth import current_user
from ..db import get_db

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])


class TelemetryIn(BaseModel):
    recipe_id: int | None = None
    mode: str = Field(pattern="^(per_step|full)$")
    startup_ms: float | None = None
    rebuffer_count: int | None = None
    bytes_downloaded: int | None = None


@router.post("", status_code=201)
def add(body: TelemetryIn, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("INSERT INTO telemetry (user_id, recipe_id, mode, startup_ms, rebuffer_count, bytes_downloaded)"
                 " VALUES (?,?,?,?,?,?)",
                 (user["id"], body.recipe_id, body.mode, body.startup_ms, body.rebuffer_count, body.bytes_downloaded))
    return {"ok": True}


@router.get("/summary")
def summary(user=Depends(current_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT mode, COUNT(*) n, AVG(startup_ms) startup_ms, AVG(rebuffer_count) rebuffer_count,"
        " AVG(bytes_downloaded) bytes_downloaded FROM telemetry GROUP BY mode").fetchall()
    return {r["mode"]: {k: (round(r[k], 2) if r[k] is not None else None) for k in
                        ("n", "startup_ms", "rebuffer_count", "bytes_downloaded")} for r in rows}
