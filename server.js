// ============================================================
// CARA BACA FILE INI (baca ini dulu sebelum presentasi)
// Pola bacanya cuma ini, sisanya pengulangan:
//   const X = ...        -> "konstan X, isinya ..." (wadah, isinya tidak diganti)
//   require('...')       -> "pinjam library ..." (./ = file sendiri, nama polos = library)
//   function nama(a, b)  -> "pekerjaan bernama nama, masukannya a dan b"
//   const nama = (a) =>  -> sama, pekerjaan bernama nama, masukannya a
//   async                -> pekerjaannya butuh waktu, program tidak berhenti menunggu
//   await                -> "tunggu ini selesai dulu, baru lanjut"
//   if (kondisi)         -> "kalau kondisinya benar, kerjakan yang di dalam kurung kurawal"
//   for (const x of y)   -> "ulangi pekerjaan ini untuk tiap isi y"
//   .filter(...)         -> "saring daftarnya, ambil yang lolos syarat"
//   return hasil         -> "pekerjaan selesai, ini hasilnya dikembalikan"
//   app.get(...)         -> "kalau ada yang MINTA alamat ini, jawab begini"
//   app.post(...)        -> "kalau ada yang KIRIM data ke alamat ini, kerjakan begini"
//   req / res            -> req = permintaan yang masuk, res = jawaban yang dikirim balik
//   .onclick = () =>     -> "kalau tombol ini diklik, lakukan ini"
// Baris yang diawali // Baca: adalah cara membaca baris di bawahnya
// dengan bahasa santai, tinggal ucapkan seperti itu ke dosen.
// ============================================================
// Baca: "pinjam library dotenv dari npm dan langsung jalankan, dia membaca pengaturan dari file .env"
require('dotenv').config();
// Baca: "konstan express, isinya library dari npm buat bikin server dan endpoint"
const express = require('express');
// Baca: "konstan cors, isinya library dari npm yang mengizinkan browser mengakses API server"
const cors = require('cors');
// Baca: "konstan path, isinya library bawaan Node buat alamat folder dan file"
const path = require('path');
// Baca: "konstan bcrypt, isinya library dari npm buat hash password"
const bcrypt = require('bcryptjs');
// Baca: "konstan jwt, isinya library dari npm buat token login"
const jwt = require('jsonwebtoken');
// Baca: "konstan db, isinya file db.js buatan kami sendiri"
const db = require('./db');

// Baca: "konstan app, isinya aplikasi servernya"
const app = express();
// Baca: "konstan SECRET, isinya kunci rahasia tanda tangan token dari file .env"
const SECRET = process.env.JWT_SECRET || 'dev-secret-ganti-di-env';
// Baca: "pasang cors di server, biar browser boleh mengakses API-nya"
app.use(cors());
// Baca: "pasang pembaca JSON, biar server paham data yang dikirim browser"
app.use(express.json());

// sign() membuat token JWT (kartu akses digital) berisi id pengguna,
// ditandatangani SECRET, berlaku 7 hari. pub() menyaring data pengguna
// yang aman dikirim ke browser (password_hash tidak pernah ikut).
// Baca: "pekerjaan sign, masukannya pengguna, keluarannya token JWT berlaku 7 hari"
const sign = u => jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });
// Baca: "pekerjaan pub, masukannya pengguna, keluarannya data yang aman dikirim, password tidak ikut"
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
// Baca: "pekerjaan recipe, masukannya baris resep dari database, bahan dan langkahnya diubah dari teks JSON jadi daftar"
const recipe = r => ({ ...r, ingredients: JSON.parse(r.ingredients), steps: JSON.parse(r.steps) });
// Baca: "pekerjaan card, masukannya resep, keluarannya bentuk kartu ringkas buat daftar resep"
const card = r => ({ id: r.id, title: r.title, description: r.description, category: r.category,
  emoji: r.emoji, color: r.color, minutes: r.minutes, level: r.level, stepCount: JSON.parse(r.steps).length });

// Middleware auth: dipasang di endpoint yang butuh login.
// Token diperiksa tanda tangannya; sah -> req.uid terisi, lanjut.
// Tidak sah/kadaluarsa -> 401, pengguna disuruh masuk dulu.
// Baca: "pekerjaan auth, satpam endpoint, memeriksa token JWT, sah lanjut, tidak sah ditolak 401"
function auth(req, res, next) {
  try {
    req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id;
    next();
  } catch { res.status(401).json({ error: 'Silakan masuk terlebih dahulu' }); }
}

