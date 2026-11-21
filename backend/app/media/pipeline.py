"""Pipeline pengolahan resep (alur kreator pada proposal):

unggah -> potong per langkah -> normalisasi audio -> encode bitrate ladder
-> kemas HLS segmen 4 dtk -> enkripsi AES-128 -> simpan (MEDIA_DIR = "CDN")
Metadata, kunci, dan metrik kompresi disimpan di database.
"""
import logging
import secrets
import shutil
import traceback
from pathlib import Path

from .. import config
from ..db import db
from . import ffmpeg_tools as ff

log = logging.getLogger("dapurpintar.pipeline")


def media_dir(recipe_id: int, no: int) -> Path:
    return config.MEDIA_DIR / f"recipe_{recipe_id}" / f"step_{no}"


def _write_master(step_dir: Path, variants: list[dict]):
    lines = ["#EXTM3U", "#EXT-X-VERSION:3"]
    for v in sorted(variants, key=lambda x: x["height"]):
        lines.append(f'#EXT-X-STREAM-INF:BANDWIDTH={v["bandwidth"]},RESOLUTION={v["width"]}x{v["height"]}')
        lines.append(f'{v["height"]}p/index.m3u8')
    (step_dir / "master.m3u8").write_text("\n".join(lines) + "\n", encoding="ascii")


def process_step(recipe_id: int, step: dict, source: Path, src_info: dict) -> dict:
    no = step["no"]
    out = media_dir(recipe_id, no)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    work = config.TMP_DIR / f"r{recipe_id}_s{no}"
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)

    try:
        duration = min(step["end_s"], src_info["duration"]) - step["start_s"]
        if duration <= 0:
            raise ValueError("Penanda waktu langkah di luar durasi video.")

        # 1. potong + normalisasi audio -> klip referensi
        ref = work / "ref.mp4"
        ff.cut_clip(source, ref, step["start_s"], duration, src_info["has_audio"])
        ref_info = ff.probe(ref)
        ref_size = ref.stat().st_size

        # 2. kunci AES-128 per langkah (disimpan di DB, bukan di folder media)
        key = secrets.token_bytes(16)
        key_hex = key.hex()
        key_file = work / "enc.key"
        key_file.write_bytes(key)
        key_uri = f"{config.KEY_URL_BASE}/{recipe_id}/{no}"
        keyinfo = work / "enc.keyinfo"
        iv_hex = secrets.token_hex(16)  # IV acak per langkah (tertulis di playlist, bukan rahasia)
        keyinfo.write_text(f"{key_uri}\n{key_file}\n{iv_hex}\n", encoding="ascii")

        # 3. bitrate ladder (tidak upscale melebihi tinggi sumber)
        heights = [h for h in config.LADDER if h <= ref_info["height"]] or [min(config.LADDER)]
        metrics, variants = [], []
        for h in sorted(set(heights)):
            mp4 = work / f"{h}p.mp4"
            ff.encode_rendition(ref, mp4, h, ref_info["fps"], config.SEGMENT_SECONDS, ref_info["has_audio"])
            rinfo = ff.probe(mp4)
            psnr, ssim = ff.psnr_ssim(mp4, ref, rinfo["width"], rinfo["height"])
            rdir = out / f"{h}p"
            ff.package_hls_encrypted(mp4, rdir, config.SEGMENT_SECONDS, keyinfo)
            size = ff.dir_size(rdir, "*.ts")
            kbps = size * 8 / max(rinfo["duration"], 0.1) / 1000
            variants.append({"height": rinfo["height"], "width": rinfo["width"],
                             "bandwidth": int(kbps * 1000 * 1.2)})
            metrics.append({"height": rinfo["height"], "width": rinfo["width"], "size": size,
                            "kbps": kbps, "psnr": psnr, "ssim": ssim})
        _write_master(out, variants)
        return {"duration": ref_info["duration"], "ref_size": ref_size, "key_hex": key_hex, "metrics": metrics}
    finally:
        shutil.rmtree(work, ignore_errors=True)


def process_recipe(recipe_id: int):
    """Dijalankan di background (atau sinkron dari CLI)."""
    try:
        ff.ensure_ffmpeg()
        with db() as c:
            r = c.execute("SELECT source_path FROM recipes WHERE id = ?", (recipe_id,)).fetchone()
            steps = [dict(s) for s in c.execute("SELECT * FROM steps WHERE recipe_id = ? ORDER BY no", (recipe_id,))]
        source = Path(r["source_path"])
        src_info = ff.probe(source)
        failed = False
        for st in steps:
            with db() as c:
                c.execute("UPDATE steps SET status='processing', error=NULL WHERE id=?", (st["id"],))
            try:
                res = process_step(recipe_id, st, source, src_info)
                with db() as c:
                    c.execute("UPDATE steps SET status='ready', duration_s=?, ref_size_bytes=?, key_hex=? WHERE id=?",
                              (res["duration"], res["ref_size"], res["key_hex"], st["id"]))
                    c.execute("DELETE FROM step_metrics WHERE step_id=?", (st["id"],))
                    for m in res["metrics"]:
                        c.execute("INSERT INTO step_metrics (step_id,height,width,size_bytes,bitrate_kbps,psnr,ssim)"
                                  " VALUES (?,?,?,?,?,?,?)",
                                  (st["id"], m["height"], m["width"], m["size"], m["kbps"], m["psnr"], m["ssim"]))
                log.info("recipe %s langkah %s selesai", recipe_id, st["no"])
            except Exception as e:  # satu langkah gagal tidak menghentikan proses log
                failed = True
                log.error("recipe %s langkah %s gagal: %s", recipe_id, st["no"], e)
                with db() as c:
                    c.execute("UPDATE steps SET status='failed', error=? WHERE id=?", (str(e)[:1000], st["id"]))
        with db() as c:
            c.execute("UPDATE recipes SET status=?, error=? WHERE id=?",
                      ("failed" if failed else "ready", "Ada langkah yang gagal diproses." if failed else None, recipe_id))
    except Exception as e:
        log.error("recipe %s gagal: %s\n%s", recipe_id, e, traceback.format_exc())
        with db() as c:
            c.execute("UPDATE recipes SET status='failed', error=? WHERE id=?", (str(e)[:1000], recipe_id))
