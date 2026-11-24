# DapurPintar

Web tutorial memasak berbasis klip video per langkah. Frontend (HTML/JS) dilayani langsung oleh backend Express + SQLite.

## Menjalankan
```bash
npm install
cp .env.example .env     # lalu isi JWT_SECRET
npm start                # http://localhost:3000
```
Mode dev (auto-restart): `npm run dev`

## Struktur
- `server.js` – API & server statis
- `db.js` – skema SQLite + data awal resep
- `public/index.html` – kerangka halaman
- `public/style.css` – semua warna & desain
- `public/app.js` – logika halaman frontend
- `data/` – file database (tidak di-commit)

## Endpoint
| Method | Path | Auth |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | - |
| POST/DELETE | /api/recipes, /api/recipes/:id (upload/hapus resep sendiri) | ya |
| GET | /api/my-recipes, /api/recommendation | ya / - |
| GET/POST/DELETE | /api/menu-plan | ya |
| GET/PUT | /api/auth/me | ya |
| PUT | /api/auth/password | ya |
| GET | /api/recipes?q=&category= | - |
| GET | /api/recipes/:id | - |
| GET | /api/favorites | ya |
| POST/DELETE | /api/favorites/:id | ya |
| GET | /api/history | ya |
| POST | /api/history/:id | ya |

## Alur Git tim
1. `main` selalu stabil. Jangan push langsung ke `main`.
2. Buat branch per fitur: `git checkout -b fitur/nama-fitur`
3. Commit kecil, push, buka Pull Request, minta 1 review, lalu merge.
4. Sebelum mulai kerja: `git pull origin main`.
