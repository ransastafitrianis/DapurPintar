"""Endpoint kunci AES-128. Hanya pengguna yang login (JWT valid) yang bisa mengambil kunci.
URL ini yang tertulis di #EXT-X-KEY pada playlist .m3u8."""
from fastapi import APIRouter, Depends, HTTPException, Response

from ..auth import current_user
from ..db import get_db

router = APIRouter(prefix="/api/keys", tags=["keys"])


@router.get("/{recipe_id}/{step_no}")
def get_key(recipe_id: int, step_no: int, user=Depends(current_user), conn=Depends(get_db)):
    row = conn.execute(
        "SELECT s.key_hex, s.status FROM steps s WHERE s.recipe_id=? AND s.no=?", (recipe_id, step_no)
    ).fetchone()
    if not row or not row["key_hex"] or row["status"] != "ready":
        raise HTTPException(404, "Kunci tidak ditemukan.")
    return Response(content=bytes.fromhex(row["key_hex"]), media_type="application/octet-stream",
                    headers={"Cache-Control": "no-store"})
