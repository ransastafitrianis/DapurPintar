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
// Modul Kreator & Distribusi Video (bagian Naima).
// Dipasang dari server.js dengan satu baris:  require('./creator')(app);
// Alur: unggah -> potong per langkah -> normalisasi audio -> bitrate ladder -> HLS segmen 4 dtk -> AES-128.
// Baca: "konstan path, isinya library bawaan Node buat ngurus alamat folder dan file"
const path = require('path');
// Baca: "konstan fs, isinya library bawaan Node buat baca-tulis file"
const fs = require('fs');
// Baca: "konstan crypto, isinya library bawaan Node buat bikin kunci enkripsi acak"
const crypto = require('crypto');
// Baca: "konstan spawn, isinya alat bawaan Node buat menjalankan program luar, ini yang nanti manggil FFmpeg"
const { spawn } = require('child_process');
// Baca: "konstan express, isinya library dari npm buat bikin server dan endpoint"
const express = require('express');
// Baca: "konstan jwt, isinya library dari npm buat bikin dan memeriksa token login"
const jwt = require('jsonwebtoken');
// Baca: "konstan multer, isinya library dari npm buat menerima upload file"
const multer = require('multer');
// Baca: "konstan db, isinya file db.js buatan kami sendiri, tandanya ada titik garis miring di depan"
const db = require('./db');

// Baca: "konstan SECRET, isinya kunci rahasia buat tanda tangan token, diambil dari file .env"
const SECRET = process.env.JWT_SECRET || 'dev-secret-ganti-di-env';
// Baca: "konstan ROOT, MEDIA, UP, isinya alamat folder penyimpanan, media hasil proses, dan upload mentah"
const ROOT = path.join(__dirname, 'storage'), MEDIA = path.join(ROOT, 'media'), UP = path.join(ROOT, 'uploads');
[MEDIA, UP].forEach((d) => fs.mkdirSync(d, { recursive: true }));
// Multer = penjaga pintu upload. Batas 500 MB supaya file raksasa tidak
// membebani server. Kalau dosen tanya batas unggah, jawab angka ini.
// Baca: "konstan upload, isinya aturan upload pakai multer, batasnya 500 MB"
const upload = multer({ dest: UP, limits: { fileSize: 500 * 1024 * 1024 } });
// [tinggi, CRF, bitrate audio, perkiraan BANDWIDTH di master playlist]
// Sesuai proposal: bitrate ladder 360p, 480p, 720p (tidak pernah upscale dari sumber).
// Baca: "konstan LADDER, isinya daftar tiga kualitas video 360, 480, 720, tiap baris isinya tinggi, CRF, bitrate audio, bandwidth"
const LADDER = [[360, 28, '64k', 800000], [480, 27, '96k', 1400000], [720, 25, '128k', 2800000]];
// Baca: "konstan CAT, isinya daftar kategori resep beserta emoji dan warna kartunya"
const CAT = { 'Lauk Utama': ['🍛', '#ffe6da'], 'Sarapan': ['🥞', '#fff0c2'], 'Berkuah': ['🍲', '#ffe9b8'],
  'Gorengan': ['🥟', '#fde3c8'], 'Tumis': ['🥬', '#e3f1dc'] };
// Baca: "pekerjaan mmss, masukannya detik, keluarannya format menit titik dua detik, misalnya 90 jadi 01:30"
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');

// Tabel video_steps: satu baris per langkah video kreator.
// status = pending/processing/ready/failed, key_hex = kunci AES-128 langkah itu,
// start_s/end_s = penanda waktu mulai-selesai yang diisi kreator.
// Baca: "buat tabel video_steps kalau belum ada, satu baris untuk tiap langkah video kreator"
db.exec(`CREATE TABLE IF NOT EXISTS video_steps (
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  no INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', error TEXT, key_hex TEXT,
  start_s REAL, end_s REAL, PRIMARY KEY (recipe_id, no))`);

// run() menjalankan program luar (FFmpeg/FFprobe) dari Node.
// Janjinya: berhasil -> kembalikan output, gagal -> lempar error yang jelas.
// Baca: "pekerjaan run, masukannya nama program dan daftar perintahnya, dia menjalankan program luar kayak FFmpeg dan menunggu hasilnya"
const run = (cmd, args) => new Promise((ok, no) => {
  const p = spawn(cmd, args); let out = '', err = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { err = (err + d).slice(-1500); });
  p.on('error', () => no(new Error(`${cmd} tidak ditemukan. Pasang FFmpeg dan pastikan ada di PATH.`)));
  p.on('close', (c) => (c === 0 ? ok(out) : no(new Error(`${cmd} gagal: ${err}`))));
});

