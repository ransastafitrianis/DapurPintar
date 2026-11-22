// Alamat backend. Lewat Nginx/Docker (port 8080) = satu origin, jadi kosong.
// Dev biasa (frontend di port lain) = backend di localhost:8000.
// Bisa dipaksa dari luar: window.API_BASE = 'http://192.168.1.5:8000' (mis. untuk APK).
const API_BASE = window.API_BASE ?? (location.port === '8080' ? '' : 'http://localhost:8000');

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (s) => { const t = Math.round(s); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const app = $('#app');
let cleanup = null;

// ---------- sesi ----------
function simpan(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function baca(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
let token = baca('token'), user = baca('user');

function keluar() {
  token = user = null; simpan('token', null); simpan('user', null);
  if (location.hash === '#/login') route(); else location.hash = '#/login';
}

// ---------- panggilan API ----------
function pesan(d) {
  if (!d) return 'Terjadi kesalahan.';
  if (typeof d === 'string') return d;
  return Array.isArray(d) ? d.map((x) => x.msg).join('; ') : JSON.stringify(d);
}
async function api(path, opt = {}) {
  const h = {};
  if (token) h.Authorization = 'Bearer ' + token;
  let body = opt.body;
  if (body && !(body instanceof FormData)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  let r;
  try { r = await fetch(API_BASE + path, { method: opt.method || 'GET', headers: h, body, keepalive: opt.keepalive }); }
  catch (e) { throw new Error('Tidak bisa terhubung ke server. Pastikan backend sudah jalan.'); }
  const data = await r.json().catch(() => null);
  if (r.status === 401 && token) keluar();
  if (!r.ok) throw new Error(pesan(data && data.detail));
  return data;
}

// ---------- navigasi ----------
function nav() {
  $('#nav').innerHTML = user
    ? `<a class="logo" href="#/cari">DapurPintar</a><span><a href="#/cari">Cari</a>${user.role === 'creator' ? '<a href="#/unggah">Unggah</a>' : ''}<a href="#" id="keluar">Keluar</a></span>`
    : '<a class="logo" href="#/login">DapurPintar</a>';
  const k = $('#keluar');
  if (k) k.onclick = (e) => { e.preventDefault(); keluar(); };
}

const rute = [
  [/^#\/login$/, vLogin], [/^#\/cari$/, vCari], [/^#\/resep\/(\d+)$/, vResep],
  [/^#\/main\/(\d+)$/, vMain], [/^#\/unggah$/, vUnggah],
];
function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const h = location.hash || '#/cari';
  if (!token && h !== '#/login') { location.hash = '#/login'; return; }
  if (token && h === '#/login') { location.hash = '#/cari'; return; }
  nav();
  for (const [re, fn] of rute) {
    const m = h.match(re);
    if (m) { cleanup = fn(...m.slice(1)) || null; return; }
  }
  location.hash = '#/cari';
}
addEventListener('hashchange', route);

// ---------- halaman: masuk / daftar ----------
function vLogin() {
  let daftar = false;
  const tampil = () => {
    app.innerHTML = `<h2>${daftar ? 'Buat akun' : 'Masuk'}</h2>
      <form id="f" class="card">
        <label>Username<input name="username" required minlength="3" autocomplete="username"></label>
        <label>Password<input name="password" type="password" required minlength="6" autocomplete="${daftar ? 'new-password' : 'current-password'}"></label>
        ${daftar ? '<label>Daftar sebagai<select name="role"><option value="user">Pengguna</option><option value="creator">Kreator (bisa unggah resep)</option></select></label>' : ''}
        <p class="err" id="err"></p>
        <button class="btn full">${daftar ? 'Buat akun' : 'Masuk'}</button>
      </form>
      <p class="muted"><a href="#" id="ganti">${daftar ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}</a></p>`;
    $('#ganti').onclick = (e) => { e.preventDefault(); daftar = !daftar; tampil(); };
    $('#f').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        if (daftar) await api('/api/auth/register', { method: 'POST', body: f });
        const r = await api('/api/auth/login', { method: 'POST', body: { username: f.username, password: f.password } });
        token = r.access_token; user = r.user; simpan('token', token); simpan('user', user);
        location.hash = '#/cari';
      } catch (er) { $('#err').textContent = er.message; }
    };
  };
  tampil();
}

// ---------- halaman: cari resep ----------
function vCari() {
  app.innerHTML = `<h2>Bahan yang kamu punya</h2>
    <form id="f" class="row"><input id="q" placeholder="telur, bawang putih" aria-label="Bahan"><button class="btn">Cari</button></form>
    <h3>Resep yang cocok</h3><div id="hasil"></div>`;
  const cari = async () => {
    $('#hasil').innerHTML = '<p class="muted">Memuat…</p>';
    try {
      const rs = await api('/api/recipes?bahan=' + encodeURIComponent($('#q').value));
      $('#hasil').innerHTML = rs.length
        ? rs.map((r) => `<a class="card item" href="#/resep/${r.id}"><b>${esc(r.title)}</b><span class="muted">${r.step_count} langkah, ${Math.max(1, Math.round(r.total_seconds / 60))} menit video${r.matched ? ', cocok ' + r.matched + ' bahan' : ''}</span></a>`).join('')
        : '<p class="muted">Belum ada resep dengan bahan itu. Coba bahan lain, atau kosongkan kolom untuk melihat semua resep.</p>';
    } catch (e) { $('#hasil').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  $('#f').onsubmit = (e) => { e.preventDefault(); cari(); };
  cari();
}

// ---------- halaman: detail resep ----------
function vResep(id) {
  app.innerHTML = '<p class="muted">Memuat…</p>';
  api('/api/recipes/' + id).then((r) => {
    const siap = r.steps.length > 0 && r.steps.every((s) => s.status === 'ready');
    app.innerHTML = `<a href="#/cari" class="muted">Kembali ke hasil</a>
      <h2>${esc(r.title)}</h2><p class="muted">${esc(r.description)}</p>
      <p><b>Bahan:</b> ${esc(r.ingredients.join(', '))}</p><h3>Langkah</h3>
      ${r.steps.map((s) => `<div class="card step"><span>${s.no}. ${esc(s.title)}</span><span class="muted">${mmss(s.duration)}</span></div>`).join('')}
      ${siap ? `<a class="btn full" href="#/main/${id}">Mulai Memasak</a>` : `<p class="err">Resep belum siap diputar (status: ${esc(r.status)}).</p>`}`;
  }).catch((e) => { app.innerHTML = `<p class="err">${esc(e.message)}</p>`; });
}

// ---------- halaman: unggah resep (kreator) ----------
function vUnggah() {
  if (user.role !== 'creator') { app.innerHTML = '<p class="err">Hanya akun kreator yang bisa mengunggah resep. Daftar ulang sebagai Kreator.</p>'; return; }
  let n = 1, timer;
  const baris = (i) => `<div class="card langkah"><b>Langkah ${i}</b>
    <input data-k="jt" placeholder="Judul langkah" required aria-label="Judul langkah ${i}">
    <input data-k="jd" placeholder="Deskripsi" aria-label="Deskripsi langkah ${i}">
    <div class="row"><input data-k="ms" placeholder="Mulai 0:00" required aria-label="Mulai"><input data-k="se" placeholder="Sampai 0:22" required aria-label="Sampai"><input data-k="ck" type="number" min="0" placeholder="Tunggu (dtk)" aria-label="Waktu memasak dalam detik"></div></div>`;
  app.innerHTML = `<h2>Unggah Resep</h2>
    <form id="f">
      <label>Judul resep<input name="title" required></label>
      <label>Deskripsi<input name="description"></label>
      <label>Bahan (pisahkan dengan koma)<input name="ingredients" placeholder="nasi, telur, bawang putih"></label>
      <label>Video<input name="video" type="file" accept="video/*" required></label>
      <h3>Penanda waktu tiap langkah</h3>
      <div id="langkah">${baris(1)}</div>
      <button type="button" class="btn ghost" id="tambah">Tambah langkah</button>
      <p class="err" id="err"></p>
      <button class="btn full" id="kirim">Proses dan Unggah</button>
    </form><div id="status"></div>`;
  $('#tambah').onclick = () => { n++; $('#langkah').insertAdjacentHTML('beforeend', baris(n)); };

  const pantau = (id) => {
    $('#f').style.display = 'none';
    const cek = async () => {
      try {
        const s = await api(`/api/recipes/${id}/status`);
        $('#status').innerHTML = `<h3>Status: ${esc(s.status)}</h3>` +
          s.steps.map((t) => `<p>Langkah ${t.no}: ${esc(t.status)} ${esc(t.error || '')}</p>`).join('') +
          (s.status === 'ready' ? `<a class="btn full" href="#/resep/${id}">Lihat resep</a>` : '');
        if (s.status !== 'processing') clearInterval(timer);
      } catch (e) { $('#status').innerHTML = `<p class="err">${esc(e.message)}</p>`; clearInterval(timer); }
    };
    cek(); timer = setInterval(cek, 3000);
  };

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const g = (c, k) => c.querySelector(`[data-k=${k}]`).value.trim();
    const steps = [...document.querySelectorAll('.langkah')].map((c) => ({
      title: g(c, 'jt'), description: g(c, 'jd'), start: g(c, 'ms'), end: g(c, 'se'), cook_seconds: +g(c, 'ck') || 0,
    }));
    const fd = new FormData(e.target); // judul, deskripsi, bahan, video (input langkah tidak bernama, jadi tidak ikut)
    fd.append('steps', JSON.stringify(steps));
    const b = $('#kirim');
    $('#err').textContent = ''; b.disabled = true; b.textContent = 'Mengunggah…';
    try { pantau((await api('/api/recipes', { method: 'POST', body: fd })).id); }
    catch (er) { $('#err').textContent = er.message; b.disabled = false; b.textContent = 'Proses dan Unggah'; }
  };
  return () => clearInterval(timer);
}

// ---------- halaman: pemutar langkah demi langkah ----------
function vMain(id) {
  let resep = null, aktif = 0, sekarang = 0, hitung, wmT, hidup = true;
  let bytes = 0, rebuf = 0, mulai = null, startup = null;
  const players = [null, null], isi = [-1, -1];
  app.innerHTML = `<a href="#/resep/${id}" class="muted">Kembali ke resep</a>
    <div class="wrap"><video id="v0" controls playsinline></video><video id="v1" controls playsinline class="sembunyi"></video><div class="wm" id="wm"></div></div>
    <div class="bar" id="bar"></div><p class="muted" id="nomor">Memuat…</p><h3 id="judul"></h3><p id="deskripsi"></p><p class="timer" id="timer"></p>
    <div class="row"><button class="btn ghost" id="bPrev">Sebelumnya</button><button class="btn ghost" id="bUlang">Ulangi</button><button class="btn" id="bNext">Berikutnya</button></div>
    <p class="muted">Kualitas: <b id="info">-</b></p>`;
  const videos = [$('#v0'), $('#v1')];
  const hentikanTimer = () => { clearInterval(hitung); const t = $('#timer'); if (t) t.textContent = ''; };
  const mainkan = (v) => { const p = v.play(); if (p) p.catch(() => {}); };

  function siapkan(slot, i) {
    if (players[slot]) players[slot].destroy();
    isi[slot] = i;
    // Kunci AES butuh JWT: hls.js tidak menambah header sendiri, jadi disisipkan di sini.
    const h = new Hls({
      maxBufferLength: 8, maxMaxBufferLength: 8,
      xhrSetup: (xhr, url) => { if (url.includes('/api/keys/')) xhr.setRequestHeader('Authorization', 'Bearer ' + token); },
    });
    let n = 0;
    h.on(Hls.Events.FRAG_LOADED, (e, d) => { bytes += (d.frag.stats && d.frag.stats.total) || 0; });
    h.on(Hls.Events.FRAG_BUFFERED, () => { n++; if (slot !== aktif && n >= 2) h.stopLoad(); }); // prefetch terbatas
    h.on(Hls.Events.LEVEL_SWITCHED, (e, d) => { if (slot === aktif) $('#info').textContent = h.levels[d.level].height + 'p'; });
    h.loadSource(API_BASE + resep.steps[i].hls_url);
    h.attachMedia(videos[slot]);
    players[slot] = h;
  }

  function muat(i, putar) {
    hentikanTimer();
    sekarang = i;
    const s = resep.steps[i];
    $('#nomor').textContent = `Langkah ${i + 1} dari ${resep.steps.length}`;
    $('#judul').textContent = s.title;
    $('#deskripsi').textContent = s.description;
    [...$('#bar').children].forEach((k, x) => { k.className = x <= i ? 'aktif' : ''; });
    videos[aktif].pause();
    let slot;
    if (isi[0] === i) slot = 0; else if (isi[1] === i) slot = 1; else { slot = 1 - aktif; siapkan(slot, i); }
    videos[aktif].classList.add('sembunyi');
    aktif = slot;
    players[aktif].startLoad(-1);
    videos[aktif].classList.remove('sembunyi');
    const h = players[aktif];
    if (h.currentLevel >= 0 && h.levels[h.currentLevel]) $('#info').textContent = h.levels[h.currentLevel].height + 'p';
    if (putar) mainkan(videos[aktif]);
    const nx = i + 1;
    if (nx < resep.steps.length && isi[1 - aktif] !== nx) siapkan(1 - aktif, nx);
  }

  const lanjut = () => { if (sekarang < resep.steps.length - 1) muat(sekarang + 1, true); };
  videos.forEach((v) => {
    v.addEventListener('play', () => { if (mulai === null) mulai = performance.now(); });
    v.addEventListener('playing', () => { if (startup === null && mulai !== null && v === videos[aktif]) startup = performance.now() - mulai; });
    v.addEventListener('waiting', () => { if (startup !== null && v === videos[aktif] && !v.seeking) rebuf++; });
    v.addEventListener('ended', () => {
      if (v !== videos[aktif]) return;
      const cook = resep.steps[sekarang].cook_seconds;
      if (cook > 0 && sekarang < resep.steps.length - 1) { // tunggu waktu memasak, lalu pindah otomatis
        let sisa = cook;
        const tampil = () => { $('#timer').textContent = `Tunggu ${mmss(sisa)} sebelum langkah berikutnya`; };
        tampil();
        hitung = setInterval(() => { sisa--; if (sisa <= 0) lanjut(); else tampil(); }, 1000);
      } else lanjut();
    });
  });
  $('#bNext').onclick = lanjut;
  $('#bPrev').onclick = () => { if (sekarang > 0) muat(sekarang - 1, true); };
  $('#bUlang').onclick = () => { hentikanTimer(); videos[aktif].currentTime = 0; mainkan(videos[aktif]); };

  const geser = () => {
    const wm = $('#wm');
    wm.textContent = resep.watermark_id + ' · ' + new Date().toLocaleTimeString('id-ID');
    wm.style.left = Math.floor(Math.random() * 60) + '%';
    wm.style.top = Math.floor(Math.random() * 70) + '%';
  };

  api('/api/recipes/' + id).then((r) => {
    if (!hidup) return;
    r.steps = r.steps.filter((s) => s.hls_url);
    if (!r.steps.length) { $('#nomor').textContent = 'Resep ini belum punya video yang siap diputar.'; return; }
    if (!window.Hls || !Hls.isSupported()) { $('#nomor').textContent = 'Browser ini tidak mendukung pemutar HLS. Pakai Chrome, Edge, atau Firefox.'; return; }
    resep = r;
    r.steps.forEach(() => $('#bar').appendChild(document.createElement('div')));
    geser(); wmT = setInterval(geser, 5000);
    muat(0, false);
  }).catch((e) => { $('#nomor').textContent = e.message; });

  return () => {
    hidup = false; hentikanTimer(); clearInterval(wmT);
    players.forEach((h) => h && h.destroy());
    if (startup !== null) { // kirim data pengujian (waktu mulai putar, buffering, byte terunduh)
      api('/api/telemetry', { method: 'POST', keepalive: true,
        body: { recipe_id: +id, mode: 'per_step', startup_ms: Math.round(startup), rebuffer_count: rebuf, bytes_downloaded: Math.round(bytes) } }).catch(() => {});
    }
  };
}

route();
