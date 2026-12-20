# DapurPintar

**Masak. Tonton. Jadi.**

Aplikasi web tutorial memasak berbasis klip video per langkah, dibuat sebagai
Tugas Besar Sistem Multimedia oleh **Kelompok AntiGosong**:

- Ransasta Fitriani Sugianto
- Fatimah Delima Siregar
- Swastinika Naima Suga

🌐 Demo langsung: https://dapurpintar-production.up.railway.app

## Tentang

Video memasak yang panjang boros kuota dan sulit diikuti sambil memasak.
DapurPintar memecah tutorial menjadi klip pendek per langkah (sekitar
15–30 detik), sehingga pengguna hanya mengunduh langkah yang sedang ditonton.
Di belakangnya, aplikasi menerapkan pengolahan dan distribusi multimedia:
kompresi video bertingkat, streaming adaptif, dan perlindungan konten.

Enam menu bawaan — Nasi Goreng Kampung, Ayam Teriyaki, Tumis Kangkung Bawang
Putih, Pancake Lembut, Soto Ayam, dan Tempe Goreng Tepung — semuanya sudah
memiliki foto, resep final, dan video per langkah.

## Fitur

- Beranda, jelajahi resep, pencarian, dan kategori
- Detail resep dan mode masak per langkah dengan pilihan kualitas video
- Koleksi: favorit, riwayat tontonan, resep sendiri, dan rencana menu
- Login/register dengan JWT
- Halaman **Kreator**: unggah video, dipotong otomatis per langkah, lalu
  diproses menjadi streaming terenkripsi

## Pengolahan & Distribusi Multimedia

- Segmentasi video per langkah dengan FFmpeg, normalisasi loudness
  (`loudnorm`), encoding H.264 dengan bitrate ladder **360p / 480p / 720p**
- Streaming adaptif **HLS** dengan segmen 4 detik, chunked loading, dan
  prefetch langkah berikutnya; klip berpindah otomatis setelah selesai
- Keamanan: enkripsi **AES-128** pada segmen HLS, kunci diambil melalui
  endpoint ber-JWT, dan watermark dinamis berisi identitas pengguna yang
  berpindah posisi selama pemutaran
- Audio AAC (fallback yang kompatibel dengan segmen HLS di browser)
- Distribusi CDN dibahas sebagai simulasi perhitungan pada laporan

Hasil pengukuran contoh: kompresi menekan ukuran file sampai **9,3× lebih
kecil**, kualitas pada 480p tetap tinggi (SSIM **0,970–0,983**), dan
pemutaran per langkah menghemat bandwidth sampai **91%** karena pengguna
hanya mengunduh langkah yang ditonton.

## Menjalankan Secara Lokal

Butuh Node.js 22.x (lihat `engines` di `package.json`).

```bash
npm install
cp .env.example .env     # lalu isi JWT_SECRET
npm start                # http://localhost:3000
```

Mode dev (auto-restart): `npm run dev`

Pipeline Kreator membutuhkan FFmpeg terpasang di mesin yang menjalankan server.

## Struktur

- `server.js` – API & server statis (Express)
- `creator.js` – pipeline Kreator: potong per langkah, ladder, HLS terenkripsi
- `db.js` – skema SQLite + data awal resep
- `public/` – frontend (HTML, CSS, JavaScript), termasuk halaman Kreator
- `media/` – klip video per langkah (360p/480p/720p)
- `data/` – file database SQLite (tidak di-commit)

## Sumber Video

Sebagian video menu digunakan sebagai bahan uji pengolahan dan distribusi
multimedia dan bersumber dari kreator lain, misalnya video Soto Ayam dari
@ruri_aprilia. Video Tempe Goreng Tepung merupakan rekaman kelompok sendiri.
Kredit sumber dicantumkan di laporan; pengembangan berikutnya adalah
memproduksi video sendiri untuk seluruh menu.
