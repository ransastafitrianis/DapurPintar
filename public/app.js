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
/* ===== State & helper ===== */
// Baca: "konstan S, isinya sesi pengguna yang sedang login, token dan datanya diambil dari penyimpanan browser"
const S = { token: localStorage.getItem('dp_token'), user: JSON.parse(localStorage.getItem('dp_user') || 'null'), timer: null };
// Baca: "pekerjaan tanda dolar, masukannya alamat elemen, keluarannya elemen itu, ini jalan pintas mencari elemen di halaman"
const $ = s => document.querySelector(s);
// Baca: "pekerjaan esc, masukannya teks, keluarannya teks yang aman ditampilkan, tanda berbahaya diganti"
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Baca: "konstan CATS, isinya daftar kategori buat tombol saring"
const CATS = ['Semua', 'Lauk Utama', 'Sarapan', 'Berkuah', 'Gorengan', 'Tumis'];

// Sesuaikan nama file foto di folder public/images/ jika ekstensinya .png atau .webp
// Baca: "konstan RECIPE_PHOTOS, isinya alamat foto untuk tiap menu bawaan"
const RECIPE_PHOTOS = {
  'nasi goreng kampung': '/images/nasi-goreng-kampung.jpg',
  'tumis kangkung bawang putih': '/images/tumis-kangkung-bawang-putih.jpg',
  'ayam teriyaki': '/images/ayam-teriyaki.jpg',
  'pancake lembut': '/images/pancake-lembut.jpg',
  'soto ayam': '/images/soto-ayam.jpg',
  'tempe goreng tepung': '/images/tempe-goreng-tepung.jpg',
};

// Baca: "pekerjaan recipePic, masukannya resep, keluarannya gambar fotonya, atau emoji kalau tidak ada foto"
function recipePic(r, cls = '') {
  const src = RECIPE_PHOTOS[String(r?.title || '').trim().toLowerCase()];
  const em = `<span class="em">${esc(r?.emoji || '🍳')}</span>`;
  if (!src) return em;
  const hiddenEm = `<span class="em" style="display:none">${esc(r?.emoji || '🍳')}</span>`;
  const onErr = `this.remove();const nxt=this.parentElement.querySelector('.em');if(nxt)nxt.style.display='';`;
  return `<img src="${esc(src)}" alt="${esc(r?.title || '')}" class="${cls}" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="${onErr}">${hiddenEm}`;
}

