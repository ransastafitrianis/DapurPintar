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
// Halaman Kreator (bagian Naima). Berdiri sendiri di /kreator.html, memakai JWT hasil login halaman utama.
// Baca: "konstan tanda dolar dan app, tanda dolar mencari elemen di halaman, app itu wadah isi halamannya"
const $ = (s) => document.querySelector(s), app = $('#app');
// Baca: "pekerjaan esc, membuat teks aman ditampilkan di halaman"
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Baca: "pekerjaan mmss, mengubah detik jadi format menit titik dua detik"
const mmss = (s) => { const t = Math.round(s); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
// Baca: "pekerjaan detik, mengubah tulisan waktu kayak 1:15 jadi jumlah detik"
const detik = (v) => { // "1:15" atau "75" menjadi detik, NaN bila tidak valid
  const s = String(v).trim(); if (!s) return NaN;
  const p = s.split(':').map(Number);
  return p.length > 3 || p.some((x) => isNaN(x) || x < 0) ? NaN : p.reduce((a, x) => a * 60 + x, 0);
};
// Token dicari di localStorage (apa pun nama kuncinya) karena halaman utama yang menyimpannya.
let tokenKey = null;
// Ambil token JWT dari localStorage (sesi login yang sama dengan
// halaman utama), supaya studio kreator tahu siapa yang sedang masuk.
// Baca: "konstan token, isinya token login yang dicari dari penyimpanan browser"
const token = (() => { try { for (const k of Object.keys(localStorage)) { const m = (localStorage.getItem(k) || '').match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); if (m) { tokenKey = k; return m[0]; } } } catch (e) {} return null; })();
// Baca: "konstan NAMA, isinya terjemahan status pemrosesan ke bahasa Indonesia"
const NAMA = { processing: 'Diproses', pending: 'Menunggu', ready: 'Siap', failed: 'Gagal', 'tanpa-video': 'Tanpa video' };
// Baca: "pekerjaan badge, membuat label status berwarna, misalnya Siap atau Diproses"
const badge = (s) => `<span class="badge ${esc(s)}">${esc(NAMA[s] || s)}</span>`;
// Panggilan API studio kreator, selalu membawa token JWT.
// Token tidak ada/kadaluarsa -> pengguna diarahkan masuk dulu.
// Baca: "pekerjaan async api, memanggil server sambil membawa token login"
async function api(path) {
  const r = await fetch(path, { headers: { Authorization: 'Bearer ' + token } }).catch(() => { throw new Error('Tidak bisa terhubung ke server.'); });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error((d && d.error) || 'Terjadi kesalahan.');
  return d;
}

// ---------- chip akun di navbar (sama seperti "Rani · Keluar" di desain) ----------
// Baca: "pekerjaan akun, menampilkan nama pengguna dan tombol keluar di menu atas"
function akun() {
  const a = $('#auth');
  if (!token) { a.innerHTML = '<a class="btn red" href="/">Masuk</a>'; return; }
  api('/api/auth/me').then((m) => {
    a.innerHTML = `<button class="btn amber" id="keluar" type="button">👤 ${esc(m.user.name)} · Keluar</button>`;
    $('#keluar').onclick = () => { try { if (tokenKey) localStorage.removeItem(tokenKey); } catch (e) {} location.href = '/'; };
  }).catch(() => { a.innerHTML = '<a class="btn red" href="/">Masuk</a>'; });
}

