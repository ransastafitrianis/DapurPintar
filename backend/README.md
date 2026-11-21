# DapurPintar — Backend

Backend untuk **DapurPintar: Aplikasi Tutorial Memasak Berbasis Video dengan Optimasi Kompresi dan
Distribusi Multimedia** (Tugas Besar Sistem Multimedia CBK2CAB3, Kelompok AntiGosong).

Python 3.10+ · FastAPI · SQLite · FFmpeg. Frontend dikerjakan tim lain di repo yang sama;
kontrak API-nya ada di **[docs/API.md](docs/API.md)**.

## Menjalankan

Prasyarat: Python 3.10+ dan **FFmpeg + FFprobe** ada di PATH (`ffmpeg -version`).

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env  (lalu ganti JWT_SECRET)
uvicorn app.main:app --reload --port 8000
```
Buka `http://localhost:8000/docs` untuk mencoba API.

### Mengolah video yang sudah ada (pengganti `semua.ps1` + `proses.ps1`)
```bash
python scripts/import_video.py --video nasi.mp4 \
  --steps examples/nasi_goreng_steps.json \
  --title "Nasi Goreng Ala Solaria" \
  --ingredients "nasi,telur,ayam,udang,bawang putih,bawang merah,bakso ikan"
```
Waktu potong di `examples/nasi_goreng_steps.json` diambil dari `semua.ps1`. Skrip ini membuat akun
kreator `kreator` / `kreator123` bila belum ada. Hasilnya muncul di `storage/media/recipe_<id>/`.

### Lewat Docker + Nginx (simulasi CDN, satu origin)
```bash
docker compose up --build          # buka http://localhost:8080
```
Frontend diambil dari `FRONTEND_DIR` (default `..`); atur alamat API/media di frontend menjadi kosong
(`''`) agar satu origin.

## Pemetaan ke proposal

| Modul proposal | Implementasi | Berkas |
|---|---|---|
| Akuisisi & pengolahan | Potong per langkah dengan FFmpeg (`-ss/-t`), keyframe dipaksa di awal klip; **loudness normalization** (`loudnorm`, −16 LUFS); GOP = fps × 4 dtk tanpa scene-cut sehingga batas segmen jatuh tepat di keyframe | `app/media/ffmpeg_tools.py`, `pipeline.py` |
| Metadata langkah | nomor, judul, deskripsi, durasi klip, `cook_seconds` (waktu memasak) di tabel `steps` | `app/db.py` |
| Kompresi | H.264 mode CRF + bitrate ladder (default 240/360/480p), audio AAC; **rasio kompresi, PSNR, SSIM** dihitung otomatis per langkah per kualitas | `pipeline.py`, `GET /api/recipes/{id}/metrics` |
| Distribusi | HLS (RFC 8216), segmen 4 dtk, `master.m3u8` dengan BANDWIDTH hasil ukur; ABR dijalankan hls.js; per langkah = chunked loading; prefetch langkah berikutnya di frontend; Nginx sebagai CDN | `nginx/nginx.conf` |
| Keamanan | HLS **AES-128 (CBC)**, kunci unik per langkah + IV acak, kunci disimpan di database (bukan di folder media) dan hanya dikirim lewat `GET /api/keys/{recipe}/{step}` dengan **JWT**. Watermark dinamis (ID pengguna + jam, pindah tiap 5 dtk) digambar di pemutar | `app/routers/keys.py`, `app/auth.py` |
| Pengujian (checkpoint 90%) | `bandwidth` di endpoint metrics (video utuh vs unduhan awal per langkah) + `/api/telemetry` untuk waktu mulai putar, jumlah buffering, byte terunduh | `app/routers/telemetry.py` |

### Perbedaan dari teks proposal (sengaja, mohon dicek kelompok)
- **Audio memakai AAC, bukan Opus.** Opus di dalam HLS `.ts` tidak didukung browser; proposal sendiri
  menyebut AAC sebagai cadangan, dan `proses.ps1` juga memakai AAC.
- **VP9 dan MPEG-DASH belum diimplementasikan**, hanya H.264 + HLS. Bisa jadi bahan perbandingan di
  laporan bila waktu cukup.
- **Ladder default 240/360/480p** mengikuti `proses.ps1`. Proposal menulis 360/480/720p; ubah lewat
  `LADDER=360,480,720` di `.env`. Kualitas di atas resolusi sumber dilewati otomatis (tidak upscale).
- **Adaptasi kualitas memakai ABR bawaan hls.js**, bukan implementasi BOLA sendiri.
- "Ukuran sebelum" kompresi = klip referensi per langkah (hasil potong CRF 18), bukan file mentah unggahan.

## Struktur
```
app/            main.py (FastAPI) · auth.py (JWT) · db.py (SQLite) · config.py
app/routers/    auth_routes · recipes (cari, unggah, status, metrics) · keys · telemetry
app/media/      ffmpeg_tools.py · pipeline.py
scripts/        import_video.py
nginx/ docs/ examples/ Dockerfile docker-compose.yml
```

## Catatan keamanan
- Ganti `JWT_SECRET` sebelum demo/deploy. Pakai HTTPS agar kunci tidak lewat jaringan terbuka.
- Enkripsi + watermark **menyulitkan** penggandaan, bukan mencegah mutlak: pengguna sah yang login
  tetap dapat kunci dan bisa merekam layar. Watermark berguna untuk melacak asal kebocoran.
- Akun `creator` bisa dibuat siapa pun lewat `register`; untuk produksi batasi pendaftarannya.

## Menambahkan ke repo tim (kamu sebagai collaborator)
Taruh folder ini sebagai `backend/` di dalam repo frontend milik temanmu:
```bash
git clone https://github.com/<pemilik>/<nama-repo>.git
cd <nama-repo>
git checkout -b backend            # pakai branch sendiri, jangan langsung ke main
# salin isi folder dapurpintar-backend ke folder backend/ di sini
git add backend
git commit -m "Tambah backend DapurPintar"
git push -u origin backend         # lalu buka Pull Request di GitHub
```
`backend/.gitignore` sudah mengecualikan `storage/`, `.env`, dan file video, jadi hasil olahan video
dan rahasia tidak ikut ter-commit. Kalau file `.gitignore` di root repo sudah ada, tidak bentrok.

Untuk Docker, `docker-compose.yml` mengambil frontend dari `FRONTEND_DIR` (default `..`, yaitu root repo).
Ubah kalau frontend temanmu ada di subfolder, mis. `FRONTEND_DIR=../frontend docker compose up --build`.
Frontend temanmu perlu menyisipkan token JWT saat mengambil kunci (lihat bagian "Memutar video" di `docs/API.md`).