// api() = jalan pintas memanggil backend: otomatis menempelkan token JWT
// (kalau sudah login) dan mengubah jawaban jadi JSON / error yang jelas.
// Baca: "pekerjaan async api, semua panggilan ke server lewat sini, token login otomatis ditempel"
async function api(path, opt = {}) {
  const r = await fetch('/api' + path, {
    ...opt,
    headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) },
    body: opt.body ? JSON.stringify(opt.body) : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && S.token) logout(false);
  if (!r.ok) throw new Error(d.error || 'Terjadi kesalahan');
  return d;
}
// Sesi login disimpan di localStorage browser: token + data pengguna.
// Token inilah yang dikirim ke server sebagai bukti sudah login.
// Baca: "pekerjaan setSession, menyimpan token dan data pengguna setelah login"
function setSession(d) {
  S.token = d.token; S.user = d.user;
  localStorage.setItem('dp_token', d.token); localStorage.setItem('dp_user', JSON.stringify(d.user));
}
// Baca: "pekerjaan logout, menghapus sesi login lalu kembali ke halaman masuk"
function logout(go = true) {
  S.token = null; S.user = null; localStorage.removeItem('dp_token'); localStorage.removeItem('dp_user');
    if (go) { if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/'; }
}
// Baca: "pekerjaan needLogin, kalau belum login arahkan ke halaman masuk"
const needLogin = () => { if (!S.user) { location.hash = '#/login'; return true; } return false; };

/* ===== Navbar ===== */
// Baca: "pekerjaan nav, menggambar menu navigasi di atas halaman"
function nav(active, q) {
  const l = (h, t, k) => `<a href="${h}" class="${active === k ? 'on' : ''}">${t}</a>`;
  $('#nav').innerHTML = `
    <a class="logo" href="#/"><i>🍅</i><span>Dapur<b>Pintar</b><small>Masak · Tonton · Jadi</small></span></a>
    <form class="sf" id="sf"><input id="sq" placeholder="Cari resep, mis. kangkung, ayam..." aria-label="Cari resep"></form>
    <nav class="links">${l('#/', 'Beranda', 'home')}${l('#/recipes', 'Jelajahi Resep', 'recipes')}${l('#/collection', 'Koleksi', 'collection')}${l('#/plan', 'Rencana Menu', 'plan')}${l('#/add', '+ Resep', 'add')}<a href="/kreator.html">Kreator</a></nav>
    <div class="auth">${S.user
      ? `<span>Halo, <b>${esc(S.user.name.split(' ')[0])}</b></span><button class="btn ghost" id="lo">Keluar</button>`
      : `<a class="btn ghost" href="#/login">Masuk</a><a class="btn" href="#/register">Daftar</a>`}</div>`;
  $('#sq').value = q || '';
  $('#sf').onsubmit = e => { e.preventDefault(); location.hash = '#/recipes/' + encodeURIComponent($('#sq').value.trim()); };
  const lo = $('#lo'); if (lo) lo.onclick = () => logout();
}

// Baca: "pekerjaan card, masukannya resep, keluarannya kartu resep yang tampil di daftar"
const card = r => `<article class="rc">
  <a class="pic" href="#/recipe/${r.id}">${recipePic(r)}<span class="tag">${esc(r.category)}</span><span class="play">▶</span></a>
  <div class="bd"><div class="meta">${r.minutes} menit · ${r.stepCount} langkah video · ${esc(r.level || '')}</div>
    <h3>${esc(r.title)}</h3><p>${esc(r.description)}</p>
    <div class="ft"><a class="more" href="#/cook/${r.id}">▶ Tonton tutorial</a><a class="more" href="#/recipe/${r.id}">Lihat resep →</a></div></div></article>`;

// Baca: "pekerjaan async addToPlan, menambahkan resep ke rencana menu hari ini atau besok"
async function addToPlan(id, day, btn) {
  if (needLogin()) return;
  await api('/menu-plan', { method: 'POST', body: { recipeId: id, day } });
  btn.textContent = '✓ Masuk rencana'; btn.disabled = true;
}

// Baca: "konstan V, isinya wadah semua halaman aplikasi, tiap halaman satu pekerjaan di bawah ini"
const V = {};

/* ===== Beranda ===== */
// Baca: "halaman beranda, mengambil daftar resep dan rekomendasi, lalu menggambar tampilannya"
V.home = async () => {
  const [list, rec] = await Promise.all([api('/recipes'), api('/recommendation').catch(() => null)]);
  let cat = 'Semua';
  $('#app').innerHTML = `
    <section class="hero"><div>
      <span class="eyebrow">● Tutorial video per langkah</span>
      <h1>Masak.<br><span class="aksen">Tonton.</span><br>Jadi.</h1>
      <p class="lead">Video resep dipecah jadi klip singkat per langkah. Tonton bagian yang dibutuhkan, ulangi tanpa mencari durasi manual, dan langkah berikutnya dimuat lebih dulu biar masak tetap jalan walau tangan lagi kotor.</p>
      <div class="ctl"><a class="btn" href="#/recipes">▶ Jelajahi resep</a>${S.user ? '<a class="btn ghost" href="/kreator.html">+ Unggah video resep</a>' : '<a class="btn ghost" href="#/register">Buat akun</a>'}</div>
    </div>${rec ? `<aside class="today">${recipePic(rec)}
      <div class="shade"></div><span class="badge"><b>★</b> Rekomendasi hari ini</span>
      <div class="info"><span class="tag">${esc(rec.category)}</span><h3>${esc(rec.title)}</h3>
      <p class="meta">${rec.minutes} menit · ${rec.stepCount} langkah video</p>
      <div class="ctl"><a class="btn" href="#/cook/${rec.id}">▶ Mulai masak</a><button class="btn amber" id="td">+ Menu hari ini</button></div></div></aside>` : ''}</section>
    <div class="section-head"><div><span class="meta">Pilihan untukmu</span><h2>Resep yang bisa kamu coba</h2></div></div>
    <div class="chips" id="chips">${CATS.map(c => `<button class="chip ${c === cat ? 'on' : ''}">${c}</button>`).join('')}</div>
    <div class="grid" id="g"></div>`;
  if (rec) $('#td').onclick = e => addToPlan(rec.id, 'hari-ini', e.target).catch(x => alert(x.message));
  const draw = () => {
    const f = cat === 'Semua' ? list : list.filter(r => r.category === cat);
    $('#g').innerHTML = f.length ? f.map(card).join('') : '<p class="empty">Belum ada resep di kategori ini.</p>';
  };
  $('#chips').onclick = e => {
    if (!e.target.classList.contains('chip')) return;
    cat = e.target.textContent;
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.textContent === cat));
    draw();
  };
  draw();
};