// ---------- dashboard ----------
// Dashboard kreator: ringkasan jumlah resep per status
// (siap/diproses/gagal) dan daftar resep unggahan sendiri.
// Baca: "halaman dashboard kreator, ringkasan jumlah resep per status dan daftar resep saya"
function vDashboard() {
  let t, hidup = true;
  const muat = async () => {
    try {
      const rs = await api('/api/creator/recipes'); if (!hidup) return;
      const n = (s) => rs.filter((r) => r.status === s).length;
      const k = (a, b) => `<div class="kartu stat"><b>${a}</b><span>${b}</span></div>`;
      app.innerHTML = `<p class="meta">KREATOR</p><h1>Dashboard Kreator</h1><div class="stats">${k(rs.length, 'Resep')}${k(n('ready'), 'Siap')}${k(n('processing'), 'Diproses')}${k(n('failed'), 'Gagal')}</div>
        <a class="btn red" href="#/unggah">+ Unggah resep baru</a><h2>Resep saya</h2>
        ${rs.length ? rs.map((r) => `<a class="kartu baris" href="#/status/${r.id}"><span><b>${esc(r.title)}</b> ${badge(r.status)}</span><span class="redup">${esc(r.category)} · ${r.minutes} mnt · ${r.stepCount} langkah</span></a>`).join('')
          : '<p class="empty">Belum ada resep. Unggah video resep pertamamu.</p>'}`;
      if (n('processing')) t = setTimeout(muat, 4000);
    } catch (e) { app.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  muat();
  return () => { hidup = false; clearTimeout(t); };
}

// ---------- unggah resep ----------
// kirim() mengunggah file pakai XMLHttpRequest, bukan fetch, karena
// XHR bisa melaporkan persen progres unggah untuk progress bar.
// Baca: "pekerjaan kirim, mengunggah video pakai XMLHttpRequest supaya ada progres unggahnya"
function kirim(fd, onProg) { // XHR dipakai supaya ada progres unggah
  return new Promise((ok, gagal) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/creator/recipes');
    x.setRequestHeader('Authorization', 'Bearer ' + token);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProg(Math.round((100 * e.loaded) / e.total)); };
    x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch (e) {} x.status < 300 ? ok(d) : gagal(new Error((d && d.error) || 'Unggah gagal.')); };
    x.onerror = () => gagal(new Error('Tidak bisa terhubung ke server.'));
    x.send(fd);
  });
}