// ---------- Autentikasi & akun ----------
// Daftar akun: validasi nama/email/password (min 8 karakter), cek email
// belum dipakai, lalu password di-hash bcrypt cost 10 sebelum disimpan.
// Hash = sidik jari satu arah; password asli tidak pernah disimpan.
// Baca: "kalau ada yang KIRIM data daftar akun, validasi, hash passwordnya pakai bcrypt, simpan, kirim token"
app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Nama, email, dan password wajib diisi' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Format email tidak valid' });
  if (password.length < 8) return res.status(400).json({ error: 'Password minimal 8 karakter' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase()))
    return res.status(409).json({ error: 'Email sudah terdaftar' });
  const info = db.prepare('INSERT INTO users (name,email,password_hash) VALUES (?,?,?)')
    .run(name.trim(), email.toLowerCase(), bcrypt.hashSync(password, 10));
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ token: sign(u), user: pub(u) });
});

// Masuk: cari pengguna dari email, lalu bcrypt.compareSync mencocokkan
// password ketikan dengan hash di DB. Cocok -> kirim token JWT.
// Baca: "kalau ada yang KIRIM data masuk, cocokkan passwordnya dengan hash di database, cocok kirim token"
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.password_hash))
    return res.status(401).json({ error: 'Email atau password salah' });
  res.json({ token: sign(u), user: pub(u) });
});

// Baca: "kalau ada yang MINTA data akunnya sendiri dan sudah login, jawab datanya"
app.get('/api/auth/me', auth, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.uid);
  if (!u) return res.status(404).json({ error: 'Akun tidak ditemukan' });
  res.json({ user: pub(u) });
});

// Baca: "kalau ada yang KIRIM perubahan nama akun, perbarui namanya di database"
app.put('/api/auth/me', auth, (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nama tidak boleh kosong' });
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.uid);
  res.json({ user: pub(db.prepare('SELECT * FROM users WHERE id = ?').get(req.uid)) });
});

// Baca: "kalau ada yang KIRIM ganti password, periksa password lama dulu, baru simpan hash yang baru"
app.put('/api/auth/password', auth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.uid);
  if (!bcrypt.compareSync(oldPassword || '', u.password_hash)) return res.status(400).json({ error: 'Password lama salah' });
  if (!newPassword || newPassword.length < 8) return res.status(400).json({ error: 'Password baru minimal 8 karakter' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.uid);
  res.json({ ok: true });
});

// ---------- Resep (API pencarian) ----------
// Daftar resep + pencarian: kata kunci dicocokkan ke judul, deskripsi,
// dan bahan (LIKE), bisa disaring kategori. Hasilnya bentuk kartu ringkas.
// Baca: "kalau ada yang MINTA daftar resep, jawab daftarnya, bisa dicari pakai kata kunci dan disaring kategori"
app.get('/api/recipes', (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  const cat = req.query.category;
  let sql = 'SELECT * FROM recipes WHERE (title LIKE ? OR description LIKE ? OR ingredients LIKE ?)';
  const args = [q, q, q];
  if (cat) { sql += ' AND category = ?'; args.push(cat); }
  res.json(db.prepare(sql + ' ORDER BY id').all(...args).map(card));
});

// Baca: "konstan CAT, isinya daftar kategori beserta emoji dan warnanya"
const CAT = { 'Lauk Utama': ['🍛', '#ffe6da'], 'Sarapan': ['🥞', '#fff0c2'], 'Berkuah': ['🍲', '#ffe9b8'],
  'Gorengan': ['🥟', '#fde3c8'], 'Tumis': ['🥬', '#e3f1dc'] };
// Baca: "pekerjaan mmss, mengubah detik jadi format menit titik dua detik"
const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

// Detail satu resep, sekalian nama penulisnya (JOIN ke tabel users).
// Resep bawaan tidak punya penulis -> ditampilkan sebagai DapurPintar.
// Baca: "kalau ada yang MINTA detail satu resep, jawab detailnya sekalian nama penulisnya"
app.get('/api/recipes/:id', (req, res) => {
  const r = db.prepare(`SELECT r.*, u.name AS author FROM recipes r LEFT JOIN users u ON u.id = r.user_id WHERE r.id = ?`).get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  res.json({ ...recipe(r), author: r.author || 'DapurPintar', userId: r.user_id });
});