// probe() = memeriksa video sumber pakai FFprobe sebelum diolah:
// berapa durasinya, setinggi apa gambarnya, ada suaranya atau tidak.
// Baca: "pekerjaan async probe, masukannya file video, dia memeriksa durasi, tinggi gambar, dan ada suaranya atau tidak pakai ffprobe"
async function probe(f) {
  const j = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f]));
  const v = j.streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error('File tidak berisi stream video.');
  return { dur: parseFloat(j.format.duration) || 0, h: v.height, audio: j.streams.some((s) => s.codec_type === 'audio') };
}

// ===== processStep: JANTUNG pipeline, mengolah SATU langkah video =====
// rid=id resep, no=nomor langkah, src=file sumber, info=hasil probe,
// start/end=penanda waktu langkah ini. Hasilnya folder HLS terenkripsi.
// Baca: "pekerjaan async processStep, ini jantungnya, masukannya id resep, nomor langkah, file sumber, info video, waktu mulai, waktu selesai, dia mengolah satu langkah video"
async function processStep(rid, no, src, info, start, end) {
  const dir = path.join(MEDIA, `recipe_${rid}`, `step_${no}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // Durasi langkah = sampai dikurangi mulai (dibatasi durasi asli video).
  // Kalau hasilnya nol/negatif, penanda waktunya salah -> langsung error,
  // jangan memotong angin.
  // Baca: "konstan dur, isinya durasi langkah, waktu selesai dikurangi waktu mulai"
  const dur = Math.min(end, info.dur) - start;
  // Baca: "kalau durasinya nol atau negatif, penanda waktunya salah, berhenti dan kasih error"
  if (dur <= 0) throw new Error('Penanda waktu berada di luar durasi video.');
  // Kunci disimpan di DB. File kunci sementara ada di folder uploads (bukan folder media yang publik).
  // Kunci AES-128: 16 byte acak = 128 bit. Tiap langkah kuncinya BEDA,
  // jadi membobol satu langkah tidak membuka langkah lain.
  // Baca: "konstan key, isinya kunci AES-128 acak 16 byte, beda untuk tiap langkah"
  const key = crypto.randomBytes(16);
  const keyFile = path.join(UP, `key_${rid}_${no}`), keyInfo = path.join(UP, `keyinfo_${rid}_${no}`);
  fs.writeFileSync(keyFile, key);
  fs.writeFileSync(keyInfo, `/api/creator/keys/${rid}/${no}\n${keyFile}\n${crypto.randomBytes(16).toString('hex')}\n`);
  // Pilih kualitas ladder yang TIDAK melebihi tinggi sumber (tanpa upscale).
  // Video 480p hanya dibuatkan 360p+480p; upscale cuma mengarang piksel,
  // file membesar tapi kualitas tidak bertambah.
  // Baca: "konstan rends, isinya daftar kualitas yang sudah disaring, hanya yang tingginya tidak melebihi tinggi video sumber, supaya tidak upscale"
  const rends = LADDER.filter((l) => l[0] <= info.h);
  if (!rends.length) rends.push([Math.max(144, Math.floor(info.h / 2) * 2), 28, '64k', 400000]); // sumber <360p: setinggi sumbernya saja, jangan upscale
  try {
    // Loop per kualitas: FFmpeg dijalankan sekali untuk tiap rendisi.
    // Arti flag penting (ini yang paling mungkin ditanya):
    //  -ss + -t        potong dari detik mulai, selama durasi langkah
    //  scale=-2:H      kecilkan ke tinggi H, lebar otomatis proporsional
    //  libx264 + -crf  encode H.264; CRF makin kecil = makin bagus & besar
    //                  (720p CRF 25, 480p 27, 360p 28)
    //  force_key_frames keyframe tiap 4 detik, potongan segmen jadi rapi
    //  loudnorm I=-16  samakan volume semua klip ke -16 LUFS (standar streaming)
    //  aac             audio AAC, paling kompatibel HLS di browser
    //                  (fallback Opus di proposal)
    //  -f hls, hls_time 4  kemas jadi HLS segmen 4 detik (seg_000.ts, dst)
    //  hls_key_info_file   segmen dienkripsi AES-128 dengan kunci di atas
    // Baca: "ulangi untuk tiap kualitas yang lolos, h itu tinggi video, crf kualitas encode, ab bitrate audio"
    for (const [h, crf, ab] of rends) {
      const out = path.join(dir, `${h}p`); fs.mkdirSync(out);
      // Baca: "jalankan FFmpeg dan tunggu sampai selesai: potong langkahnya, kecilkan gambar, kompres libx264 pakai CRF, samakan suara loudnorm, kemas jadi HLS segmen 4 detik terenkripsi AES-128"
      await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(start), '-i', src, '-t', String(dur),
        '-vf', `scale=-2:${h}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p',
        '-force_key_frames', 'expr:gte(t,n_forced*4)',
        ...(info.audio ? ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', ab, '-ar', '48000'] : ['-an']),
        '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod', '-hls_key_info_file', keyInfo,
        '-hls_segment_filename', path.join(out, 'seg_%03d.ts'), path.join(out, 'index.m3u8')]);
    }
    // master.m3u8 = playlist induk berisi daftar kualitas + bandwidth.
    // Pemutar membacanya untuk memilih kualitas sesuai koneksi
    // (adaptive bitrate): koneksi kencang 720p, lemot turun 360p.
    // Baca: "tulis file master.m3u8, playlist induk berisi daftar kualitas, dibaca pemutar buat memilih kualitas sesuai koneksi"
    fs.writeFileSync(path.join(dir, 'master.m3u8'), '#EXTM3U\n#EXT-X-VERSION:3\n' + rends.map(([h, , , bw]) =>
      `#EXT-X-STREAM-INF:BANDWIDTH=${bw},RESOLUTION=${Math.round((h * 16) / 9 / 2) * 2}x${h}\n${h}p/index.m3u8`).join('\n') + '\n');
  } finally { fs.rmSync(keyFile, { force: true }); fs.rmSync(keyInfo, { force: true }); }
  // Kembalikan kunci sebagai teks hex untuk disimpan di database.
  // File kunci sementara sudah dihapus di finally; kunci hanya bisa
  // diambil lewat endpoint ber-JWT di bawah.
  // Baca: "pekerjaan selesai, kembalikan kuncinya dalam bentuk teks hex buat disimpan di database"
  return key.toString('hex');
}