// Form unggah: kreator memilih video, mengisi data resep, dan menulis
// penanda waktu tiap langkah (mulai-sampai). Data dikirim sebagai
// FormData ke endpoint /api/creator/recipes.
// Baca: "halaman unggah, form judul, bahan, video, dan penanda waktu tiap langkah"
function vUnggah() {
  let durasi = null;
  app.innerHTML = `<a class="back" href="#/">← Dashboard</a><h1>Unggah Resep</h1>
    <form id="f" class="panel form wide"><label>Judul resep<input name="title" required></label>
      <label>Deskripsi<input name="description"></label>
      <div class="two"><label>Kategori<select name="category"><option>Lauk Utama</option><option>Sarapan</option><option>Berkuah</option><option>Gorengan</option><option>Tumis</option></select></label>
      <label>Durasi (menit)<input name="minutes" type="number" min="1" value="20"></label></div>
      <label>Tingkat<select name="level"><option>Mudah</option><option>Sedang</option><option>Sulit</option></select></label>
      <label>Bahan (satu per baris atau pisahkan koma)<textarea name="ingredients" rows="4" placeholder="2 siung bawang putih&#10;1 butir telur" required></textarea></label>
      <label>Video resep<input name="video" id="video" type="file" accept="video/*" required></label><p class="redup" id="info"></p>
      <h2>Langkah memasak</h2><div id="langkah"></div>
      <button type="button" class="btn out sm" id="tambah">+ Tambah langkah</button>
      <p class="err" id="err" hidden></p><div class="prog" id="prog" hidden><div></div></div>
      <button class="btn amber" id="kirim">Simpan resep dan proses video</button></form>`;
  const nomor = () => document.querySelectorAll('.langkah b').forEach((b, i) => { b.textContent = 'Langkah ' + (i + 1); });
  const tambah = () => {
    const akhir = [...document.querySelectorAll('[data-k=se]')].pop();
    $('#langkah').insertAdjacentHTML('beforeend', `<div class="kartu langkah"><div class="baris"><b></b><button type="button" class="btn out sm hapus">Hapus</button></div>
      <input data-k="jt" placeholder="Judul langkah" required aria-label="Judul langkah"><input data-k="tx" placeholder="Penjelasan singkat" aria-label="Penjelasan">
      <div class="two"><input data-k="ms" placeholder="Mulai 0:00" required aria-label="Mulai"><input data-k="se" placeholder="Sampai 0:22" required aria-label="Sampai"></div></div>`);
    if (akhir) [...document.querySelectorAll('[data-k=ms]')].pop().value = akhir.value; // mulai = sampai langkah sebelumnya
    nomor();
  };
  tambah();
  $('#tambah').onclick = tambah;
  $('#langkah').onclick = (e) => { if (e.target.classList.contains('hapus') && document.querySelectorAll('.langkah').length > 1) { e.target.closest('.langkah').remove(); nomor(); } };
  $('#video').onchange = (e) => { // baca durasi video untuk validasi penanda waktu
    const f = e.target.files[0]; durasi = null; $('#info').textContent = '';
    if (!f) return;
    const v = document.createElement('video'); v.preload = 'metadata';
    v.onloadedmetadata = () => { durasi = v.duration; $('#info').textContent = `${f.name}, durasi ${mmss(durasi)}, ${(f.size / 1048576).toFixed(1)} MB`; URL.revokeObjectURL(v.src); };
    v.src = URL.createObjectURL(f);
  };
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const gagal = (m) => { $('#err').textContent = m; $('#err').hidden = !m; };
    const steps = [];
    for (const [i, c] of [...document.querySelectorAll('.langkah')].entries()) {
      const g = (k) => c.querySelector(`[data-k=${k}]`).value.trim();
      const a = detik(g('ms')), b = detik(g('se'));
      if (isNaN(a) || isNaN(b) || b <= a) return gagal(`Langkah ${i + 1}: waktu tidak valid. Pakai format 0:22 atau detik, dan "sampai" harus lebih besar dari "mulai".`);
      if (durasi && a >= durasi) return gagal(`Langkah ${i + 1}: waktu mulai melebihi durasi video (${mmss(durasi)}).`);
      steps.push({ title: g('jt'), text: g('tx'), start: a, end: b });
    }
    const fd = new FormData(e.target); fd.append('steps', JSON.stringify(steps));
    gagal(''); $('#kirim').disabled = true; $('#prog').hidden = false;
    try { const r = await kirim(fd, (p) => { $('#prog div').style.width = p + '%'; $('#kirim').textContent = `Mengunggah ${p}%`; }); location.hash = '#/status/' + r.id; }
    catch (er) { gagal(er.message); $('#kirim').disabled = false; $('#kirim').textContent = 'Simpan resep dan proses video'; $('#prog').hidden = true; }
  };
}

