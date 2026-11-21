# Kontrak API DapurPintar (untuk tim frontend)

Base URL dev: `http://localhost:8000` · dokumentasi interaktif otomatis: `http://localhost:8000/docs`

Semua endpoint kecuali `register`, `login`, `health`, dan `/media/*` butuh header
`Authorization: Bearer <access_token>`.

## Auth
| Method | Path | Body | Respons |
|---|---|---|---|
| POST | `/api/auth/register` | `{username, password, role}` role = `user` \| `creator` | `201` user |
| POST | `/api/auth/login` | `{username, password}` | `{access_token, token_type, user}` |
| GET | `/api/auth/me` | – | `{id, username, role, user_code}` |

`user_code` (mis. `user_0421`) dipakai untuk **watermark dinamis**. Detail resep juga mengirim `watermark_id`.

## Resep
| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/recipes?bahan=telur,bawang putih` | Resep siap-tonton yang cocok, urut dari paling banyak cocok. Tanpa `bahan` = semua. Tiap item: `id,title,description,ingredients,step_count,total_seconds,matched` |
| GET | `/api/recipes/{id}` | Detail + `steps[]` + `watermark_id` |
| GET | `/api/recipes/mine` | (kreator) resep milik sendiri termasuk yang masih diproses |
| POST | `/api/recipes` | (kreator) `multipart/form-data`, lihat bawah. Balasan `202 {id, status:"processing"}` |
| GET | `/api/recipes/{id}/status` | Polling progres pengolahan: `processing` → `ready` / `failed` |
| GET | `/api/recipes/{id}/metrics` | Rasio kompresi, PSNR, SSIM per langkah/kualitas + perbandingan bandwidth |

Bentuk satu langkah:
```json
{ "no": 2, "title": "Tumis isian", "description": "...", "duration": 53.0,
  "cook_seconds": 300, "status": "ready", "hls_url": "/media/recipe_1/step_2/master.m3u8" }
```
`cook_seconds` = waktu memasak (mis. "tumis 5 menit" = 300). Setelah klip selesai, pemutar menunggu
sebanyak itu lalu pindah otomatis ke langkah berikutnya.

### Upload (`POST /api/recipes`, multipart)
| Field | Isi |
|---|---|
| `title` | judul |
| `description` | opsional |
| `ingredients` | dipisah koma: `nasi,telur,bawang putih` |
| `steps` | **string JSON**: `[{"title":"Siapkan","description":"...","start":"0:00","end":"0:22","cook_seconds":0}]` · waktu boleh detik (`75`) atau `mm:ss` |
| `video` | file video |

## Memutar video (HLS + AES-128)
1. Ambil detail resep, lalu pasang `MEDIA_BASE + step.hls_url` ke **hls.js**.
2. Playlist merujuk kunci di `/api/keys/{recipe_id}/{step_no}` yang **wajib JWT**. hls.js tidak
   menambah header sendiri, jadi:
   ```js
   new Hls({ xhrSetup: (xhr, url) => {
     if (url.includes('/api/keys/')) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
   }});
   ```
3. Segmen `.ts` terenkripsi; tanpa kunci tidak bisa diputar. Safari/iOS native HLS tidak bisa
   mengirim header kustom, jadi pakai hls.js (MSE).
4. Prefetch: buat instance Hls kedua untuk langkah berikutnya dan `stopLoad()` setelah ±2 segmen
   (contoh lengkap ada di repo frontend `app.js`).

## Telemetri (untuk pengujian waktu mulai putar & buffering)
`POST /api/telemetry` `{recipe_id, mode:"per_step"|"full", startup_ms, rebuffer_count, bytes_downloaded}`
· `GET /api/telemetry/summary` → rata-rata per mode.

## Error
Bentuk `{ "detail": "pesan" }` dengan status 401 (token), 403 (bukan kreator), 404, 409, 413, 422.