// processRecipe: mengolah SEMUA langkah satu resep bergiliran.
// Status tiap langkah diperbarui di DB (processing -> ready/failed)
// supaya dashboard kreator bisa menampilkan progresnya.
// Baca: "pekerjaan async processRecipe, masukannya id resep, file sumber, dan semua langkahnya, dia mengolah semua langkah satu resep bergiliran"
async function processRecipe(rid, src, steps) {
  const set = db.prepare('UPDATE video_steps SET status=?, key_hex=?, error=? WHERE recipe_id=? AND no=?');
  try {
    const info = await probe(src);
    for (const s of steps) {
      set.run('processing', null, null, rid, s.no);
      try { set.run('ready', await processStep(rid, s.no, src, info, s.start, s.end), null, rid, s.no); }
      catch (e) { set.run('failed', null, String(e.message).slice(0, 500), rid, s.no); }
    }
  } catch (e) {
    db.prepare("UPDATE video_steps SET status='failed', error=? WHERE recipe_id=? AND status!='ready'").run(String(e.message).slice(0, 500), rid);
  } finally { fs.rmSync(src, { force: true }); }
}

// auth = satpam endpoint: periksa token JWT di header Authorization.
// Token sah -> id pengguna disimpan di req.uid, lanjut. Tidak sah -> 401.
// Baca: "pekerjaan auth, satpam endpoint, masukannya permintaan, jawaban, dan lanjut, dia memeriksa token JWT, kalau tidak sah ditolak 401"
const auth = (req, res, next) => {
  try { req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id; next(); }
  catch { res.status(401).json({ error: 'Silakan masuk terlebih dahulu' }); }
};
// Baca: "pekerjaan recStatus, masukannya baris status langkah, keluarannya status resep: tanpa-video, processing, failed, atau ready"
const recStatus = (rows) => !rows.length ? 'tanpa-video'
  : rows.some((r) => r.status === 'pending' || r.status === 'processing') ? 'processing'
  : rows.some((r) => r.status === 'failed') ? 'failed' : 'ready';