// ---------- status pemrosesan + uji pemutaran ----------
// Halaman status: bertanya berkala ke server sampai pemrosesan selesai,
// lalu menampilkan pratinjau HLS terenkripsi lengkap dengan watermark
// berpindah, sama seperti yang dilihat penonton.
// Baca: "halaman status, memantau pemrosesan video sampai siap, sekalian pratinjau hasilnya"
function vStatus(id) {
  let t, wmT, hls = null, hidup = true;
  app.innerHTML = '<p class="redup">Memuat…</p>';
  function preview(wm) {
    const putar = () => {
      if (hls) hls.destroy();
      if (!window.Hls || !Hls.isSupported()) { $('#q').textContent = 'Browser ini tidak mendukung HLS.'; return; }
      // hls.js tidak menambah header sendiri, jadi JWT disisipkan khusus untuk permintaan kunci AES.
      hls = new Hls({ xhrSetup: (x, u) => { if (u.includes('/api/creator/keys/')) x.setRequestHeader('Authorization', 'Bearer ' + token); } });
      hls.on(Hls.Events.LEVEL_SWITCHED, (e, d) => { $('#q').textContent = 'Kualitas: ' + hls.levels[d.level].height + 'p'; });
      hls.loadSource($('#pilih').value); hls.attachMedia($('#v'));
    };
    $('#pilih').onchange = putar; putar();
    const geser = () => { const w = $('#wm'); if (!w) return; w.textContent = wm + ' · ' + new Date().toLocaleTimeString('id-ID'); w.style.left = Math.floor(Math.random() * 60) + '%'; w.style.top = Math.floor(Math.random() * 70) + '%'; };
    geser(); wmT = setInterval(geser, 5000);
  }
  const cek = async () => {
    try {
      const s = await api(`/api/creator/recipes/${id}/status`); if (!hidup) return;
      const siap = s.steps.filter((x) => x.status === 'ready').length, selesai = s.status !== 'processing';
      app.innerHTML = `<a class="back" href="#/">← Dashboard</a><h1>${esc(s.title)} ${badge(s.status)}</h1>
        <div class="prog"><div style="width:${s.steps.length ? Math.round((100 * siap) / s.steps.length) : 0}%"></div></div><p class="redup">${siap} dari ${s.steps.length} langkah selesai</p>
        ${s.steps.map((x) => `<div class="kartu baris"><span>Langkah ${x.no}</span>${badge(x.status)}</div>${x.error ? `<p class="err">${esc(x.error)}</p>` : ''}`).join('')}
        ${selesai && siap ? `<h2>Uji pemutaran (HLS, AES-128, watermark)</h2><div class="form wide"><label>Langkah<select id="pilih">${s.steps.filter((x) => x.hlsUrl).map((x) => `<option value="${esc(x.hlsUrl)}">${x.no}</option>`).join('')}</select></label></div>
          <div class="wrap"><video id="v" controls playsinline></video><div class="wmk" id="wm"></div></div><p class="redup" id="q"></p>` : ''}`;
      if (!selesai) t = setTimeout(cek, 3000); else if (siap) preview(s.watermarkId);
    } catch (e) { app.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  cek();
  return () => { hidup = false; clearTimeout(t); clearInterval(wmT); if (hls) hls.destroy(); };
}

// ---------- profil kreator ----------
// Baca: "halaman profil kreator, nama, email, ID watermark, dan ringkasan resepnya"
function vProfil() {
  app.innerHTML = '<p class="redup">Memuat…</p>';
  Promise.all([api('/api/auth/me'), api('/api/creator/recipes')]).then(([m, rs]) => {
    const u = m.user, k = (a, b) => `<div class="kartu stat"><b>${a}</b><span>${b}</span></div>`;
    app.innerHTML = `<p class="meta">KREATOR</p><h1>Profil Kreator</h1><div class="kartu"><b>${esc(u.name)}</b><p class="redup">${esc(u.email)}<br>ID watermark: user_${String(u.id).padStart(4, '0')}</p></div>
      <div class="stats">${k(rs.length, 'Resep')}${k(rs.filter((r) => r.status === 'ready').length, 'Video siap')}${k(rs.reduce((a, r) => a + r.stepCount, 0), 'Langkah')}</div><a class="btn red" href="#/unggah">+ Unggah resep baru</a>`;
  }).catch((e) => { app.innerHTML = `<p class="err">${esc(e.message)}</p>`; });
}

// ---------- rute ----------
let cleanup = null;
// Router hash studio kreator: dashboard, unggah, status, profil.
// Baca: "pekerjaan route, membaca alamat halaman lalu menampilkan dashboard, unggah, profil, atau status"
function route() {
  if (cleanup) cleanup();
  cleanup = null;
  if (!token) { app.innerHTML = '<div class="panel"><p>Masuk dulu lewat <a class="more" href="/">halaman utama</a>, lalu buka lagi halaman Kreator.</p></div>'; return; }
  const h = location.hash || '#/', m = h.match(/^#\/status\/(\d+)$/);
  document.querySelectorAll('.links a[href^="#"]').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === (m ? '#/' : h)));
  cleanup = (h === '#/unggah' ? vUnggah() : h === '#/profil' ? vProfil() : m ? vStatus(m[1]) : vDashboard()) || null;
}
akun();
addEventListener('hashchange', route);
route();