/* ===== Jelajahi resep & pencarian ===== */
// Baca: "halaman daftar resep, ada kotak pencarian dan saring kategori"
V.recipes = async q0 => {
  $('#app').innerHTML = `<h1>Jelajahi resep</h1><p class="lead">Pilih resep, cek bahan, lalu ikuti tutorial video langkah demi langkah.</p>
    <input class="search" id="q" placeholder="Cari resep, misalnya nasi goreng..." aria-label="Cari resep"><div class="grid" id="g"></div>`;
  $('#q').value = q0 || '';
  const load = async () => {
    const q = $('#q').value;
    const list = await api('/recipes?q=' + encodeURIComponent(q));
    $('#g').innerHTML = list.length ? list.map(card).join('') : `<p class="empty">Tidak ada resep untuk “${esc(q)}”. Coba kata kunci lain.</p>`;
  };
  let t; $('#q').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  load();
};

/* ===== Detail resep ===== */
// Baca: "halaman detail resep, menampilkan bahan, langkah, tombol simpan, dan tombol mulai masak"
V.recipe = async id => {
  const r = await api('/recipes/' + id);
  let fav = false;
  if (S.user) fav = (await api('/favorites/ids')).includes(r.id);
  const mine = S.user && r.userId === S.user.id;
  $('#app').innerHTML = `<a class="back" href="#/recipes">← Kembali ke resep</a>
    <div class="detail"><div class="art">${recipePic(r)}<span class="tag">${esc(r.category)}</span></div>
    <div class="panel"><span class="tag">${esc(r.category)}</span><h1 style="font-size:30px;margin-top:10px">${esc(r.title)}</h1>
      <p class="lead">${esc(r.description)}</p><p class="meta">${r.minutes} menit · ${esc(r.level)} · ${r.steps.length} langkah · oleh ${esc(r.author)}</p>
      <h2 style="font-size:17px">Bahan-bahan</h2><div class="ing">${r.ingredients.map(i => `<span>✓ ${esc(i)}</span>`).join('')}</div>
      <div class="ctl"><a class="btn" href="#/cook/${r.id}">Mulai tutorial video →</a>
        <button class="btn out" id="fv">${fav ? '♥ Tersimpan' : '♡ Simpan ke koleksi'}</button></div>
      <div class="ctl"><button class="btn amber" id="p1">+ Menu hari ini</button><button class="btn ghost" id="p2">+ Besok</button>
        ${mine ? '<button class="btn ghost" id="dl">Hapus resepku</button>' : ''}</div></div></div>`;
  $('#fv').onclick = async () => {
    if (needLogin()) return;
    await api('/favorites/' + r.id, { method: fav ? 'DELETE' : 'POST' });
    fav = !fav; $('#fv').textContent = fav ? '♥ Tersimpan' : '♡ Simpan ke koleksi';
  };
  $('#p1').onclick = e => addToPlan(r.id, 'hari-ini', e.target).catch(x => alert(x.message));
  $('#p2').onclick = e => addToPlan(r.id, 'besok', e.target).catch(x => alert(x.message));
  if (mine) $('#dl').onclick = async () => {
    if (!confirm('Hapus resep ini?')) return;
    await api('/recipes/' + r.id, { method: 'DELETE' }); location.hash = '#/collection/mine';
  };
};

/* ===== Mode masak =====
   Urutan sumber video per langkah:
   1) HLS terenkripsi AES-128 dari pipeline Kreator (kalau resep hasil unggahan & sudah ready)
   2) File klip per langkah di /media (mis. nasi_goreng_kampung_step1_480p.mp4)
   3) Simulasi teks kalau videonya memang belum ada (Pancake/Soto/Tempe)
   Langkah berikutnya di-prefetch (chunked loading) dan perpindahan otomatis
   bisa dimatikan lewat centang "Pindah otomatis". */