// Semua pengguna yang sudah login boleh upload resep
// Tulis resep teks (tanpa video) untuk pengguna login. Langkah diberi
// penanda waktu otomatis 20 detik per langkah.
// Baca: "kalau pengguna login KIRIM resep teks tanpa video, validasi lalu simpan ke database"
app.post('/api/recipes', auth, (req, res) => {
  const b = req.body || {};
  const title = (b.title || '').trim();
  const ing = (Array.isArray(b.ingredients) ? b.ingredients : []).map(x => String(x).trim()).filter(Boolean);
  const steps = (Array.isArray(b.steps) ? b.steps : [])
    .map(s => ({ title: String(s.title || '').trim(), text: String(s.text || '').trim() })).filter(s => s.title);
  if (!title) return res.status(400).json({ error: 'Judul resep wajib diisi' });
  if (!ing.length) return res.status(400).json({ error: 'Isi minimal satu bahan' });
  if (!steps.length) return res.status(400).json({ error: 'Isi minimal satu langkah' });
  const cat = CAT[b.category] ? b.category : 'Lauk Utama';
  const timed = steps.map((s, i) => ({ ...s, time: `${mmss(i * 20)}-${mmss(i * 20 + 20)}` }));
  const info = db.prepare(`INSERT INTO recipes (title,description,category,emoji,color,minutes,level,ingredients,steps,user_id)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(title, (b.description || '').trim(), cat, CAT[cat][0], CAT[cat][1],
    Math.max(1, parseInt(b.minutes) || 15), ['Mudah', 'Sedang', 'Sulit'].includes(b.level) ? b.level : 'Mudah',
    JSON.stringify(ing), JSON.stringify(timed), req.uid);
  res.status(201).json({ id: info.lastInsertRowid });
});

// Hapus resep: hanya pemiliknya yang boleh (user_id harus sama dengan
// req.uid dari token), selain itu ditolak 403.
// Baca: "kalau ada yang minta HAPUS resep, hanya pemiliknya yang boleh, selain itu ditolak"
app.delete('/api/recipes/:id', auth, (req, res) => {
  const r = db.prepare('SELECT user_id FROM recipes WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  if (r.user_id !== req.uid) return res.status(403).json({ error: 'Kamu hanya bisa menghapus resepmu sendiri' });
  db.prepare('DELETE FROM recipes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Baca: "kalau ada yang MINTA resep buatannya sendiri, jawab daftarnya, terbaru di atas"
app.get('/api/my-recipes', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM recipes WHERE user_id = ? ORDER BY id DESC').all(req.uid).map(card));
});

// Rekomendasi menu hari ini (berganti setiap hari)
// Rekomendasi hari ini: dipilih bergilir berdasarkan tanggal,
// jadi semua pengguna melihat menu yang sama pada hari yang sama.
// Baca: "kalau ada yang MINTA rekomendasi menu hari ini, jawab satu resep yang dipilih bergilir berdasarkan tanggal"
app.get('/api/recommendation', (req, res) => {
  const all = db.prepare('SELECT * FROM recipes ORDER BY id').all();
  if (!all.length) return res.status(404).json({ error: 'Belum ada resep' });
  res.json(card(all[Math.floor(Date.now() / 86400000) % all.length]));
});

// ---------- Rencana menu ----------
// Rencana menu: daftar resep yang dijadwalkan pengguna untuk
// hari ini / besok. Semua query dibatasi user_id pemilik token.
// Baca: "kalau ada yang MINTA rencana menunya, jawab daftar resep yang dijadwalkan hari ini dan besok"
app.get('/api/menu-plan', auth, (req, res) => {
  res.json(db.prepare(`SELECT m.id AS planId, m.day, r.* FROM menu_plan m JOIN recipes r ON r.id = m.recipe_id
    WHERE m.user_id = ? ORDER BY m.id`).all(req.uid).map(r => ({ ...card(r), planId: r.planId, day: r.day })));
});
// Baca: "kalau ada yang KIRIM tambah rencana menu, simpan resepnya untuk hari yang dipilih"
app.post('/api/menu-plan', auth, (req, res) => {
  const { recipeId, day } = req.body || {};
  if (!['hari-ini', 'besok'].includes(day)) return res.status(400).json({ error: 'Hari harus hari-ini atau besok' });
  if (!db.prepare('SELECT id FROM recipes WHERE id = ?').get(recipeId)) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  const info = db.prepare('INSERT INTO menu_plan (user_id, recipe_id, day) VALUES (?,?,?)').run(req.uid, recipeId, day);
  res.status(201).json({ id: info.lastInsertRowid });
});
// Baca: "kalau ada yang minta HAPUS satu rencana menu, hapus dari database"
app.delete('/api/menu-plan/:id', auth, (req, res) => {
  db.prepare('DELETE FROM menu_plan WHERE id = ? AND user_id = ?').run(req.params.id, req.uid);
  res.json({ ok: true });
});

// ---------- Favorit ----------
// Favorit: resep yang disimpan pengguna, terbaru di atas.
// INSERT OR IGNORE membuat menekan favorit dua kali tidak error.
// Baca: "kalau ada yang MINTA daftar favoritnya, jawab resep yang dia simpan, terbaru di atas"
app.get('/api/favorites', auth, (req, res) => {
  res.json(db.prepare(`SELECT r.* FROM favorites f JOIN recipes r ON r.id = f.recipe_id
    WHERE f.user_id = ? ORDER BY f.created_at DESC`).all(req.uid).map(card));
});
// Baca: "kalau ada yang KIRIM simpan favorit, masukkan resepnya ke tabel favorit"
app.post('/api/favorites/:id', auth, (req, res) => {
  if (!db.prepare('SELECT id FROM recipes WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, recipe_id) VALUES (?,?)').run(req.uid, req.params.id);
  res.status(201).json({ ok: true });
});
// Baca: "kalau ada yang minta HAPUS favorit, keluarkan resepnya dari tabel favorit"
app.delete('/api/favorites/:id', auth, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?').run(req.uid, req.params.id);
  res.json({ ok: true });
});
// Baca: "kalau ada yang MINTA daftar id favoritnya saja, jawab id-nya buat menandai tombol hati"
app.get('/api/favorites/ids', auth, (req, res) => {
  res.json(db.prepare('SELECT recipe_id FROM favorites WHERE user_id = ?').all(req.uid).map(x => x.recipe_id));
});

// ---------- Riwayat ----------
// Riwayat tontonan: 30 resep terakhir yang dibuka.
// Membuka resep yang sama memperbarui waktunya (ON CONFLICT), bukan dobel.
// Baca: "kalau ada yang MINTA riwayat tontonannya, jawab 30 resep terakhir yang dibuka"
app.get('/api/history', auth, (req, res) => {
  res.json(db.prepare(`SELECT r.*, h.viewed_at FROM history h JOIN recipes r ON r.id = h.recipe_id
    WHERE h.user_id = ? ORDER BY h.viewed_at DESC LIMIT 30`).all(req.uid).map(r => ({ ...card(r), viewedAt: r.viewed_at })));
});
// Baca: "kalau ada yang KIRIM catatan habis membuka resep, simpan ke riwayat, yang sama diperbarui waktunya"
app.post('/api/history/:id', auth, (req, res) => {
  db.prepare(`INSERT INTO history (user_id, recipe_id) VALUES (?,?)
    ON CONFLICT(user_id, recipe_id) DO UPDATE SET viewed_at = CURRENT_TIMESTAMP`).run(req.uid, req.params.id);
  res.status(201).json({ ok: true });
});

// ---------- Media & video statis ----------
// Folder media/ disajikan statis: klip MP4 per langkah menu bawaan.
// Baris berikutnya memasang modul kreator (upload + HLS terenkripsi).
// Baca: "folder media disajikan statis, isinya klip MP4 per langkah menu bawaan"
app.use('/media', express.static(path.join(__dirname, 'media')));
// Baca: "pasang modul kreator buatan kami ke server, isinya upload dan HLS terenkripsi"
require('./creator')(app);

// ---------- Frontend statis ----------
// Baca: "folder public disajikan statis, isinya tampilan aplikasi di browser"
app.use(express.static(path.join(__dirname, 'public')));
// Baca: "kalau alamat API-nya tidak dikenal, jawab 404 endpoint tidak ada"
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ada' }));

// Port dari environment (Railway mengisinya otomatis), lokal 3000.
// Baca: "konstan PORT, isinya nomor port server, dari Railway atau 3000 kalau di laptop"
const PORT = process.env.PORT || 3000;
// Baca: "nyalakan server di port itu, lalu tulis di terminal alamatnya"
app.listen(PORT, () => console.log(`DapurPintar jalan di http://localhost:${PORT}`));