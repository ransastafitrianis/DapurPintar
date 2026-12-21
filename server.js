require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const app = express();
const SECRET = process.env.JWT_SECRET || 'dev-secret-ganti-di-env';
app.use(cors());
app.use(express.json());

// sign() membuat token JWT (kartu akses digital) berisi id pengguna,
// ditandatangani SECRET, berlaku 7 hari. pub() menyaring data pengguna
// yang aman dikirim ke browser (password_hash tidak pernah ikut).
const sign = u => jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const recipe = r => ({ ...r, ingredients: JSON.parse(r.ingredients), steps: JSON.parse(r.steps) });
const card = r => ({ id: r.id, title: r.title, description: r.description, category: r.category,
  emoji: r.emoji, color: r.color, minutes: r.minutes, level: r.level, stepCount: JSON.parse(r.steps).length });

// Middleware auth: dipasang di endpoint yang butuh login.
// Token diperiksa tanda tangannya; sah -> req.uid terisi, lanjut.
// Tidak sah/kadaluarsa -> 401, pengguna disuruh masuk dulu.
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
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.password_hash))
    return res.status(401).json({ error: 'Email atau password salah' });
  res.json({ token: sign(u), user: pub(u) });
});

app.get('/api/auth/me', auth, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.uid);
  if (!u) return res.status(404).json({ error: 'Akun tidak ditemukan' });
  res.json({ user: pub(u) });
});

app.put('/api/auth/me', auth, (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nama tidak boleh kosong' });
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.uid);
  res.json({ user: pub(db.prepare('SELECT * FROM users WHERE id = ?').get(req.uid)) });
});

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
app.get('/api/recipes', (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  const cat = req.query.category;
  let sql = 'SELECT * FROM recipes WHERE (title LIKE ? OR description LIKE ? OR ingredients LIKE ?)';
  const args = [q, q, q];
  if (cat) { sql += ' AND category = ?'; args.push(cat); }
  res.json(db.prepare(sql + ' ORDER BY id').all(...args).map(card));
});

const CAT = { 'Lauk Utama': ['🍛', '#ffe6da'], 'Sarapan': ['🥞', '#fff0c2'], 'Berkuah': ['🍲', '#ffe9b8'],
  'Gorengan': ['🥟', '#fde3c8'], 'Tumis': ['🥬', '#e3f1dc'] };
const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

// Detail satu resep, sekalian nama penulisnya (JOIN ke tabel users).
// Resep bawaan tidak punya penulis -> ditampilkan sebagai DapurPintar.
app.get('/api/recipes/:id', (req, res) => {
  const r = db.prepare(`SELECT r.*, u.name AS author FROM recipes r LEFT JOIN users u ON u.id = r.user_id WHERE r.id = ?`).get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  res.json({ ...recipe(r), author: r.author || 'DapurPintar', userId: r.user_id });
});

