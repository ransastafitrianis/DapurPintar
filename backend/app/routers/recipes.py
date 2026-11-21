import json
import re
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile

from .. import config
from ..auth import current_user, require_creator, user_code
from ..db import get_db
from ..media import ffmpeg_tools as ff
from ..media.pipeline import process_recipe

router = APIRouter(prefix="/api/recipes", tags=["recipes"])


# ---------- helper ----------
def parse_time(v) -> float:
    """Terima angka detik, '75', '1:15', atau '0:01:15'."""
    if isinstance(v, (int, float)):
        return float(v)
    parts = str(v).strip().split(":")
    try:
        nums = [float(p) for p in parts]
    except ValueError:
        raise HTTPException(422, f"Format waktu tidak valid: {v!r}")
    secs = 0.0
    for n in nums:
        secs = secs * 60 + n
    return secs


def _step_out(s, recipe_id: int) -> dict:
    return {
        "no": s["no"], "title": s["title"], "description": s["description"],
        "duration": round(s["duration_s"], 2) if s["duration_s"] is not None else round(s["end_s"] - s["start_s"], 2),
        "cook_seconds": s["cook_seconds"],
        "status": s["status"],
        "hls_url": f'{config.MEDIA_URL}/recipe_{recipe_id}/step_{s["no"]}/master.m3u8' if s["status"] == "ready" else None,
    }


def _get_recipe(conn, recipe_id: int, user: dict):
    r = conn.execute("SELECT r.*, u.username creator FROM recipes r JOIN users u ON u.id=r.creator_id WHERE r.id=?",
                     (recipe_id,)).fetchone()
    if not r or (r["status"] != "ready" and r["creator_id"] != user["id"]):
        raise HTTPException(404, "Resep tidak ditemukan.")
    return r


def _summary(r, conn, matched: int | None = None) -> dict:
    steps = conn.execute("SELECT duration_s, start_s, end_s FROM steps WHERE recipe_id=?", (r["id"],)).fetchall()
    total = sum((s["duration_s"] if s["duration_s"] is not None else s["end_s"] - s["start_s"]) for s in steps)
    out = {"id": r["id"], "title": r["title"], "description": r["description"],
           "ingredients": json.loads(r["ingredients"]), "status": r["status"],
           "step_count": len(steps), "total_seconds": round(total)}
    if matched is not None:
        out["matched"] = matched
    return out


# ---------- daftar & pencarian ----------
@router.get("")
def list_recipes(bahan: str = "", user=Depends(current_user), conn=Depends(get_db)):
    """?bahan=telur,bawang putih -> resep yang cocok (urut dari yang paling banyak cocok)."""
    terms = [t.strip().lower() for t in bahan.split(",") if t.strip()]
    rows = conn.execute("SELECT * FROM recipes WHERE status='ready' ORDER BY id DESC").fetchall()
    result = []
    for r in rows:
        ings = [i.lower() for i in json.loads(r["ingredients"])]
        matched = sum(1 for t in terms if any(t in i or i in t for i in ings)) if terms else 0
        if terms and matched == 0:
            continue
        result.append(_summary(r, conn, matched if terms else None))
    if terms:
        result.sort(key=lambda x: -x["matched"])
    return result


@router.get("/mine")
def my_recipes(user=Depends(require_creator), conn=Depends(get_db)):
    rows = conn.execute("SELECT * FROM recipes WHERE creator_id=? ORDER BY id DESC", (user["id"],)).fetchall()
    return [_summary(r, conn) for r in rows]


@router.get("/{recipe_id}")
def recipe_detail(recipe_id: int, user=Depends(current_user), conn=Depends(get_db)):
    r = _get_recipe(conn, recipe_id, user)
    steps = conn.execute("SELECT * FROM steps WHERE recipe_id=? ORDER BY no", (recipe_id,)).fetchall()
    out = _summary(r, conn)
    out.update({"creator": r["creator"], "error": r["error"],
                "steps": [_step_out(s, recipe_id) for s in steps],
                "watermark_id": user_code(user["id"])})
    return out


@router.get("/{recipe_id}/status")
def recipe_status(recipe_id: int, user=Depends(current_user), conn=Depends(get_db)):
    r = _get_recipe(conn, recipe_id, user)
    steps = conn.execute("SELECT no, status, error FROM steps WHERE recipe_id=? ORDER BY no", (recipe_id,)).fetchall()
    return {"id": recipe_id, "status": r["status"], "error": r["error"], "steps": [dict(s) for s in steps]}


