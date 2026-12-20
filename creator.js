// Modul Kreator & Distribusi Video (bagian Naima).
// Dipasang dari server.js dengan satu baris:  require('./creator')(app);
// Alur: unggah -> potong per langkah -> normalisasi audio -> bitrate ladder -> HLS segmen 4 dtk -> AES-128.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const express = require('express');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const db = require('./db');

const SECRET = process.env.JWT_SECRET || 'dev-secret-ganti-di-env';
const ROOT = path.join(__dirname, 'storage'), MEDIA = path.join(ROOT, 'media'), UP = path.join(ROOT, 'uploads');
[MEDIA, UP].forEach((d) => fs.mkdirSync(d, { recursive: true }));
const upload = multer({ dest: UP, limits: { fileSize: 500 * 1024 * 1024 } });
// [tinggi, CRF, bitrate audio, perkiraan BANDWIDTH di master playlist]
// Sesuai proposal: bitrate ladder 360p, 480p, 720p (tidak pernah upscale dari sumber).
const LADDER = [[360, 28, '64k', 800000], [480, 27, '96k', 1400000], [720, 25, '128k', 2800000]];
const CAT = { 'Lauk Utama': ['🍛', '#ffe6da'], 'Sarapan': ['🥞', '#fff0c2'], 'Berkuah': ['🍲', '#ffe9b8'],
  'Gorengan': ['🥟', '#fde3c8'], 'Tumis': ['🥬', '#e3f1dc'] };
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');

db.exec(`CREATE TABLE IF NOT EXISTS video_steps (
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  no INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', error TEXT, key_hex TEXT,
  start_s REAL, end_s REAL, PRIMARY KEY (recipe_id, no))`);

const run = (cmd, args) => new Promise((ok, no) => {
  const p = spawn(cmd, args); let out = '', err = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { err = (err + d).slice(-1500); });
  p.on('error', () => no(new Error(`${cmd} tidak ditemukan. Pasang FFmpeg dan pastikan ada di PATH.`)));
  p.on('close', (c) => (c === 0 ? ok(out) : no(new Error(`${cmd} gagal: ${err}`))));
});

async function probe(f) {
  const j = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f]));
  const v = j.streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error('File tidak berisi stream video.');
  return { dur: parseFloat(j.format.duration) || 0, h: v.height, audio: j.streams.some((s) => s.codec_type === 'audio') };
}

async function processStep(rid, no, src, info, start, end) {
  const dir = path.join(MEDIA, `recipe_${rid}`, `step_${no}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const dur = Math.min(end, info.dur) - start;
  if (dur <= 0) throw new Error('Penanda waktu berada di luar durasi video.');
  // Kunci disimpan di DB. File kunci sementara ada di folder uploads (bukan folder media yang publik).
  const key = crypto.randomBytes(16);
  const keyFile = path.join(UP, `key_${rid}_${no}`), keyInfo = path.join(UP, `keyinfo_${rid}_${no}`);
  fs.writeFileSync(keyFile, key);
  fs.writeFileSync(keyInfo, `/api/creator/keys/${rid}/${no}\n${keyFile}\n${crypto.randomBytes(16).toString('hex')}\n`);
  const rends = LADDER.filter((l) => l[0] <= info.h);
  if (!rends.length) rends.push([Math.max(144, Math.floor(info.h / 2) * 2), 28, '64k', 400000]); // sumber <360p: setinggi sumbernya saja, jangan upscale
  try {
    for (const [h, crf, ab] of rends) {
      const out = path.join(dir, `${h}p`); fs.mkdirSync(out);
      await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(start), '-i', src, '-t', String(dur),
        '-vf', `scale=-2:${h}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p',
        '-force_key_frames', 'expr:gte(t,n_forced*4)',
        ...(info.audio ? ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', ab, '-ar', '48000'] : ['-an']),
        '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod', '-hls_key_info_file', keyInfo,
        '-hls_segment_filename', path.join(out, 'seg_%03d.ts'), path.join(out, 'index.m3u8')]);
    }
    fs.writeFileSync(path.join(dir, 'master.m3u8'), '#EXTM3U\n#EXT-X-VERSION:3\n' + rends.map(([h, , , bw]) =>
      `#EXT-X-STREAM-INF:BANDWIDTH=${bw},RESOLUTION=${Math.round((h * 16) / 9 / 2) * 2}x${h}\n${h}p/index.m3u8`).join('\n') + '\n');
  } finally { fs.rmSync(keyFile, { force: true }); fs.rmSync(keyInfo, { force: true }); }
  return key.toString('hex');
}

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

const auth = (req, res, next) => {
  try { req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id; next(); }
  catch { res.status(401).json({ error: 'Silakan masuk terlebih dahulu' }); }
};
const recStatus = (rows) => !rows.length ? 'tanpa-video'
  : rows.some((r) => r.status === 'pending' || r.status === 'processing') ? 'processing'
  : rows.some((r) => r.status === 'failed') ? 'failed' : 'ready';

module.exports = (app) => {
  app.use('/media', express.static(MEDIA)); // segmen .ts terenkripsi + playlist (kunci tidak ada di sini)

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
    res.status(202).json({ id: rid });
    processRecipe(rid, f.path, steps.map((s, i) => ({ no: i + 1, start: s.start, end: s.end }))); // latar belakang
  });

  app.get('/api/creator/recipes', auth, (req, res) => {
    const rs = db.prepare('SELECT id,title,category,minutes,steps FROM recipes WHERE user_id = ? ORDER BY id DESC').all(req.uid);
    res.json(rs.map((r) => ({ id: r.id, title: r.title, category: r.category, minutes: r.minutes, stepCount: JSON.parse(r.steps).length,
      status: recStatus(db.prepare('SELECT status FROM video_steps WHERE recipe_id = ?').all(r.id)) })));
  });

  // Status pemrosesan + alamat HLS + ID watermark. Juga dipakai halaman tutorial (Ransa) untuk memutar video.
  app.get('/api/creator/recipes/:id/status', auth, (req, res) => {
    const r = db.prepare('SELECT id,title FROM recipes WHERE id = ?').get(req.params.id);
    if (!r) return res.status(404).json({ error: 'Resep tidak ditemukan' });
    const rows = db.prepare('SELECT no,status,error FROM video_steps WHERE recipe_id = ? ORDER BY no').all(r.id);
    res.json({ id: r.id, title: r.title, status: recStatus(rows), watermarkId: 'user_' + String(req.uid).padStart(4, '0'),
      steps: rows.map((x) => ({ ...x, hlsUrl: x.status === 'ready' ? `/media/recipe_${r.id}/step_${x.no}/master.m3u8` : null })) });
  });

  // Kunci AES-128: hanya untuk pengguna yang login (JWT). Alamat ini tertulis di #EXT-X-KEY pada playlist.
  app.get('/api/creator/keys/:rid/:no', auth, (req, res) => {
    const r = db.prepare("SELECT key_hex FROM video_steps WHERE recipe_id = ? AND no = ? AND status = 'ready'").get(req.params.rid, req.params.no);
    if (!r) return res.status(404).json({ error: 'Kunci tidak ditemukan' });
    res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }).send(Buffer.from(r.key_hex, 'hex'));
  });
};
