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
    ['Nasi Goreng Kampung', 'Resep Nasi Goreng Kampung (1 porsi) dengan bumbu ulek bawang, cabai rawit hijau, terasi, dan pelengkap telur mata sapi serta kerupuk.', 'Lauk Utama', '🍳', '#ffe6da', 15, 'Mudah',
      ['300 gr nasi putih', '2 butir telur', '30 gr selada air/kangkung', '½ sdt gula pasir', '3 sdm minyak',
       '4 siung bawang putih', '7 siung bawang merah', '½ sdt terasi', '35 buah cabai rawit hijau',
       '¼ sdt lada putih butir', '1 sdt garam', '1 sdt kaldu jamur', 'Kerupuk', 'Telur mata sapi'],
      [['Persiapan bahan', 'Siapkan seluruh bahan utama, bumbu halus, dan pelengkap.', '00:00-02:11'],
       ['Menghaluskan bumbu', 'Ulek bawang putih, garam, kaldu jamur, dan lada putih butir hingga halus; lalu ulek kasar bawang merah, rawit hijau, dan terasi.', '02:11-03:06'],
       ['Menumis bumbu', 'Tumis bumbu halus hingga wangi.', '03:06-03:33'],
       ['Menambah bahan lainnya', 'Masukkan telur dan aduk rata, lalu masukkan nasi dan gula pasir, masak hingga wangi; tambahkan selada air dan masak sesaat.', '03:33-04:20'],
       ['Menggoreng telur', 'Goreng telur mata sapi sebagai pelengkap.', '04:20-04:26'],
       ['Hidangan siap dan serving', 'Sajikan nasi goreng kampung hangat bersama telur mata sapi dan kerupuk.', '04:26-06:25']]],
    ['Ayam Teriyaki', 'Resep chicken teriyaki dua gaya (panggang dan tumis) dengan pelengkap nasi putih, brokoli rebus, dan wijen putih.', 'Lauk Utama', '🍗', '#e8ecd9', 35, 'Sedang',
      ['4 pcs paha ayam filet dengan kulit (±750 g)', '8 sdm saus teriyaki (marinasi)', '½ buah jeruk nipis', '¼ sdt merica', '2 sdm maizena', '3 siung bawang putih, geprek',
       '100 ml air', '50 gr saus teriyaki (panggang)', '½ sdm mentega tawar (opsional, panggang)',
       '3 siung bawang putih (tumis)', '½ buah bawang bombai', '½ sdm mentega tawar (opsional, tumis)', '50 gr saus teriyaki (tumis)',
       'Nasi putih', 'Brokoli rebus', 'Wijen putih', 'Minyak goreng'],
      [['Persiapan bahan', 'Siapkan dan tata seluruh bahan marinasi, bahan panggang, bahan tumis, serta pelengkap.', '01:21-02:23'],
       ['Marinasi ayam', 'Bumbui paha ayam filet dengan jeruk nipis, bawang putih geprek, merica, maizena, dan saus teriyaki, aduk rata lalu diamkan minimal 2 jam atau semalaman di kulkas.', '02:23-03:45'],
       ['Panggang chicken teriyaki', 'Panaskan sedikit minyak lalu masak ayam hingga kecokelatan di semua sisi, tambahkan air dan saus teriyaki, tutup dan masak 5 menit di api sedang, beri mentega sesaat.', '03:45-05:45'],
       ['Tumis chicken teriyaki', 'Iris bawang putih, bawang bombai tebal, dan potong ayam; tumis bawang putih lalu ayam di api besar hingga sedikit kecokelatan, masukkan bawang bombai, saus teriyaki, dan mentega.', '05:45-07:22'],
       ['Hidangan siap dan serving', 'Sajikan chicken teriyaki hangat bersama nasi putih, brokoli rebus, dan taburan wijen putih.', '07:22-08:30']]],
    ['Pancake Lembut', 'Pancake lembut untuk sarapan atau camilan dengan bahan sederhana.', 'Sarapan', '🥞', '#fff0c2', 25, 'Mudah',
      ['150 g tepung terigu', '1 butir telur', '200 ml susu', '1 sdt baking powder', '2 sdm gula', 'Mentega'],
      [['Campur kering', 'Aduk tepung, gula, dan baking powder.', '00:00-00:20'],
       ['Campur basah', 'Kocok telur dan susu, tuang ke adonan kering.', '00:20-00:45'],
       ['Panggang', 'Tuang adonan ke wajan, balik saat muncul gelembung.', '00:45-01:15'],
       ['Sajikan', 'Tumpuk dan beri mentega atau madu.', '01:15-01:30']]],
    ['Tumis Kangkung Bawang Putih', 'Tumisan sayur cepat dengan aroma bawang putih yang kuat.', 'Tumis', '🥬', '#e3f1dc', 15, 'Mudah',
      ['1 ikat kangkung', '2 siung bawang merah', '1 siung bawang putih', '5 buah cabai rawit',
       '75 ml air', '1 sdm saus tiram', '½ sdt gula', '¼ sdt garam', '¼ sdt penyedap rasa',
       '¼ sdt terasi sangrai', 'Minyak goreng'],
      [['Iris bumbu', 'Iris tipis bawang merah dan bawang putih, lalu potong menyerong cabai rawit.', '00:00-00:57'],
       ['Tumis duo bawang', 'Panaskan minyak lalu tumis bawang merah dan bawang putih hingga harum.', '00:58-01:20'],
       ['Tumis cabai', 'Masukkan potongan cabai rawit dan tumis hingga layu.', '01:21-01:35'],
       ['Bumbui kuah', 'Tuangkan air, lalu tambahkan gula, garam, penyedap rasa, terasi sangrai, dan saus tiram, aduk rata.', '01:36-02:05'],
       ['Masak kangkung', 'Masukkan kangkung, aduk cepat dengan api besar hingga layu dan tetap hijau.', '02:06-02:28'],
       ['Koreksi rasa & sajikan', 'Koreksi rasa, matikan api, lalu sajikan tumis kangkung.', '02:29-02:45']]],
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