# ---------- unggah ----------
@router.post("", status_code=202)
async def upload_recipe(
    background: BackgroundTasks,
    title: str = Form(...),
    description: str = Form(""),
    ingredients: str = Form("", description="Pisahkan dengan koma"),
    steps: str = Form(..., description='JSON: [{"title","description","start","end","cook_seconds"}]'),
    video: UploadFile = File(...),
    user=Depends(require_creator),
    conn=Depends(get_db),
):
    try:
        step_list = json.loads(steps)
        assert isinstance(step_list, list) and step_list
    except Exception:
        raise HTTPException(422, "Field 'steps' harus JSON array berisi minimal satu langkah.")

    parsed = []
    for i, s in enumerate(step_list, 1):
        try:
            start, end = parse_time(s["start"]), parse_time(s["end"])
            ttl = str(s["title"]).strip()
        except KeyError as e:
            raise HTTPException(422, f"Langkah {i}: field {e} wajib ada.")
        if not ttl or end <= start:
            raise HTTPException(422, f"Langkah {i}: judul wajib diisi dan 'end' harus > 'start'.")
        parsed.append((i, ttl, str(s.get("description", "")), start, end, int(s.get("cook_seconds", 0) or 0)))

    # simpan upload (streaming, dibatasi ukuran)
    ext = re.sub(r"[^A-Za-z0-9.]", "", (video.filename or "video.mp4").rsplit(".", 1)[-1]) or "mp4"
    dest = config.UPLOAD_DIR / f"{uuid.uuid4().hex}.{ext}"
    size = 0
    with dest.open("wb") as f:
        while chunk := await video.read(1024 * 1024):
            size += len(chunk)
            if size > config.MAX_UPLOAD_BYTES:
                f.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(413, f"Ukuran file melebihi {config.MAX_UPLOAD_BYTES // 1024 // 1024} MB.")
            f.write(chunk)

    try:
        ff.ensure_ffmpeg()
        info = ff.probe(dest)
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(422, f"File video tidak bisa dibaca: {str(e)[:300]}")
    for no, ttl, _, start, end, _ in parsed:
        if start >= info["duration"]:
            dest.unlink(missing_ok=True)
            raise HTTPException(422, f"Langkah {no}: waktu mulai melebihi durasi video ({info['duration']:.1f} dtk).")

    ings = [i.strip() for i in ingredients.split(",") if i.strip()]
    cur = conn.execute("INSERT INTO recipes (title, description, ingredients, creator_id, status, source_path)"
                       " VALUES (?,?,?,?, 'processing', ?)",
                       (title.strip(), description.strip(), json.dumps(ings, ensure_ascii=False), user["id"], str(dest)))
    rid = cur.lastrowid
    for no, ttl, desc, start, end, cook in parsed:
        conn.execute("INSERT INTO steps (recipe_id, no, title, description, start_s, end_s, cook_seconds)"
                     " VALUES (?,?,?,?,?,?,?)", (rid, no, ttl, desc, start, end, cook))
    conn.commit()  # harus commit sebelum background task membaca DB
    background.add_task(process_recipe, rid)
    return {"id": rid, "status": "processing", "status_url": f"/api/recipes/{rid}/status"}


# ---------- metrik kompresi & bandwidth ----------
@router.get("/{recipe_id}/metrics")
def recipe_metrics(recipe_id: int, user=Depends(current_user), conn=Depends(get_db)):
    """Rasio kompresi, PSNR, SSIM per langkah + perbandingan bandwidth video utuh vs per langkah."""
    _get_recipe(conn, recipe_id, user)
    steps = conn.execute("SELECT * FROM steps WHERE recipe_id=? AND status='ready' ORDER BY no", (recipe_id,)).fetchall()
    out_steps, per_h = [], {}
    total_ref = 0
    for s in steps:
        total_ref += s["ref_size_bytes"] or 0
        ms = conn.execute("SELECT * FROM step_metrics WHERE step_id=? ORDER BY height", (s["id"],)).fetchall()
        rends = []
        for m in ms:
            ratio = (s["ref_size_bytes"] / m["size_bytes"]) if m["size_bytes"] else None
            rends.append({"height": m["height"], "width": m["width"], "size_bytes": m["size_bytes"],
                          "bitrate_kbps": round(m["bitrate_kbps"], 1),
                          "compression_ratio": round(ratio, 2) if ratio else None,
                          "psnr_db": round(m["psnr"], 2) if m["psnr"] is not None else None,
                          "ssim": round(m["ssim"], 4) if m["ssim"] is not None else None})
            per_h.setdefault(m["height"], {})[s["no"]] = m["size_bytes"]
        out_steps.append({"no": s["no"], "title": s["title"], "reference_size_bytes": s["ref_size_bytes"],
                          "renditions": rends})

    bandwidth = []
    for h, by_step in sorted(per_h.items()):
        full = sum(by_step.values())
        first = by_step.get(1, 0) + by_step.get(2, 0)  # langkah dibuka + prefetch berikutnya
        bandwidth.append({"height": h, "full_video_bytes": full, "initial_load_bytes_per_step": first,
                          "initial_saving_percent": round(100 * (1 - first / full), 1) if full else None})
    return {"recipe_id": recipe_id, "reference_total_bytes": total_ref, "steps": out_steps, "bandwidth": bandwidth}
