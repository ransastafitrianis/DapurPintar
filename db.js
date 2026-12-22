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
// Baca: "konstan Database, isinya library better-sqlite3 dari npm buat database SQLite"
const Database = require('better-sqlite3');
// Baca: "konstan path, isinya library bawaan Node buat alamat folder dan file"
const path = require('path');
// db.js: satu-satunya pintu ke database SQLite (file data/dapurpintar.db).
// SQLite dipilih karena ringan, satu file, cukup untuk skala tugas besar.
// WAL = mode jurnal supaya baca/tulis tidak saling mengunci;
// foreign_keys ON = relasi antar tabel dijaga database.
// Baca: "konstan db, isinya koneksi ke file database SQLite di folder data"
const db = new Database(path.join(__dirname, 'data', 'dapurpintar.db'));
// Baca: "atur mode jurnal WAL, supaya baca dan tulis tidak saling mengunci"
db.pragma('journal_mode = WAL');
// Baca: "nyalakan foreign key, relasi antar tabel dijaga database"
db.pragma('foreign_keys = ON');

// Skema tabel:
//  users     akun; password_hash = hasil hash bcrypt, bukan password asli
//  recipes   resep; ingredients & steps disimpan sebagai teks JSON
//            (user_id NULL artinya resep bawaan kelompok)
//  favorites resep favorit per pengguna
//  history   riwayat tontonan per pengguna
//  menu_plan rencana menu hari-ini/besok
// ON DELETE CASCADE: pengguna/resep dihapus, data ikutannya ikut terhapus.
// Baca: "jalankan perintah SQL ini: buat tabel pengguna, resep, favorit, riwayat, dan rencana menu kalau belum ada"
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
// Baca: "kalau database lama belum punya kolom user_id, tambahkan kolomnya, ini migrasi"
if (!db.prepare('PRAGMA table_info(recipes)').all().some(c => c.name === 'user_id'))
  db.exec('ALTER TABLE recipes ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL');