// slugifyTitle mengubah judul jadi nama file: "Tempe Goreng Tepung"
// menjadi tempe_goreng_tepung. Dari sinilah nama klip dicari di /media.
// Baca: "pekerjaan slugifyTitle, mengubah judul resep jadi nama file, misalnya Tempe Goreng Tepung jadi tempe_goreng_tepung"
function slugifyTitle(title) {
  return String(title || 'resep')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// Mengubah penanda waktu teks "01:00-01:35" menjadi detik mulai-selesai,
// dipakai kalau yang tersedia video utuh, bukan klip per langkah.
// Baca: "pekerjaan parseTimeRangeToSeconds, mengubah penanda waktu jadi detik mulai dan selesai"
function parseTimeRangeToSeconds(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.split('-').map(x => x.trim());
  if (parts.length !== 2) return null;
  const toSec = s => {
    const segs = s.split(':').map(Number);
    if (segs.some(Number.isNaN)) return null;
    if (segs.length === 2) return segs[0] * 60 + segs[1];
    if (segs.length === 3) return segs[0] * 3600 + segs[1] * 60 + segs[2];
    return null;
  };
  const start = toSec(parts[0]);
  const end = toSec(parts[1]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

// videoCandidateUrls: daftar alamat klip yang dicoba berurutan untuk
// satu langkah. Kualitas pilihan pengguna dicoba duluan, lalu kualitas
// lain yang tersedia (fallback kualitas terdekat), terakhir file tanpa
// akhiran kualitas. Yang pertama ada (HEAD ok) yang diputar.
// Baca: "pekerjaan videoCandidateUrls, menyusun alamat video per kualitas, ada cadangan turun kualitas kalau yang dipilih tidak ada"
function videoCandidateUrls(r, stepIndex, quality) {
  const step = (r.steps && r.steps[stepIndex]) || {};
  if (step.videoUrl) return [step.videoUrl];
  if (r.videoUrl) return [r.videoUrl];
  const slug = slugifyTitle(r.title);
  const n = stepIndex + 1;
  // Kualitas pilihan dulu, lalu kualitas lain yang tersedia untuk resep ini.
  // (Ayam Teriyaki & Tumis Kangkung baru punya 480p, jadi pilihan 720p
  //  otomatis turun ke 480p, bukan memutar video resep lain.)
  const qs = [...new Set([quality, 480, 360, 720])];
  return [
    ...qs.map(q => `/media/${slug}_step${n}_${q}p.mp4`),
    `/media/${slug}_step${n}.mp4`,
    `/media/${slug}.mp4`
  ];
}

// ===== Mode masak: halaman inti aplikasi =====
// Membuka resep, mencatat riwayat, lalu memutar klip per langkah.
// Sumber video diutamakan HLS terenkripsi dari pipeline kreator;
// kalau tidak ada, klip MP4 per langkah di /media.
// Baca: "halaman mode masak, ini yang paling penting, pemutar video per langkah ada di sini"
V.cook = async id => {
  const r = await api('/recipes/' + id);
  if (S.user) api('/history/' + id, { method: 'POST' }).catch(() => {});
  // Status HLS dari pipeline Kreator (perlu login karena kuncinya dilindungi JWT)
  let hlsSteps = {}, watermarkId = null;
  if (S.token) {
    try {
      const st = await api(`/creator/recipes/${id}/status`);
      watermarkId = st.watermarkId;
      (st.steps || []).forEach(s => { if (s.hlsUrl) hlsSteps[s.no] = s.hlsUrl; });
    } catch {}
  }
  let i = 0, p = 0, q = 480, mode = 'simulasi', fileMB = null, hls = null, wmPos = 0, tickN = 0;
  const photo = RECIPE_PHOTOS[String(r.title || '').trim().toLowerCase()];
  $('#app').innerHTML = `<a class="back" href="#/recipe/${r.id}">← Kembali ke detail resep</a>
    <h1 style="font-size:34px">${esc(r.title)}</h1><p class="lead">Ikuti klip yang sedang aktif. Langkah berikutnya dimuat lebih dulu, dan klip berpindah otomatis setelah selesai.</p>
    <div class="cook"><div>
      <div class="screen">${photo ? `<img class="bgimg" src="${esc(photo)}" alt="">` : ''}<div class="veil"></div>
        <div class="top"><span id="ct"></span>
        <select id="ql" aria-label="Kualitas video"><option value="0">Otomatis (HLS)</option><option value="360">360p · Hemat</option><option value="480" selected>480p · Standar</option><option value="720">720p · HD</option></select></div>
        <video id="vid" controls playsinline style="display:none"></video>
        <div class="mid" id="simBox"><div class="e">▶</div><h2 id="st"></h2><div id="sx"></div></div>
        <div class="bar"><div id="pb"></div></div><div class="wm" id="wm"></div></div>
      <div class="ctl"><button class="btn ghost" id="pv">← Sebelumnya</button><span style="flex:1"></span>
        <label class="auto"><input type="checkbox" id="auto" checked> Pindah otomatis</label>
        <button class="btn ghost" id="rp">↻ Ulangi klip</button><button class="btn" id="nx">Langkah berikutnya →</button></div>
      <div class="data" id="dt"></div></div>
      <aside class="panel"><span class="meta">Daftar tahapan</span><h2 style="font-size:18px">Langkah memasak</h2><div class="steps" id="sl"></div></aside></div>`;

  const vid = $('#vid'), simBox = $('#simBox');
  const WM_SPOTS = [
    { left: '14px', top: '52px' }, { right: '14px', top: '52px' },
    { right: '14px', bottom: '34px' }, { left: '14px', bottom: '34px' }
  ];
  // Watermark dinamis: teks identitas pengguna + jam, melayang di atas
  // video dan berpindah posisi berkala. Tujuannya, kalau video direkam
  // dan disebar, ketahuan akun siapa yang membocorkan.
  // Baca: "pekerjaan updateWatermark, memindahkan watermark identitas pengguna ke posisi lain tiap beberapa detik"
  const updateWatermark = move => {
    const wm = $('#wm'); if (!wm) return;
    wm.textContent = `DapurPintar · ${watermarkId || (S.user ? S.user.name : 'Guest')} · ${new Date().toLocaleTimeString('id-ID')}`;
    if (move) {
      wmPos = (wmPos + 1) % WM_SPOTS.length;
      wm.style.left = wm.style.right = wm.style.top = wm.style.bottom = '';
      Object.assign(wm.style, WM_SPOTS[wmPos]);
    }
  };
  updateWatermark(true);

  const stopHls = () => { if (hls) { hls.destroy(); hls = null; } };
  const showVideo = () => { vid.style.display = 'block'; simBox.style.display = 'none'; };
  const showSim = () => { stopHls(); vid.pause(); vid.removeAttribute('src'); vid.load();
    vid.style.display = 'none'; simBox.style.display = ''; mode = 'simulasi'; fileMB = null; };

  // Prefetch langkah berikutnya saja (chunked loading), bukan semua video.
  // prefetchNext = chunked loading: saat langkah ini diputar, langkah
  // BERIKUTNYA saja yang dimuat diam-diam di belakang, bukan semua video.
  // Hasilnya pindah langkah tanpa buffering, bandwidth tetap hemat.
  // Baca: "pekerjaan prefetchNext, memuat langkah berikutnya duluan di belakang layar biar tidak buffering"
  const prefetchNext = async stepIndex => {
    const next = stepIndex + 1;
    if (next >= r.steps.length) return;
    if (hlsSteps[next + 1]) { fetch(hlsSteps[next + 1]).catch(() => {}); return; }
    for (const url of videoCandidateUrls(r, next, q || 480)) {
      try {
        const head = await fetch(url, { method: 'HEAD' });
        if (head.ok) {
          const v = document.createElement('video');
          v.preload = 'metadata'; v.muted = true; v.src = url;
          return;
        }
      } catch {}
    }
  };

  // loadStepMedia: memilih dan memutar media satu langkah.
  // Ada HLS -> putar pakai hls.js (JWT disisipkan khusus saat mengambil
  // kunci AES, Safari memutar HLS native). Tidak ada -> coba kandidat
  // MP4 satu-satu. Tidak ada juga -> tampilkan panduan teks.
  const loadStepMedia = async stepIndex => {
    stopHls(); fileMB = null;
    const hlsUrl = hlsSteps[stepIndex + 1];
    if (hlsUrl) {
      mode = 'HLS AES-128'; showVideo();
      if (window.Hls && Hls.isSupported()) {
        // hls.js tidak menambah header sendiri, jadi JWT disisipkan khusus untuk kunci AES.
        hls = new Hls({ xhrSetup: (x, u) => { if (u.includes('/api/creator/keys/')) x.setRequestHeader('Authorization', 'Bearer ' + S.token); } });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (q) {
            const lv = hls.levels.findIndex(l => l.height === q);
            hls.currentLevel = lv >= 0 ? lv : -1;
          }
          vid.play().catch(() => {});
        });
        hls.loadSource(hlsUrl); hls.attachMedia(vid);
      } else { // Safari memutar HLS secara native
        vid.src = hlsUrl; vid.play().catch(() => {});
      }
      prefetchNext(stepIndex);
      return;
    }
    for (const url of videoCandidateUrls(r, stepIndex, q || 480)) {
      try {
        const head = await fetch(url, { method: 'HEAD' });
        if (head.ok) {
          mode = url.endsWith(`_${q}p.mp4`) || !q ? 'file /media' : 'file /media (kualitas terdekat)';
          const len = +head.headers.get('content-length');
          fileMB = len ? (len / 1048576).toFixed(1) : null;
          showVideo();
          const range = parseTimeRangeToSeconds((r.steps[stepIndex] || {}).time);
          const isFull = url === `/media/${slugifyTitle(r.title)}.mp4`;
          vid.dataset.full = isFull ? '1' : '';
          if (vid.getAttribute('src') !== url) { vid.src = url; vid.load(); }
          const seek = () => {
            vid.currentTime = (isFull && range && range.start < vid.duration) ? range.start : 0;
            vid.play().catch(() => {});
          };
          vid.onloadedmetadata = seek;
          if (vid.readyState >= 1) seek();
          prefetchNext(stepIndex);
          return;
        }
      } catch {}
    }
    showSim();
  };

  const draw = () => {
    const s = r.steps[i];
    $('#ct').textContent = `LANGKAH ${i + 1} DARI ${r.steps.length}`;
    $('#st').textContent = s.title; $('#sx').textContent = s.text;
    $('#pv').disabled = i === 0;
    $('#nx').textContent = i === r.steps.length - 1 ? 'Selesai ✓' : 'Langkah berikutnya →';
    $('#dt').innerHTML = `<b>${esc(s.title)}</b> — ${esc(s.text)}<br>` +
      (mode === 'simulasi'
        ? 'Video langkah ini belum tersedia, jadi yang tampil panduan teksnya dulu.'
        : `Sumber: ${mode}${q ? ` · kualitas ${q}p` : ' · kualitas menyesuaikan jaringan'}${fileMB ? ` · ukuran klip ${fileMB} MB` : ''}. Langkah berikutnya sudah dimuat lebih dulu.`);
    $('#sl').innerHTML = r.steps.map((x, k) => `<button class="step ${k === i ? 'on' : ''}" data-k="${k}"><b class="n">${k + 1}</b><span><b>${esc(x.title)}</b><small>${esc(x.time)} · Klip ${k + 1}</small></span></button>`).join('');
    updateWatermark(false);
  };

  const tick = () => {
    tickN++;
    updateWatermark(tickN % 20 === 0); // watermark berpindah posisi tiap ±4 detik
    if (mode === 'simulasi') { p = Math.min(100, p + 2); $('#pb').style.width = p + '%'; }
  };

  // Klip selesai: kalau centang "Pindah otomatis" aktif, langsung
  // lanjut ke langkah berikutnya; kalau tidak, tunggu pengguna menekan.
  const stepDone = () => {
    $('#pb').style.width = '100%';
    if ($('#auto').checked && i < r.steps.length - 1) go(i + 1);
  };
  vid.ontimeupdate = () => {
    if (mode === 'simulasi' || !vid.duration) return;
    const range = parseTimeRangeToSeconds((r.steps[i] || {}).time);
    if (vid.dataset.full && range && range.end <= vid.duration) {
      $('#pb').style.width = Math.max(0, Math.min(100, ((vid.currentTime - range.start) / (range.end - range.start)) * 100)) + '%';
      if (vid.currentTime >= range.end) { vid.pause(); stepDone(); }
    } else {
      $('#pb').style.width = Math.min(100, (vid.currentTime / vid.duration) * 100) + '%';
    }
  };
  vid.onended = stepDone;

  const go = async k => {
    if (k < 0 || k >= r.steps.length) return;
    i = k; p = 0; $('#pb').style.width = '0%';
    draw();
    await loadStepMedia(i);
    draw();
  };

  $('#pv').onclick = () => go(i - 1);
  $('#nx').onclick = () => i < r.steps.length - 1 ? go(i + 1) : (location.hash = '#/recipe/' + r.id);
  $('#rp').onclick = () => {
    if (mode === 'simulasi') { go(i); return; }
    const range = parseTimeRangeToSeconds((r.steps[i] || {}).time);
    vid.currentTime = (vid.dataset.full && range) ? range.start : 0;
    vid.play().catch(() => {});
  };
  $('#ql').onchange = async e => { q = +e.target.value; await loadStepMedia(i); draw(); };
  $('#sl').onclick = e => { const b = e.target.closest('.step'); if (b) go(+b.dataset.k); };

  await go(0);
  S.timer = setInterval(tick, 200);
};

/* ===== Koleksi: favorit, riwayat, resepku ===== */
// Baca: "halaman koleksi, menampilkan resep favorit dan riwayat tontonan"
V.collection = async tab => {
  if (needLogin()) return;
  const T = { favorites: ['Favorit', '/favorites', 'Belum ada resep favorit.'], history: ['Riwayat', '/history', 'Riwayat masih kosong.'], mine: ['Resepku', '/my-recipes', 'Kamu belum menulis resep.'] };
  if (!T[tab]) tab = 'favorites';
  const list = await api(T[tab][1]);
  $('#app').innerHTML = `<span class="meta"><b>Tersimpan di akunmu</b></span><h1 style="font-size:34px">Koleksi Resep</h1>
    <div class="chips">${Object.entries(T).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/collection/${k}">${v[0]}</a>`).join('')}</div>
    ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<p class="empty">${T[tab][2]} <a class="more" href="#/${tab === 'mine' ? 'add' : 'recipes'}">${tab === 'mine' ? '+ Tulis resep' : 'Jelajahi resep'}</a></p>`}`;
};