// Baca: "file ini diekspor sebagai pekerjaan yang menerima app, isinya semua endpoint kreator di bawah ini"
module.exports = (app) => {
  // Baca: "folder media disajikan statis, isinya segmen terenkripsi dan playlist, kuncinya tidak ada di sini"
  app.use('/media', express.static(MEDIA)); // segmen .ts terenkripsi + playlist (kunci tidak ada di sini)

  // Endpoint unggah resep kreator: terima video + data resep + penanda
  // waktu tiap langkah, validasi semuanya, simpan resep ke DB, lalu
  // jawab 202 (diterima) dan proses videonya di latar belakang
  // supaya pengguna tidak menunggu FFmpeg selesai.
  // Baca: "kalau ada yang KIRIM data ke alamat upload resep kreator, periksa login dulu, terima file videonya, lalu kerjakan begini"
  app.post('/api/creator/recipes', auth, upload.single('video'), (req, res) => {
    const f = req.file, b = req.body || {};
    const bad = (m) => { if (f) fs.rmSync(f.path, { force: true }); return res.status(400).json({ error: m }); };
    let steps; try { steps = JSON.parse(b.steps); } catch { steps = null; }
    const ing = String(b.ingredients || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const title = String(b.title || '').trim();
    if (!f) return bad('Video wajib dipilih');
    if (!title) return bad('Judul resep wajib diisi');
    if (!ing.length) return bad('Isi minimal satu bahan');
    if (!Array.isArray(steps) || !steps.length) return bad('Isi minimal satu langkah');
    for (const [i, s] of steps.entries())
      if (!String(s.title || '').trim() || !(s.start >= 0) || !(s.end > s.start)) return bad(`Langkah ${i + 1}: judul wajib diisi dan waktu sampai harus lebih besar dari mulai`);
    const cat = CAT[b.category] ? b.category : 'Lauk Utama';
    const timed = steps.map((s) => ({ title: String(s.title).trim(), text: String(s.text || '').trim(), time: `${mmss(s.start)}-${mmss(s.end)}` }));
    const rid = db.prepare(`INSERT INTO recipes (title,description,category,emoji,color,minutes,level,ingredients,steps,user_id)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(title, String(b.description || '').trim(), cat, CAT[cat][0], CAT[cat][1],
      Math.max(1, parseInt(b.minutes) || 15), ['Mudah', 'Sedang', 'Sulit'].includes(b.level) ? b.level : 'Mudah',
      JSON.stringify(ing), JSON.stringify(timed), req.uid).lastInsertRowid;
    steps.forEach((s, i) => db.prepare('INSERT INTO video_steps (recipe_id,no,start_s,end_s) VALUES (?,?,?,?)').run(rid, i + 1, s.start, s.end));
    // Baca: "jawab duluan 202 diterima, pemrosesan videonya jalan di latar belakang, pengguna tidak menunggu FFmpeg selesai"
    res.status(202).json({ id: rid });
    processRecipe(rid, f.path, steps.map((s, i) => ({ no: i + 1, start: s.start, end: s.end }))); // latar belakang
  });

  // Baca: "kalau ada yang MINTA daftar resep kreator yang sedang login, jawab daftarnya beserta statusnya"
  app.get('/api/creator/recipes', auth, (req, res) => {
    const rs = db.prepare('SELECT id,title,category,minutes,steps FROM recipes WHERE user_id = ? ORDER BY id DESC').all(req.uid);
    res.json(rs.map((r) => ({ id: r.id, title: r.title, category: r.category, minutes: r.minutes, stepCount: JSON.parse(r.steps).length,
      status: recStatus(db.prepare('SELECT status FROM video_steps WHERE recipe_id = ?').all(r.id)) })));
  });

  // Status pemrosesan + alamat HLS + ID watermark. Juga dipakai halaman tutorial (Ransa) untuk memutar video.
  // Endpoint status: halaman kreator & mode masak bertanya ke sini
  // apakah video sudah siap, di mana alamat HLS-nya, dan apa ID
  // watermark pengguna yang sedang login.
  // Baca: "kalau ada yang MINTA status satu resep, jawab status pemrosesannya, alamat HLS-nya, dan ID watermark pengguna"
  app.get('/api/creator/recipes/:id/status', auth, (req, res) => {
    const r = db.prepare('SELECT id,title FROM recipes WHERE id = ?').get(req.params.id);
    if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
    const rows = db.prepare('SELECT no,status,error FROM video_steps WHERE recipe_id = ? ORDER BY no').all(r.id);
    res.json({ id: r.id, title: r.title, status: recStatus(rows), watermarkId: 'user_' + String(req.uid).padStart(4, '0'),
      steps: rows.map((x) => ({ ...x, hlsUrl: x.status === 'ready' ? `/media/recipe_${r.id}/step_${x.no}/master.m3u8` : null })) });
  });

  // Kunci AES-128: hanya untuk pengguna yang login (JWT). Alamat ini tertulis di #EXT-X-KEY pada playlist.
  // Endpoint kunci AES-128. Segmen .ts boleh publik karena terenkripsi;
  // kuncinya yang dijaga: hanya pengguna login (JWT) yang dapat.
  // Cache-Control no-store supaya kunci tidak disimpan cache browser.
  // Baca: "kalau ada yang MINTA kunci AES-128 satu langkah, periksa login dulu, kuncinya hanya buat pengguna yang login"
  app.get('/api/creator/keys/:rid/:no', auth, (req, res) => {
    const r = db.prepare("SELECT key_hex FROM video_steps WHERE recipe_id = ? AND no = ? AND status = 'ready'").get(req.params.rid, req.params.no);
    if (!r) return res.status(404).json({ error: 'Kunci tidak ditemukan' });
    res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }).send(Buffer.from(r.key_hex, 'hex'));
  });
};
