/* ===== State & helper ===== */
const S = { token: localStorage.getItem('dp_token'), user: JSON.parse(localStorage.getItem('dp_user') || 'null'), timer: null };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['Semua', 'Lauk Utama', 'Sarapan', 'Berkuah', 'Gorengan', 'Tumis'];

// Sesuaikan nama file foto di folder public/images/ jika ekstensinya .png atau .webp
const RECIPE_PHOTOS = {
  'nasi goreng kampung': '/images/nasi-goreng-kampung.jpg',
  'tumis kangkung bawang putih': '/images/tumis-kangkung-bawang-putih.jpg',
  'ayam teriyaki': '/images/ayam-teriyaki.jpg',
};

function recipePic(r, cls = '') {
  const src = RECIPE_PHOTOS[String(r?.title || '').trim().toLowerCase()];
  const em = `<span class="em">${esc(r?.emoji || '🍳')}</span>`;
  if (!src) return em;
  const hiddenEm = `<span class="em" style="display:none">${esc(r?.emoji || '🍳')}</span>`;
  const onErr = `this.remove();const nxt=this.parentElement.querySelector('.em');if(nxt)nxt.style.display='';`;
  return `<img src="${esc(src)}" alt="${esc(r?.title || '')}" class="${cls}" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="${onErr}">${hiddenEm}`;
}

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
function setSession(d) {
  S.token = d.token; S.user = d.user;
  localStorage.setItem('dp_token', d.token); localStorage.setItem('dp_user', JSON.stringify(d.user));
}
function logout(go = true) {
  S.token = null; S.user = null; localStorage.removeItem('dp_token'); localStorage.removeItem('dp_user');
    if (go) { if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/'; }
}
const needLogin = () => { if (!S.user) { location.hash = '#/login'; return true; } return false; };

/* ===== Navbar ===== */
function nav(active, q) {
  const l = (h, t, k) => `<a href="${h}" class="${active === k ? 'on' : ''}">${t}</a>`;
  $('#nav').innerHTML = `
    <a class="logo" href="#/"><i>🍅</i><span>Dapur<b>Pintar</b></span></a>
    <form class="sf" id="sf"><input id="sq" placeholder="Cari resep, mis. kangkung, ayam..." aria-label="Cari resep"></form>
    <nav class="links">${l('#/', 'Beranda', 'home')}${l('#/recipes', 'Jelajahi Resep', 'recipes')}${l('#/collection', 'Koleksi', 'collection')}${l('#/plan', 'Rencana Menu', 'plan')}${l('#/add', '+ Resep', 'add')}</nav>
    <div class="auth">${S.user
      ? `<span>Halo, <b>${esc(S.user.name.split(' ')[0])}</b></span><button class="btn ghost" id="lo">Keluar</button>`
      : `<a class="btn ghost" href="#/login">Masuk</a><a class="btn" href="#/register">Daftar</a>`}</div>`;
  $('#sq').value = q || '';
  $('#sf').onsubmit = e => { e.preventDefault(); location.hash = '#/recipes/' + encodeURIComponent($('#sq').value.trim()); };
  const lo = $('#lo'); if (lo) lo.onclick = () => logout();
}

const card = r => `<article class="rc">
  <div class="pic" style="background:${esc(r.color)}">${recipePic(r)}</div>
  <div class="bd"><div class="meta">${r.minutes} menit · ${r.stepCount} langkah video</div>
    <h3>${esc(r.title)}</h3><p>${esc(r.description)}</p>
    <div class="ft"><span class="tag">${esc(r.category)}</span><a class="more" href="#/recipe/${r.id}">Lihat resep →</a></div></div></article>`;

async function addToPlan(id, day, btn) {
  if (needLogin()) return;
  await api('/menu-plan', { method: 'POST', body: { recipeId: id, day } });
  btn.textContent = '✓ Masuk rencana'; btn.disabled = true;
}

const V = {};

/* ===== Beranda ===== */
V.home = async () => {
  const [list, rec] = await Promise.all([api('/recipes'), api('/recommendation').catch(() => null)]);
  let cat = 'Semua';
  $('#app').innerHTML = `
    <section class="hero"><div>
      <h1>Setiap langkah, <span class="aksen">lebih mudah.</span></h1>
      <p class="lead">DapurPintar membantumu memasak lewat klip video singkat per langkah. Tonton bagian yang dibutuhkan, ulangi tanpa mencari durasi manual, dan lanjutkan memasak dengan nyaman.</p>
      <div class="ctl"><a class="btn" href="#/recipes">Jelajahi resep</a>${S.user ? '<a class="btn ghost" href="#/add">+ Tulis resepmu</a>' : '<a class="btn ghost" href="#/register">Buat akun</a>'}</div>
    </div>${rec ? `<aside class="today"><span class="meta"><b>Rekomendasi menu hari ini</b></span>
      <div class="pic">${recipePic(rec)}</div><h3>${esc(rec.title)}</h3>
      <p class="meta">${rec.minutes} menit · ${esc(rec.category)} · ${rec.stepCount} langkah</p>
      <div class="ctl"><a class="btn" href="#/recipe/${rec.id}">Lihat resep →</a><button class="btn amber" id="td">+ Menu hari ini</button></div></aside>` : ''}</section>
    <h2>Resep yang bisa kamu coba</h2>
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
V.recipe = async id => {
  const r = await api('/recipes/' + id);
  let fav = false;
  if (S.user) fav = (await api('/favorites/ids')).includes(r.id);
  const mine = S.user && r.userId === S.user.id;
  $('#app').innerHTML = `<a class="back" href="#/recipes">← Kembali ke resep</a>
    <div class="detail"><div class="art" style="background:${esc(r.color)}">${recipePic(r)}</div>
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

/* ===== Mode masak ===== */
function slugifyTitle(title) {
  return String(title || 'resep')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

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

function videoCandidateUrls(r, stepIndex, quality) {
  const step = (r.steps && r.steps[stepIndex]) || {};
  if (step.videoUrl) return [step.videoUrl];
  if (r.videoUrl) return [r.videoUrl];
  const slug = slugifyTitle(r.title);
  const n = stepIndex + 1;
  return [
    `/media/${slug}_step${n}_${quality}p.mp4`,
    `/media/${slug}_${quality}p.mp4`,
    `/media/${slug}_step${n}.mp4`,
    `/media/${slug}.mp4`,
    `/media/nasi_goreng_kampung_${quality}p.mp4`,
    `/media/nasi_goreng_kampung.mp4`
  ];
}

V.cook = async id => {
  const r = await api('/recipes/' + id);
  if (S.user) api('/history/' + id, { method: 'POST' }).catch(() => {});
  let i = 0, p = 0, q = 480, usingRealVideo = false;
  const mb = () => ({ 360: 2, 480: 3, 720: 6 }[q]);
  $('#app').innerHTML = `<a class="back" href="#/recipe/${r.id}">← Kembali ke detail resep</a>
    <h1 style="font-size:32px">${esc(r.title)}</h1><p class="lead">Ikuti klip yang sedang aktif. Langkah berikutnya akan dimuat saat dibutuhkan.</p>
    <div class="cook"><div>
      <div class="screen"><div class="top"><span id="ct"></span>
        <select id="ql" aria-label="Kualitas video"><option value="360">360p · Hemat</option><option value="480" selected>480p · Standar</option><option value="720">720p · HD</option></select></div>
        <video id="vid" controls playsinline style="width:100%;max-height:360px;background:#000;border-radius:12px;display:none"></video>
        <div class="mid" id="simBox"><div class="e">${esc(r.emoji)}</div><h2 id="st"></h2><div id="sx" style="opacity:.8;font-size:14px"></div></div>
        <div class="bar"><div id="pb"></div></div><div class="wm" id="wm"></div></div>
      <div class="ctl"><button class="btn ghost" id="pv">← Sebelumnya</button><span style="flex:1"></span>
        <button class="btn ghost" id="rp">↻ Ulangi klip</button><button class="btn" id="nx">Langkah berikutnya →</button></div>
      <div class="data" id="dt"></div></div>
      <aside class="panel"><span class="meta">Daftar tahapan</span><h2 style="font-size:18px">Langkah memasak</h2><div class="steps" id="sl"></div></aside></div>`;

  const vid = $('#vid');
  const simBox = $('#simBox');

  const updateWatermark = () => {
    $('#wm').textContent = `DapurPintar · User: ${S.user ? S.user.name : 'Guest'} · ${new Date().toLocaleTimeString('id-ID')}`;
  };

  const loadStepMedia = async stepIndex => {
    const step = r.steps[stepIndex] || {};
    const candidates = videoCandidateUrls(r, stepIndex, q);
    const range = parseTimeRangeToSeconds(step.time);

    for (const url of candidates) {
      try {
        const head = await fetch(url, { method: 'HEAD' });
        if (head.ok) {
          usingRealVideo = true;
          vid.style.display = 'block';
          simBox.style.display = 'none';
          if (vid.getAttribute('src') !== url) {
            vid.src = url;
            vid.load();
          }
          vid.onloadedmetadata = () => {
            if (range && range.start < vid.duration) {
              vid.currentTime = range.start;
            } else {
              vid.currentTime = 0;
            }
            vid.play().catch(() => {});
          };
          if (vid.readyState >= 1) {
            vid.currentTime = (range && range.start < vid.duration) ? range.start : 0;
            vid.play().catch(() => {});
          }
          return;
        }
      } catch {}
    }

    usingRealVideo = false;
    vid.pause();
    vid.removeAttribute('src');
    vid.style.display = 'none';
    simBox.style.display = '';
  };

  const draw = () => {
    const s = r.steps[i];
    $('#ct').textContent = `LANGKAH ${i + 1} DARI ${r.steps.length}`;
    $('#st').textContent = s.title; $('#sx').textContent = s.text;
    $('#pv').disabled = i === 0;
    $('#nx').textContent = i === r.steps.length - 1 ? 'Selesai ✓' : 'Langkah berikutnya →';
    $('#dt').innerHTML = `<b>Penggunaan data (${usingRealVideo ? 'file /media' : 'simulasi'})</b><br>Kualitas ${q}p · estimasi ${mb()} MB untuk klip ini.`;
    $('#sl').innerHTML = r.steps.map((x, k) => `<button class="step ${k === i ? 'on' : ''}" data-k="${k}"><b class="n">${k + 1}</b><span><b>${esc(x.title)}</b><small>${esc(x.time)} · Klip ${k + 1}</small></span></button>`).join('');
    updateWatermark();
  };

  const tick = () => {
    updateWatermark();
    if (!usingRealVideo) {
      p = Math.min(100, p + 2);
      $('#pb').style.width = p + '%';
    }
  };

  vid.ontimeupdate = () => {
    if (!usingRealVideo || !vid.duration) return;
    const step = r.steps[i] || {};
    const range = parseTimeRangeToSeconds(step.time);
    if (range && range.end > range.start && range.end <= vid.duration) {
      const pct = Math.max(0, Math.min(100, ((vid.currentTime - range.start) / (range.end - range.start)) * 100));
      $('#pb').style.width = pct + '%';
      if (vid.currentTime >= range.end) {
        vid.pause();
      }
    } else {
      const pct = Math.max(0, Math.min(100, (vid.currentTime / vid.duration) * 100));
      $('#pb').style.width = pct + '%';
    }
  };

  vid.onended = () => {
    $('#pb').style.width = '100%';
  };

  const go = async k => {
    if (k < 0 || k >= r.steps.length) return;
    i = k;
    p = 0;
    $('#pb').style.width = '0%';
    draw();
    await loadStepMedia(i);
    draw();
  };

  $('#pv').onclick = () => go(i - 1);
  $('#nx').onclick = () => i < r.steps.length - 1 ? go(i + 1) : (location.hash = '#/recipe/' + r.id);
  $('#rp').onclick = async () => {
    if (usingRealVideo) {
      const step = r.steps[i] || {};
      const range = parseTimeRangeToSeconds(step.time);
      vid.currentTime = range ? range.start : 0;
      vid.play().catch(() => {});
    } else {
      go(i);
    }
  };
  $('#ql').onchange = async e => {
    q = +e.target.value;
    draw();
    await loadStepMedia(i);
    draw();
  };
  $('#sl').onclick = e => { const b = e.target.closest('.step'); if (b) go(+b.dataset.k); };

  await go(0);
  S.timer = setInterval(tick, 200);
};

/* ===== Koleksi: favorit, riwayat, resepku ===== */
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
V.plan = async day => {
  if (needLogin()) return;
  day = day === 'besok' ? 'besok' : 'hari-ini';
  const [plan, all] = await Promise.all([api('/menu-plan'), api('/recipes')]);
  const items = plan.filter(x => x.day === day);
  $('#app').innerHTML = `<span class="meta"><b>Perencanaan</b></span><h1 style="font-size:34px">Rencana Menu</h1>
    <div class="chips"><a class="chip ${day === 'hari-ini' ? 'on' : ''}" href="#/plan/hari-ini">Hari ini</a><a class="chip ${day === 'besok' ? 'on' : ''}" href="#/plan/besok">Besok</a></div>
    ${items.length ? items.map(x => `<div class="row"><span>${esc(x.emoji)} ${esc(x.title)}</span><span class="ctl" style="margin:0"><a class="btn amber" href="#/cook/${x.id}">Masak</a><button class="btn out" data-del="${x.planId}">Hapus</button></span></div>`).join('')
      : '<p class="empty">Belum ada menu untuk hari ini. Tambahkan dari daftar di bawah.</p>'}
    <div class="addrow"><select id="sel" aria-label="Pilih resep">${all.map(r => `<option value="${r.id}">${esc(r.emoji)} ${esc(r.title)}</option>`).join('')}</select><button class="btn" id="add">+ Tambah</button></div>`;
  $('#add').onclick = async () => { await api('/menu-plan', { method: 'POST', body: { recipeId: +$('#sel').value, day } }); route(); };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await api('/menu-plan/' + b.dataset.del, { method: 'DELETE' }); route(); });
};

/* ===== Tambah resep (semua pengguna) ===== */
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
V.login = () => authForm(false);
V.register = () => authForm(true);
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
const ACTIVE = { '': 'home', home: 'home', recipes: 'recipes', recipe: 'recipes', cook: 'recipes', collection: 'collection', plan: 'plan', add: 'add' };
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