/* ===== Rencana menu ===== */
// Baca: "halaman rencana menu, menampilkan jadwal masak hari ini dan besok"
V.plan = async day => {
  if (needLogin()) return;
  day = day === 'besok' ? 'besok' : 'hari-ini';
  const [plan, all] = await Promise.all([api('/menu-plan'), api('/recipes')]);
  const items = plan.filter(x => x.day === day);
  $('#app').innerHTML = `<span class="meta"><b>Perencanaan</b></span><h1 style="font-size:34px">Rencana Menu</h1>
    <div class="chips"><a class="chip ${day === 'hari-ini' ? 'on' : ''}" href="#/plan/hari-ini">Hari ini</a><a class="chip ${day === 'besok' ? 'on' : ''}" href="#/plan/besok">Besok</a></div>
    ${items.length ? items.map(x => `<div class="row"><span class="who">${RECIPE_PHOTOS[String(x.title||'').trim().toLowerCase()] ? `<img src="${RECIPE_PHOTOS[String(x.title||'').trim().toLowerCase()]}" alt="">` : esc(x.emoji)} ${esc(x.title)}</span><span class="ctl" style="margin:0"><a class="btn amber" href="#/cook/${x.id}">Masak</a><button class="btn out" data-del="${x.planId}">Hapus</button></span></div>`).join('')
      : '<p class="empty">Belum ada menu untuk hari ini. Tambahkan dari daftar di bawah.</p>'}
    <div class="addrow"><select id="sel" aria-label="Pilih resep">${all.map(r => `<option value="${r.id}">${esc(r.emoji)} ${esc(r.title)}</option>`).join('')}</select><button class="btn" id="add">+ Tambah</button></div>`;
  $('#add').onclick = async () => { await api('/menu-plan', { method: 'POST', body: { recipeId: +$('#sel').value, day } }); route(); };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await api('/menu-plan/' + b.dataset.del, { method: 'DELETE' }); route(); });
};