// Semua pengguna yang sudah login boleh upload resep
// Tulis resep teks (tanpa video) untuk pengguna login. Langkah diberi
// penanda waktu otomatis 20 detik per langkah.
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
app.delete('/api/recipes/:id', auth, (req, res) => {
  const r = db.prepare('SELECT user_id FROM recipes WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  if (r.user_id !== req.uid) return res.status(403).json({ error: 'Kamu hanya bisa menghapus resepmu sendiri' });
  db.prepare('DELETE FROM recipes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/my-recipes', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM recipes WHERE user_id = ? ORDER BY id DESC').all(req.uid).map(card));
});

// Rekomendasi menu hari ini (berganti setiap hari)
// Rekomendasi hari ini: dipilih bergilir berdasarkan tanggal,
// jadi semua pengguna melihat menu yang sama pada hari yang sama.
app.get('/api/recommendation', (req, res) => {
  const all = db.prepare('SELECT * FROM recipes ORDER BY id').all();
  if (!all.length) return res.status(404).json({ error: 'Belum ada resep' });
  res.json(card(all[Math.floor(Date.now() / 86400000) % all.length]));
});

// ---------- Rencana menu ----------
// Rencana menu: daftar resep yang dijadwalkan pengguna untuk
// hari ini / besok. Semua query dibatasi user_id pemilik token.
app.get('/api/menu-plan', auth, (req, res) => {
  res.json(db.prepare(`SELECT m.id AS planId, m.day, r.* FROM menu_plan m JOIN recipes r ON r.id = m.recipe_id
    WHERE m.user_id = ? ORDER BY m.id`).all(req.uid).map(r => ({ ...card(r), planId: r.planId, day: r.day })));
});
app.post('/api/menu-plan', auth, (req, res) => {
  const { recipeId, day } = req.body || {};
  if (!['hari-ini', 'besok'].includes(day)) return res.status(400).json({ error: 'Hari harus hari-ini atau besok' });
  if (!db.prepare('SELECT id FROM recipes WHERE id = ?').get(recipeId)) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  const info = db.prepare('INSERT INTO menu_plan (user_id, recipe_id, day) VALUES (?,?,?)').run(req.uid, recipeId, day);
  res.status(201).json({ id: info.lastInsertRowid });
});
app.delete('/api/menu-plan/:id', auth, (req, res) => {
  db.prepare('DELETE FROM menu_plan WHERE id = ? AND user_id = ?').run(req.params.id, req.uid);
  res.json({ ok: true });
});

// ---------- Favorit ----------
// Favorit: resep yang disimpan pengguna, terbaru di atas.
// INSERT OR IGNORE membuat menekan favorit dua kali tidak error.
app.get('/api/favorites', auth, (req, res) => {
  res.json(db.prepare(`SELECT r.* FROM favorites f JOIN recipes r ON r.id = f.recipe_id
    WHERE f.user_id = ? ORDER BY f.created_at DESC`).all(req.uid).map(card));
});
app.post('/api/favorites/:id', auth, (req, res) => {
  if (!db.prepare('SELECT id FROM recipes WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Resep tidak ditemukan' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, recipe_id) VALUES (?,?)').run(req.uid, req.params.id);
  res.status(201).json({ ok: true });
});
app.delete('/api/favorites/:id', auth, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?').run(req.uid, req.params.id);
  res.json({ ok: true });
});
app.get('/api/favorites/ids', auth, (req, res) => {
  res.json(db.prepare('SELECT recipe_id FROM favorites WHERE user_id = ?').all(req.uid).map(x => x.recipe_id));
});

// ---------- Riwayat ----------
// Riwayat tontonan: 30 resep terakhir yang dibuka.
// Membuka resep yang sama memperbarui waktunya (ON CONFLICT), bukan dobel.
app.get('/api/history', auth, (req, res) => {
  res.json(db.prepare(`SELECT r.*, h.viewed_at FROM history h JOIN recipes r ON r.id = h.recipe_id
    WHERE h.user_id = ? ORDER BY h.viewed_at DESC LIMIT 30`).all(req.uid).map(r => ({ ...card(r), viewedAt: r.viewed_at })));
});
app.post('/api/history/:id', auth, (req, res) => {
  db.prepare(`INSERT INTO history (user_id, recipe_id) VALUES (?,?)
    ON CONFLICT(user_id, recipe_id) DO UPDATE SET viewed_at = CURRENT_TIMESTAMP`).run(req.uid, req.params.id);
  res.status(201).json({ ok: true });
});

// ---------- Media & video statis ----------
// Folder media/ disajikan statis: klip MP4 per langkah menu bawaan.
// Baris berikutnya memasang modul kreator (upload + HLS terenkripsi).
app.use('/media', express.static(path.join(__dirname, 'media')));
require('./creator')(app);

// ---------- Frontend statis ----------
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ada' }));

// Port dari environment (Railway mengisinya otomatis), lokal 3000.
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`DapurPintar jalan di http://localhost:${PORT}`));