const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname, 'data', 'dapurpintar.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'pengguna',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, -- NULL = resep bawaan
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  emoji TEXT,
  color TEXT,
  minutes INTEGER,
  level TEXT,
  ingredients TEXT NOT NULL,   -- JSON array
  steps TEXT NOT NULL          -- JSON array {title,text,time}
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recipe_id)
);
CREATE TABLE IF NOT EXISTS history (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  viewed_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recipe_id)
);
CREATE TABLE IF NOT EXISTS menu_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  day TEXT NOT NULL CHECK (day IN ('hari-ini','besok')),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

// Migrasi untuk database lama (versi sebelumnya belum punya kolom user_id)
if (!db.prepare('PRAGMA table_info(recipes)').all().some(c => c.name === 'user_id'))
  db.exec('ALTER TABLE recipes ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL');

if (db.prepare('SELECT COUNT(*) c FROM recipes').get().c === 0) {
  const ins = db.prepare(`INSERT INTO recipes (title,description,category,emoji,color,minutes,level,ingredients,steps)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  const seed = [
    ['Nasi Goreng Kampung', 'Nasi goreng sederhana dengan bumbu bawang, cabai, dan kecap. Cocok untuk menu praktis sehari-hari.', 'Lauk Utama', '🍳', '#ffe6da', 20, 'Mudah',
      ['Nasi putih 1 piring', '2 siung bawang putih', '3 siung bawang merah', '1 butir telur', 'Kecap manis', 'Garam & merica'],
      [['Siapkan bahan', 'Iris bawang merah dan bawang putih. Siapkan nasi dan bumbu.', '00:00-00:20'],
       ['Tumis bumbu', 'Tumis bawang hingga harum dan layu.', '00:20-00:45'],
       ['Masukkan telur dan nasi', 'Orak-arik telur, masukkan nasi, aduk rata.', '00:45-01:10'],
       ['Bumbui dan sajikan', 'Tambahkan kecap, garam, merica. Angkat dan sajikan.', '01:10-01:35']]],
    ['Ayam Teriyaki', 'Ayam teriyaki dengan saus gurih manis yang mudah dibuat di rumah.', 'Lauk Utama', '🍗', '#e8ecd9', 35, 'Sedang',
      ['300 g fillet ayam', '3 sdm kecap asin', '2 sdm madu', '1 sdm mirin', 'Jahe parut', 'Wijen'],
      [['Marinasi ayam', 'Rendam ayam dengan kecap asin dan jahe 10 menit.', '00:00-00:20'],
       ['Panggang ayam', 'Panggang di wajan hingga kecokelatan.', '00:20-00:50'],
       ['Buat saus', 'Campur madu, mirin, dan sisa marinasi, masak hingga kental.', '00:50-01:15'],
       ['Sajikan', 'Siram saus, taburi wijen.', '01:15-01:35']]],
    ['Pancake Lembut', 'Pancake lembut untuk sarapan atau camilan dengan bahan sederhana.', 'Sarapan', '🥞', '#fff0c2', 25, 'Mudah',
      ['150 g tepung terigu', '1 butir telur', '200 ml susu', '1 sdt baking powder', '2 sdm gula', 'Mentega'],
      [['Campur kering', 'Aduk tepung, gula, dan baking powder.', '00:00-00:20'],
       ['Campur basah', 'Kocok telur dan susu, tuang ke adonan kering.', '00:20-00:45'],
       ['Panggang', 'Tuang adonan ke wajan, balik saat muncul gelembung.', '00:45-01:15'],
       ['Sajikan', 'Tumpuk dan beri mentega atau madu.', '01:15-01:30']]],
    ['Tumis Kangkung Bawang Putih', 'Tumisan sayur cepat dengan aroma bawang putih yang kuat.', 'Tumis', '🥬', '#e3f1dc', 15, 'Mudah',
      ['1 ikat kangkung', '4 siung bawang putih', '2 cabai merah', 'Saus tiram', 'Garam'],
      [['Cuci dan potong', 'Cuci dan potong kangkung.', '00:00-00:20'],
       ['Tumis bumbu', 'Tumis bawang putih dan cabai.', '00:20-00:40'],
       ['Masukkan kangkung', 'Masukkan kangkung, aduk api besar.', '00:40-01:00'],
       ['Bumbui', 'Tambah saus tiram dan garam, sajikan.', '01:00-01:15']]],
    ['Soto Ayam', 'Soto ayam berkuah kuning yang hangat dan segar.', 'Berkuah', '🍲', '#ffe9b8', 45, 'Sedang',
      ['500 g ayam', '1 liter air', 'Kunyit, jahe, serai', 'Bawang merah & putih', 'Soun', 'Daun bawang'],
      [['Rebus ayam', 'Rebus ayam hingga empuk, suwir.', '00:00-00:30'],
       ['Haluskan bumbu', 'Haluskan dan tumis bumbu hingga harum.', '00:30-01:00'],
       ['Satukan', 'Masukkan bumbu ke kuah, masak 15 menit.', '01:00-01:30'],
       ['Sajikan', 'Tata soun, ayam, siram kuah.', '01:30-02:00']]],
    ['Tempe Goreng Tepung', 'Camilan gorengan renyah yang cepat dibuat.', 'Gorengan', '🥟', '#fde3c8', 20, 'Mudah',
      ['1 papan tempe', '100 g tepung bumbu', 'Air es', 'Minyak goreng'],
      [['Iris tempe', 'Iris tempe tipis.', '00:00-00:15'],
       ['Buat adonan', 'Campur tepung dengan air es.', '00:15-00:30'],
       ['Goreng', 'Celup dan goreng hingga keemasan.', '00:30-01:00'],
       ['Tiriskan', 'Tiriskan dan sajikan hangat.', '01:00-01:10']]],
  ];
  const tx = db.transaction(() => seed.forEach(r => ins.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6],
    JSON.stringify(r[7]), JSON.stringify(r[8].map(s => ({ title: s[0], text: s[1], time: s[2] }))))));
  tx();
}
module.exports = db;