/* ===== Tambah resep (semua pengguna) ===== */
// Baca: "halaman tulis resep, form buat menambah resep teks"
V.add = () => {
  if (needLogin()) return;
  $('#app').innerHTML = `<form class="panel form wide" id="f"><h1 style="font-size:28px">Tulis resepmu</h1>
    <p class="lead">Bagikan resep buatanmu. Setiap baris langkah akan jadi satu klip tutorial.</p>
    <label for="t">Judul resep</label><input id="t" required placeholder="Contoh: Sambal Terasi">
    <label for="d">Deskripsi singkat</label><input id="d" placeholder="Satu kalimat tentang resep ini">
    <div class="two"><div><label for="c">Kategori</label><select id="c">${CATS.slice(1).map(c => `<option>${c}</option>`).join('')}</select></div>
    <div><label for="m">Waktu (menit)</label><input id="m" type="number" min="1" value="20"></div></div>
    <label for="lv">Tingkat kesulitan</label><select id="lv"><option>Mudah</option><option>Sedang</option><option>Sulit</option></select>
    <label for="i">Bahan (satu per baris)</label><textarea id="i" required placeholder="2 siung bawang putih&#10;1 sdm kecap"></textarea>
    <label for="s">Langkah (satu per baris, format: Judul | Penjelasan)</label><textarea id="s" required placeholder="Siapkan bahan | Iris bawang dan cabai&#10;Tumis | Tumis hingga harum"></textarea>
    <div id="er"></div><button class="btn">Terbitkan resep</button></form>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const lines = v => v.split('\n').map(x => x.trim()).filter(Boolean);
    try {
      const res = await api('/recipes', { method: 'POST', body: {
        title: $('#t').value, description: $('#d').value, category: $('#c').value, minutes: $('#m').value, level: $('#lv').value,
        ingredients: lines($('#i').value),
        steps: lines($('#s').value).map(x => { const [a, ...b] = x.split('|'); return { title: a, text: b.join('|') }; })
      } });
      location.hash = '#/recipe/' + res.id;
    } catch (x) { $('#er').innerHTML = `<div class="err">${esc(x.message)}</div>`; }
  };
};

/* ===== Login & daftar (tanpa pilihan peran) ===== */
// Baca: "halaman masuk, memakai form akun versi login"
V.login = () => authForm(false);
// Baca: "halaman daftar, memakai form akun versi buat akun"
V.register = () => authForm(true);
// Baca: "pekerjaan authForm, menggambar form masuk atau daftar, tergantung masukannya"
function authForm(reg) {
  $('#app').innerHTML = `<form class="panel form" id="f"><h1 style="font-size:28px">${reg ? 'Buat akun baru' : 'Selamat datang kembali'}</h1>
    <p class="lead">${reg ? 'Satu akun untuk memasak dan membagikan resepmu.' : 'Masuk untuk melanjutkan resep dan aktivitas memasakmu.'}</p>
    ${reg ? '<label for="n">Nama lengkap</label><input id="n" required placeholder="Nama kamu">' : ''}
    <label for="e">Email</label><input id="e" type="email" required placeholder="nama@email.com">
    <label for="p">Password</label><input id="p" type="password" required ${reg ? 'minlength="8" placeholder="Minimal 8 karakter"' : 'placeholder="Masukkan password"'}>
    <div id="er"></div><button class="btn">${reg ? 'Buat akun' : 'Masuk'}</button>
    <p class="meta" style="text-align:center;margin-top:14px">${reg ? 'Sudah punya akun? <a class="more" href="#/login">Masuk</a>' : 'Belum punya akun? <a class="more" href="#/register">Daftar sekarang</a>'}</p></form>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    try {
      const body = { email: $('#e').value, password: $('#p').value };
      if (reg) body.name = $('#n').value;
      setSession(await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body }));
      location.hash = '#/';
    } catch (x) { $('#er').innerHTML = `<div class="err">${esc(x.message)}</div>`; }
  };
}

/* ===== Router ===== */
// Baca: "konstan ACTIVE, isinya peta halaman mana yang menu navigasinya menyala"
const ACTIVE = { '': 'home', home: 'home', recipes: 'recipes', recipe: 'recipes', cook: 'recipes', collection: 'collection', plan: 'plan', add: 'add' };
// Router sederhana berbasis hash (#/..., #/recipe/3, dst):
// satu halaman HTML, isi diganti JavaScript sesuai alamat di URL.
// Baca: "pekerjaan async route, membaca alamat halaman lalu menampilkan halaman yang sesuai"
async function route() {
  clearInterval(S.timer);
  const m = (location.hash || '#/').match(/^#\/([\w-]*)\/?(.*)$/) || [];
  const name = m[1] || 'home', arg = decodeURIComponent(m[2] || '');
  nav(ACTIVE[name], name === 'recipes' ? arg : '');
  try { await (V[name] || V.home)(arg); window.scrollTo(0, 0); }
  catch (e) { $('#app').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}
addEventListener('hashchange', route);
route();