// Menu final Pancake/Soto/Tempe (18 Des 2026): perbarui resep bawaan yang masih
// versi awal (4 langkah) di database yang sudah jalan, tanpa menghapus database.
// Data menu final Pancake/Soto/Tempe: dipakai memperbarui resep bawaan
// lama di database yang sudah jalan, tanpa menghapus database-nya.
// Baca: "konstan MENU_FINAL, isinya data final Pancake, Soto, dan Tempe buat memperbarui resep bawaan lama"
const MENU_FINAL = {
  "Pancake Lembut": {
    "description": "Pancake lembut (6 keping kecil) untuk sarapan atau camilan, disajikan dengan mentega dan madu atau potongan buah.",
    "minutes": 20,
    "ingredients": [
      "150 g tepung terigu",
      "1 sdt baking powder",
      "2 sdm gula pasir",
      "¼ sdt garam",
      "1 butir telur",
      "180 ml susu cair",
      "2 sdm mentega cair",
      "½ sdt vanila",
      "Madu / buah untuk topping"
    ],
    "steps": [
      {
        "title": "Siapkan bahan",
        "text": "Siapkan tepung, telur, susu, dan mentega cair.",
        "time": "00:00-00:15"
      },
      {
        "title": "Campur bahan kering",
        "text": "Aduk tepung, baking powder, gula, dan garam hingga rata.",
        "time": "00:15-00:35"
      },
      {
        "title": "Campur adonan",
        "text": "Kocok telur, susu, mentega cair, dan vanila, tuang ke bahan kering, aduk seperlunya saja (jangan overmix), diamkan 5 menit.",
        "time": "00:35-01:05"
      },
      {
        "title": "Panggang pancake",
        "text": "Tuang 1 sendok sayur adonan ke wajan anti lengket api kecil, balik saat muncul gelembung di permukaan, panggang sisi satunya ±1 menit.",
        "time": "01:05-01:40"
      },
      {
        "title": "Sajikan",
        "text": "Tumpuk pancake, beri mentega dan madu atau buah.",
        "time": "01:40-01:55"
      }
    ]
  },
  "Soto Ayam": {
    "description": "Soto ayam kuah kuning (4 porsi) dengan suwiran ayam, soun, tauge, dan telur rebus, dilengkapi bawang goreng, jeruk nipis, dan sambal.",
    "minutes": 45,
    "ingredients": [
      "500 g ayam (dada/paha)",
      "1,5 liter air",
      "6 siung bawang merah",
      "4 siung bawang putih",
      "3 butir kemiri",
      "2 cm kunyit",
      "2 cm jahe",
      "2 batang serai, geprek",
      "3 lembar daun jeruk",
      "2 cm lengkuas, geprek",
      "Garam, gula, dan merica secukupnya",
      "50 g soun, seduh air panas",
      "100 g tauge, seduh sebentar",
      "2 butir telur rebus",
      "Daun bawang, seledri, dan bawang goreng",
      "Jeruk nipis dan sambal untuk pelengkap"
    ],
    "steps": [
      {
        "title": "Rebus ayam",
        "text": "Rebus ayam dalam 1,5 liter air hingga empuk, angkat ayamnya, saring kaldunya.",
        "time": "00:00-00:30"
      },
      {
        "title": "Haluskan bumbu",
        "text": "Haluskan bawang merah, bawang putih, kemiri, kunyit, dan jahe.",
        "time": "00:30-00:55"
      },
      {
        "title": "Tumis bumbu",
        "text": "Tumis bumbu halus bersama serai, daun jeruk, dan lengkuas hingga harum dan matang.",
        "time": "00:55-01:20"
      },
      {
        "title": "Buat kuah soto",
        "text": "Masukkan tumisan bumbu ke kaldu, bumbui garam, gula, dan merica, masak ±15 menit agar meresap.",
        "time": "01:20-01:45"
      },
      {
        "title": "Suwir ayam & siapkan pelengkap",
        "text": "Suwir ayam, seduh soun dan tauge, iris daun bawang dan seledri.",
        "time": "01:45-02:05"
      },
      {
        "title": "Sajikan",
        "text": "Tata soun, tauge, dan suwiran ayam di mangkuk, siram kuah panas, beri telur rebus, bawang goreng, dan perasan jeruk nipis.",
        "time": "02:05-02:25"
      }
    ]
  },
  "Tempe Goreng Tepung": {
    "description": "Tempe goreng tepung renyah (1 papan tempe) dengan adonan tepung berbumbu ketumbar dan daun bawang, enak dimakan hangat dengan cabai rawit atau sambal kecap.",
    "minutes": 20,
    "ingredients": [
      "1 papan tempe (±300 g)",
      "100 g tepung terigu",
      "2 sdm tepung beras",
      "1 sdm tepung maizena",
      "2 siung bawang putih, haluskan",
      "1 sdt ketumbar bubuk",
      "½ sdt kunyit bubuk",
      "1 sdt garam",
      "½ sdt kaldu bubuk",
      "1 batang daun bawang, iris tipis",
      "±150 ml air es",
      "Minyak untuk menggoreng"
    ],
    "steps": [
      {
        "title": "Iris tempe",
        "text": "Iris tempe tipis-tipis agar renyah, jangan terlalu tebal.",
        "time": "00:00-00:15"
      },
      {
        "title": "Campur tepung kering",
        "text": "Campur terigu, tepung beras, maizena, ketumbar, kunyit, garam, dan kaldu bubuk.",
        "time": "00:15-00:35"
      },
      {
        "title": "Buat adonan",
        "text": "Masukkan bawang putih halus dan daun bawang, tuang air es sedikit demi sedikit hingga adonan kentalnya pas (tidak terlalu encer).",
        "time": "00:35-01:00"
      },
      {
        "title": "Celup dan goreng",
        "text": "Celupkan tempe ke adonan, goreng di minyak panas api sedang hingga kuning keemasan dan renyah.",
        "time": "01:00-01:35"
      },
      {
        "title": "Tiriskan dan sajikan",
        "text": "Tiriskan di atas tisu dapur, sajikan hangat dengan cabai rawit atau sambal kecap.",
        "time": "01:35-01:50"
      }
    ]
  }
};
// Baca: "ulangi untuk tiap menu final, perbarui resep bawaannya kalau masih versi lama 4 langkah"
for (const [title, m] of Object.entries(MENU_FINAL)) {
  const r = db.prepare('SELECT id, steps FROM recipes WHERE title = ? AND user_id IS NULL').get(title);
  if (r && JSON.parse(r.steps).length === 4)
    db.prepare('UPDATE recipes SET description = ?, minutes = ?, ingredients = ?, steps = ? WHERE id = ?')
      .run(m.description, m.minutes, JSON.stringify(m.ingredients), JSON.stringify(m.steps), r.id);
}

