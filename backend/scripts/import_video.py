#!/usr/bin/env python
"""Olah satu video resep langsung dari terminal (tanpa HTTP).
Pengganti semua.ps1 + proses.ps1, tapi sudah termasuk enkripsi AES-128, database, dan metrik.

Contoh:
  python scripts/import_video.py --video nasi.mp4 --steps examples/nasi_goreng_steps.json \
      --title "Nasi Goreng Ala Solaria" --ingredients "nasi,telur,ayam,udang,bawang putih"
"""
import argparse
import json
import shutil
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import config  # noqa: E402
from app.auth import hash_password  # noqa: E402
from app.db import db, init_db  # noqa: E402
from app.media.pipeline import process_recipe  # noqa: E402
from app.routers.recipes import parse_time  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--steps", required=True, help="file JSON daftar langkah")
    ap.add_argument("--title", required=True)
    ap.add_argument("--description", default="")
    ap.add_argument("--ingredients", default="", help="dipisah koma")
    ap.add_argument("--creator", default="kreator")
    ap.add_argument("--password", default="kreator123", help="dipakai hanya bila akun kreator baru dibuat")
    a = ap.parse_args()

    init_db()
    steps = json.loads(Path(a.steps).read_text(encoding="utf-8"))
    src = config.UPLOAD_DIR / f"{uuid.uuid4().hex}{Path(a.video).suffix}"
    shutil.copy(a.video, src)

    with db() as c:
        u = c.execute("SELECT id FROM users WHERE username=?", (a.creator,)).fetchone()
        if u:
            uid = u["id"]
        else:
            uid = c.execute("INSERT INTO users (username,password_hash,role) VALUES (?,?, 'creator')",
                            (a.creator, hash_password(a.password))).lastrowid
            print(f"Akun kreator baru: {a.creator} / {a.password}")
        ings = [i.strip() for i in a.ingredients.split(",") if i.strip()]
        rid = c.execute("INSERT INTO recipes (title,description,ingredients,creator_id,status,source_path)"
                        " VALUES (?,?,?,?, 'processing', ?)",
                        (a.title, a.description, json.dumps(ings, ensure_ascii=False), uid, str(src))).lastrowid
        for i, s in enumerate(steps, 1):
            c.execute("INSERT INTO steps (recipe_id,no,title,description,start_s,end_s,cook_seconds)"
                      " VALUES (?,?,?,?,?,?,?)",
                      (rid, i, s["title"], s.get("description", ""), parse_time(s["start"]),
                       parse_time(s["end"]), int(s.get("cook_seconds", 0))))

    print(f"Memproses resep #{rid} ({len(steps)} langkah) ... ini butuh beberapa menit.")
    process_recipe(rid)
    with db() as c:
        r = c.execute("SELECT status, error FROM recipes WHERE id=?", (rid,)).fetchone()
    print(f"Status: {r['status']}", r["error"] or "")
    print(f"Hasil HLS: {config.MEDIA_DIR / f'recipe_{rid}'}")


if __name__ == "__main__":
    main()