// Baca: "kalau tabel resep masih kosong, masukkan data awal 6 menu bawaan"
if (db.prepare('SELECT COUNT(*) c FROM recipes').get().c === 0) {
  // Baca: "konstan ins, isinya perintah SQL siap pakai buat memasukkan satu resep"
  const ins = db.prepare(`INSERT INTO recipes (title,description,category,emoji,color,minutes,level,ingredients,steps)
    VALUES (?,?,?,?,?,?,?,?,?)`);
// Seed = data awal 6 menu bawaan. Hanya dimasukkan kalau tabel recipes
// masih kosong, jadi menjalankan ulang server tidak menggandakan menu.
  // Baca: "konstan seed, isinya data awal 6 menu bawaan beserta bahan dan langkahnya"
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
    ['Pancake Lembut', 'Pancake lembut (6 keping kecil) untuk sarapan atau camilan, disajikan dengan mentega dan madu atau potongan buah.', 'Sarapan', '🥞', '#fff0c2', 20, 'Mudah',
      ['150 g tepung terigu',
       '1 sdt baking powder',
       '2 sdm gula pasir',
       '¼ sdt garam',
       '1 butir telur',
       '180 ml susu cair',
       '2 sdm mentega cair',
       '½ sdt vanila',
       'Madu / buah untuk topping'],
      [['Siapkan bahan', 'Siapkan tepung, telur, susu, dan mentega cair.', '00:00-00:15'],
       ['Campur bahan kering', 'Aduk tepung, baking powder, gula, dan garam hingga rata.', '00:15-00:35'],
       ['Campur adonan', 'Kocok telur, susu, mentega cair, dan vanila, tuang ke bahan kering, aduk seperlunya saja (jangan overmix), diamkan 5 menit.', '00:35-01:05'],
       ['Panggang pancake', 'Tuang 1 sendok sayur adonan ke wajan anti lengket api kecil, balik saat muncul gelembung di permukaan, panggang sisi satunya ±1 menit.', '01:05-01:40'],
       ['Sajikan', 'Tumpuk pancake, beri mentega dan madu atau buah.', '01:40-01:55']]],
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
    ['Soto Ayam', 'Soto ayam kuah kuning (4 porsi) dengan suwiran ayam, soun, tauge, dan telur rebus, dilengkapi bawang goreng, jeruk nipis, dan sambal.', 'Berkuah', '🍲', '#ffe9b8', 45, 'Sedang',
      ['500 g ayam (dada/paha)',
       '1,5 liter air',
       '6 siung bawang merah',
       '4 siung bawang putih',
       '3 butir kemiri',
       '2 cm kunyit',
       '2 cm jahe',
       '2 batang serai, geprek',
       '3 lembar daun jeruk',
       '2 cm lengkuas, geprek',
       'Garam, gula, dan merica secukupnya',
       '50 g soun, seduh air panas',
       '100 g tauge, seduh sebentar',
       '2 butir telur rebus',
       'Daun bawang, seledri, dan bawang goreng',
       'Jeruk nipis dan sambal untuk pelengkap'],
      [['Rebus ayam', 'Rebus ayam dalam 1,5 liter air hingga empuk, angkat ayamnya, saring kaldunya.', '00:00-00:30'],
       ['Haluskan bumbu', 'Haluskan bawang merah, bawang putih, kemiri, kunyit, dan jahe.', '00:30-00:55'],
       ['Tumis bumbu', 'Tumis bumbu halus bersama serai, daun jeruk, dan lengkuas hingga harum dan matang.', '00:55-01:20'],
       ['Buat kuah soto', 'Masukkan tumisan bumbu ke kaldu, bumbui garam, gula, dan merica, masak ±15 menit agar meresap.', '01:20-01:45'],
       ['Suwir ayam & siapkan pelengkap', 'Suwir ayam, seduh soun dan tauge, iris daun bawang dan seledri.', '01:45-02:05'],
       ['Sajikan', 'Tata soun, tauge, dan suwiran ayam di mangkuk, siram kuah panas, beri telur rebus, bawang goreng, dan perasan jeruk nipis.', '02:05-02:25']]],
    ['Tempe Goreng Tepung', 'Tempe goreng tepung renyah (1 papan tempe) dengan adonan tepung berbumbu ketumbar dan daun bawang, enak dimakan hangat dengan cabai rawit atau sambal kecap.', 'Gorengan', '🥟', '#fde3c8', 20, 'Mudah',
      ['1 papan tempe (±300 g)',
       '100 g tepung terigu',
       '2 sdm tepung beras',
       '1 sdm tepung maizena',
       '2 siung bawang putih, haluskan',
       '1 sdt ketumbar bubuk',
       '½ sdt kunyit bubuk',
       '1 sdt garam',
       '½ sdt kaldu bubuk',
       '1 batang daun bawang, iris tipis',
       '±150 ml air es',
       'Minyak untuk menggoreng'],
      [['Iris tempe', 'Iris tempe tipis-tipis agar renyah, jangan terlalu tebal.', '00:00-00:15'],
       ['Campur tepung kering', 'Campur terigu, tepung beras, maizena, ketumbar, kunyit, garam, dan kaldu bubuk.', '00:15-00:35'],
       ['Buat adonan', 'Masukkan bawang putih halus dan daun bawang, tuang air es sedikit demi sedikit hingga adonan kentalnya pas (tidak terlalu encer).', '00:35-01:00'],
       ['Celup dan goreng', 'Celupkan tempe ke adonan, goreng di minyak panas api sedang hingga kuning keemasan dan renyah.', '01:00-01:35'],
       ['Tiriskan dan sajikan', 'Tiriskan di atas tisu dapur, sajikan hangat dengan cabai rawit atau sambal kecap.', '01:35-01:50']]],
  ];
// Transaction: semua menu seed masuk sekaligus atau tidak sama sekali,
// supaya database tidak setengah terisi kalau ada yang gagal di tengah.
  // Baca: "konstan tx, isinya transaksi, semua menu seed masuk sekaligus atau tidak sama sekali"
  const tx = db.transaction(() => seed.forEach(r => ins.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6],
    JSON.stringify(r[7]), JSON.stringify(r[8].map(s => ({ title: s[0], text: s[1], time: s[2] }))))));
  tx();
}
// Baca: "file ini mengekspor db, jadi file lain bisa meminjam koneksi databasenya"
module.exports = db;
