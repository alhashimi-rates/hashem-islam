/* الحليم — كل ما يخص المسلم
   تصميم وتطوير: هاشم أحمد عبد الحليم */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');

/* ---------------- storage ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('alhalim:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('alhalim:' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('alhalim:' + k); } catch (e) {} }
};

const settings = {
  theme: store.get('theme', 'light'),
  qfs: store.get('qfs', 26),
  tafsir: store.get('tafsir', false),
  trans: store.get('trans', false),
  method: store.get('method', 5),
  loc: store.get('loc', null)
};

const METHODS = [
  { id: 5, name: 'الهيئة المصرية العامة للمساحة' },
  { id: 3, name: 'رابطة العالم الإسلامي' },
  { id: 4, name: 'أم القرى (مكة المكرمة)' },
  { id: 2, name: 'الجمعية الإسلامية لأمريكا الشمالية' },
  { id: 1, name: 'جامعة العلوم الإسلامية بكراتشي' },
  { id: 8, name: 'منطقة الخليج' },
  { id: 7, name: 'المعهد الجغرافي الوطني (تونس)' },
  { id: 12, name: 'الاتحاد الإسلامي الفرنسي' },
  { id: 13, name: 'رئاسة الشؤون الدينية التركية' },
  { id: 16, name: 'دبي' }
];

const DEFAULT_LOC = { lat: 32.1167, lon: 20.0667, name: 'بنغازي' };

/* ---------------- utils ---------------- */
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ARD = '٠١٢٣٤٥٦٧٨٩';
const arN = n => String(n).replace(/[0-9]/g, d => ARD[+d]);
const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
}

let timers = [];
function clearTimers(){ timers.forEach(t=>clearInterval(t)); timers=[]; }

const jsonCache = new Map();

async function loadSurah(n) {
  const b = Math.ceil(n / 20);
  const bundle = await loadJSON('qb-' + b + '.json');
  return bundle[String(n)];
}

async function loadJSON(path) {
  if (jsonCache.has(path)) return jsonCache.get(path);
  const p = fetch(path, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  jsonCache.set(path, p);
  p.catch(() => jsonCache.delete(path));
  return p;
}

function spinner() { return `<div class="loading"><div class="spinner"></div></div>`; }
function emptyBox(msg, sub) {
  return `<div class="empty">${icon('i-info')}<div>${esc(msg)}</div>${sub ? `<div class="row-sub" style="margin-top:6px">${esc(sub)}</div>` : ''}</div>`;
}
function errorBox(e) {
  return `<div class="empty">${icon('i-info')}<div>تعذّر تحميل المحتوى</div><div class="row-sub">${esc(e && e.message ? e.message : 'خطأ')}</div>
  <div style="margin-top:14px"><button class="hero-btn" onclick="location.reload()">إعادة المحاولة</button></div></div>`;
}
function copyText(txt) {
  const done = () => toast('تم النسخ');
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
  } else fallbackCopy(txt, done);
}
function fallbackCopy(txt, done) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('تعذّر النسخ'); }
  document.body.removeChild(ta);
}
async function shareText(title, txt) {
  if (navigator.share) {
    try { await navigator.share({ title, text: txt }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(txt);
}

/* ---------------- hijri ---------------- */
function hijriToday() {
  try {
    const f = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
    return f.format(new Date());
  } catch (e) {
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  }
}
function gregToday() {
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
}

/* ---------------- prayer times ---------------- */
function ddmmyyyy(d) {
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${d.getFullYear()}`;
}
function locNow() { return settings.loc || DEFAULT_LOC; }

async function fetchTimings(date) {
  const loc = locNow();
  const key = `pt:${ddmmyyyy(date)}:${loc.lat.toFixed(3)}:${loc.lon.toFixed(3)}:${settings.method}`;
  const cached = store.get(key, null);
  try {
    const r = await fetch(`https://api.aladhan.com/v1/timings/${ddmmyyyy(date)}?latitude=${loc.lat}&longitude=${loc.lon}&method=${settings.method}&school=0`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const out = {
      timings: j.data.timings,
      hijri: j.data.date.hijri,
      greg: j.data.date.gregorian,
      meta: j.data.meta,
      lat: loc.lat, lon: loc.lon, name: loc.name
    };
    store.set(key, out);
    return out;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

const PRAYER_KEYS = [
  ['Fajr', 'الفجر'], ['Sunrise', 'الشروق'], ['Dhuhr', 'الظهر'],
  ['Asr', 'العصر'], ['Maghrib', 'المغرب'], ['Isha', 'العشاء']
];

function t12(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  const ampm = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}
function minutesOf(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }

function nextPrayer(timings) {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  for (const [k, name] of PRAYER_KEYS) {
    if (k === 'Sunrise') continue;
    const mins = minutesOf(timings[k]);
    if (mins > cur) return { key: k, name, at: timings[k], inMin: mins - cur };
  }
  const fajr = minutesOf(timings.Fajr);
  return { key: 'Fajr', name: 'الفجر', at: timings.Fajr, inMin: 24 * 60 - cur + fajr, tomorrow: true };
}
function humanMin(m) {
  const h = Math.floor(m / 60), r = m % 60;
  if (h <= 0) return `بعد ${r} دقيقة`;
  return `بعد ${h} ساعة${r ? ' و' + r + ' دقيقة' : ''}`;
}

function qiblaBearing(lat, lon) {
  const K = { lat: 21.4225, lon: 39.8262 };
  const p1 = lat * Math.PI / 180, p2 = K.lat * Math.PI / 180, dl = (K.lon - lon) * Math.PI / 180;
  const y = Math.sin(dl), x = Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl);
  let b = Math.atan2(y, x) * 180 / Math.PI;
  return (b + 360) % 360;
}

/* ---------------- theme ---------------- */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', settings.theme);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', settings.theme === 'dark' ? '#05170f' : '#0a3b2a');
  const btn = $('#themeBtn');
  if (btn) btn.innerHTML = icon(settings.theme === 'dark' ? 'i-sun' : 'i-moon');
}

/* ---------------- chrome ---------------- */
const SECTION_TABS = { quran: 'quran', adhkar: 'adhkar', prayer: 'prayer', '': 'home' };
function updateChrome(parts) {
  const root = parts[0] || '';
  const back = $('#backBtn');
  const deep = parts.length > 0 && !['', 'more'].includes(root);
  back.hidden = !(parts.length > 1 || (deep && !['quran', 'adhkar', 'prayer'].includes(root) && parts.length > 0));
  back.hidden = parts.length <= 1 && !['names', 'seerah', 'fiqh', 'hadith', 'munaasabat', 'library', 'about', 'settings'].includes(root);
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  const tabName = SECTION_TABS[root] || (root === 'more' || root === '' ? (root === 'more' ? 'more' : 'home') : 'more');
  const el = document.querySelector(`.tab[data-tab="${tabName}"]`);
  if (el) el.classList.add('active');
  document.title = 'الحليم — كل ما يخص المسلم';
}

/* ---------------- router ---------------- */
async function render() {
  clearTimers();
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
  updateChrome(parts);
  try { window.scrollTo(0, 0); } catch (e) {}
  const [a, b, c] = parts;
  try {
    document.body.classList.toggle('mp-mode', a === 'mushaf');
    if (!a) return viewHome();
    if (a === 'quran') return b ? viewSurah(+b) : viewSurahList();
    if (a === 'adhkar') return b ? (c ? viewAdhkarChapter(b, +c) : viewAdhkarGroup(b)) : viewAdhkar();
    if (a === 'duas') return b ? (b === 'q' ? viewDuaCat(+c) : viewDuaHisn(c)) : viewDuas();
    if (a === 'prayer') return b === 'month' ? viewMonth() : viewPrayer();
    if (a === 'names') return viewNames();
    if (a === 'seerah') return b ? (b === 'battle' ? viewBattle(c) : b === 'book' ? viewSeerahBook(c) : viewSeerah()) : viewSeerah();
    if (a === 'fiqh') return b ? (c ? viewFiqhChapter(b, +c) : viewFiqhGroup(b)) : viewFiqh();
    if (a === 'hadith') return b ? viewHadithItem(+b) : viewHadith();
    if (a === 'munaasabat') return viewMunaasabat();
    if (a === 'library') return b ? (c ? viewLibChapter(b, +c) : viewLibBook(b)) : viewLibrary();
    if (a === 'tasbih') return viewTasbih();
    if (a === 'tools') return viewTools();
    if (a === 'player') return b ? (b === 'r' ? viewReciter(c) : viewPlayer()) : viewPlayer();
    if (a === 'reciters') return viewReciters();
    if (a === 'adhan') return viewAdhan();
    if (a === 'qibla') return viewQibla();
    if (a === 'stats') return viewStats();
    if (a === 'khatma') return viewKhatma();
    if (a === 'habits') return viewHabits();
    if (a === 'quiz') return viewQuiz();
    if (a === 'tasmi3') return b ? viewTasmi3Surah(+b) : viewTasmi3();
    if (a === 'prophets') return b ? viewProphet(b) : viewProphets();
    if (a === 'dhikr') return viewDhikr();
    if (a === 'mushaf') return viewMushaf(+b || 1);
    if (a === 'index') return viewIndex();
    if (a === 'learn-prayer') return viewLearnPrayer();
    if (a === 'search') return viewSearch(parts.slice(1).join('/'));
    if (a === 'zakat') return viewZakat();
    if (a === 'qada') return viewQada();
    if (a === 'hajj') return viewHajj();
    if (a === 'dua-wall') return viewDuaWall();
    if (a === 'kids') return b ? viewKidsSurah(+b) : viewKids();
    if (a === 'about') return viewAbout();
    if (a === 'settings') return viewSettings();
    if (a === 'more') return viewMore();
    app.innerHTML = emptyBox('الصفحة غير موجودة');
  } catch (e) {
    app.innerHTML = errorBox(e);
  }
}
window.addEventListener('hashchange', render);

/* ---------------- home ---------------- */
const SECTIONS = [
  { id: 'quran', title: 'القرآن الكريم', desc: 'المصحف كامل + تفسير وترجمة', ic: 'i-quran' },
  { id: 'adhkar', title: 'الأذكار', desc: 'الصباح والمساء والنوم والصلاة', ic: 'i-beads' },
  { id: 'duas', title: 'الأدعية', desc: 'أدعية الأنبياء والكرب والاستخارة', ic: 'i-hands' },
  { id: 'prayer', title: 'مواقيت الصلاة', desc: 'المواقيت + القبلة + التقويم', ic: 'i-mosque' },
  { id: 'tasbih', title: 'المسبحة', desc: 'عدّاد التسبيح مع الأذكار', ic: 'i-beads' },
  { id: 'tools', title: 'أدوات المسلم', desc: 'تسميع وختمة وعادات ومسابقة', ic: 'i-gear' },
  { id: 'qibla', title: 'القبلة والمساجد', desc: 'اتجاه القبلة وأقرب مسجد', ic: 'i-compass' },
  { id: 'stats', title: 'الإحصائيات', desc: 'قراءتك اليومية والأسبوعية', ic: 'i-scroll' },
  { id: 'names', title: 'أسماء الله الحسنى', desc: '٩٩ اسمًا بمعانيها', ic: 'i-star' },
  { id: 'seerah', title: 'السيرة النبوية', desc: 'محطات وغزوات والكتاب كاملًا', ic: 'i-scroll' },
  { id: 'fiqh', title: 'الفقه', desc: 'الطهارة والصلاة والصيام والزكاة والحج', ic: 'i-scale' },
  { id: 'hadith', title: 'أحاديث مختارة', desc: 'الأربعون النووية بالشرح', ic: 'i-quote' },
  { id: 'munaasabat', title: 'المناسبات', desc: 'الأشهر الحرم والمناسبات الهجرية', ic: 'i-calendar' },
  { id: 'library', title: 'المكتبة', desc: 'التوبة وفضائل الأعمال وأقوال العلماء', ic: 'i-books' },
  { id: 'about', title: 'عن التطبيق', desc: 'المصادر والاعتماد', ic: 'i-info' }
];

/* ---- day keys & logs ---- */
function dayKey(d) {
  d = d || new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function getLog() { return store.get('prayerLog', {}); }
function setLog(prayer, val) {
  const l = getLog(), k = dayKey();
  l[k] = l[k] || {};
  l[k][prayer] = val;
  store.set('prayerLog', l);
}
function statsGet() { return store.get('readStats', {}); }
function addPages(n) {
  if (!n) return;
  const s = statsGet(), k = dayKey();
  s[k] = (s[k] || 0) + n;
  store.set('readStats', s);
}
function lastDuePrayer(timings) {
  const now = new Date(), cur = now.getHours() * 60 + now.getMinutes();
  let last = null;
  for (const [k, name] of PRAYER_KEYS) {
    if (k === 'Sunrise') continue;
    if (minutesOf(timings[k]) <= cur) last = { key: k, name };
  }
  return last || { key: 'Isha', name: 'العشاء' };
}
function hijriPartsNow() {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const parts = f.formatToParts(new Date());
    const g = t => (parts.find(p => p.type === t) || {}).value;
    return { d: g('day'), m: g('month'), y: g('year') };
  } catch (e) { return { d: '', m: '', y: '' }; }
}
const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const GREG_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_DAY_LETTERS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

function tilesHTML(list) {
  return `<div class="grid">${list.map(s => `
    <a class="tile" href="#/${s.id}">
      <div class="tile-ic">${icon(s.ic)}</div>
      <div class="tile-txt"><div class="tile-title">${esc(s.title)}</div><div class="tile-desc">${esc(s.desc)}</div></div>
    </a>`).join('')}</div>`;
}

function locLabel() {
  const l = locNow();
  if (l.name === 'موقعي الحالي') return l.name;
  return `${l.name}، ليبيا`;
}

async function viewHome() {
  const pos = store.get('lastPos', null) || store.get('lastRead', null);
  const now = new Date();
  const hp = hijriPartsNow();
  const page = pos && pos.page ? pos.page : 1;
  const pct = Math.max(2, Math.round(page / 604 * 100));

  app.innerHTML = `
    <div class="date-card">
      <div class="date-main"><div class="date-day" id="dayName">${esc(AR_DAYS[now.getDay()])}</div></div>
      <div class="date-side">
        <div class="date-col"><div class="m">${esc(GREG_MONTHS[now.getMonth()])}</div><div class="d">${now.getDate()}</div><div class="y">${now.getFullYear()}</div></div>
        <div class="date-col"><div class="m" id="hMonth">${hp.m ? esc(HIJRI_MONTHS[+hp.m - 1] || '') : 'هجري'}</div><div class="d" id="hDay">${esc(hp.d)}</div><div class="y" id="hYear">${esc(hp.y)}</div></div>
      </div>
    </div>

    <div class="prayed-card">
      <p class="prayed-q" id="prayedQ">هل صليت الصلاة الحالية في وقتها؟</p>
      <div class="prayed-btns">
        <button class="prayed-btn yes" id="pYes" aria-label="صليت في وقتها">${icon('i-check')}</button>
        <button class="prayed-btn no" id="pNo" aria-label="لم أصلّ في وقتها">${icon('i-close')}</button>
      </div>
    </div>

    <div class="section-label">أوقات الصلاة</div>
    <div class="prayer-cards" id="prayerCards">
      <div class="pcard"><div class="pcard-name">جارٍ التحميل…</div></div>
    </div>
    <div class="loc-line">${icon('i-pin')}<span id="locName">${esc(locLabel())}</span></div>

    <div class="section-label">متابعة القراءة</div>
    <a class="read-card" href="#/quran/${pos ? pos.n : 1}" id="readCard">
      <div class="read-thumb">${icon('i-quran')}</div>
      <div class="read-main">
        <div class="read-title">${pos ? esc(pos.name) : 'ابدأ من سورة الفاتحة'}</div>
        <div class="read-sub">${pos ? 'الصفحة ' + page : 'لم تبدأ القراءة بعد'} · ${pct}% من المصحف</div>
        <div class="progress"><i style="width:${pct}%"></i></div>
      </div>
      ${icon('i-back', 'ic chev')}
    </a>

    <div class="section-label">أقسام التطبيق</div>
    ${tilesHTML(SECTIONS)}
    <div class="orn-div"></div>
    <div class="credit">الحليم — كل ما يخص المسلم<br><b>تصميم وتطوير: هاشم أحمد عبد الحليم</b></div>`;

  let current = { key: 'Isha', name: 'العشاء' };
  let timings = null;

  const paintQuestion = () => {
    const q = $('#prayedQ');
    if (!q) return;
    q.textContent = `هل صليت ${current.name}؟ في وقتها؟`;
    const log = (getLog()[dayKey()] || {})[current.key];
    $('#pYes').classList.toggle('active', log === 'yes');
    $('#pNo').classList.toggle('active', log === 'no');
  };
  paintQuestion();
  $('#pYes').addEventListener('click', () => { setLog(current.key, 'yes'); paintQuestion(); toast('تم تسجيل الصلاة'); });
  $('#pNo').addEventListener('click', () => { setLog(current.key, 'no'); paintQuestion(); toast('تم التسجيل — وفّقك الله لما يحب'); });

  const paintTimes = () => {
    if (!timings) return;
    const np = nextPrayer(timings);
    const grid = $('#prayerCards');
    if (!grid) return;
    const icons = { Fajr: 'i-moon', Sunrise: 'i-sun', Dhuhr: 'i-sun', Asr: 'i-sun', Maghrib: 'i-moon', Isha: 'i-moon' };
    grid.innerHTML = PRAYER_KEYS.map(([k, name]) => `
      <div class="pcard ${k === np.key && !np.tomorrow ? 'next' : ''}">
        ${icon(icons[k])}
        <div class="pcard-name">${name}</div>
        <div class="pcard-time">${t12(timings[k])}</div>
      </div>`).join('') + `
      <div class="midnight-card">
        <div class="pcard-name">باقي على منتصف الليل</div>
        <div class="pcard-time" id="midnight">—</div>
      </div>`;
    const tick = () => {
      const el = $('#midnight');
      if (!el) return;
      const n = new Date();
      const left = 24 * 3600 - (n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds());
      const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60;
      el.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    tick();
    timers.push(setInterval(tick, 1000));
  };

  fetchTimings(new Date()).then(t => {
    timings = t.timings;
    current = lastDuePrayer(t.timings);
    paintQuestion();
    paintTimes();
    if (t.hijri) {
      const hm = $('#hMonth'), hd = $('#hDay'), hy = $('#hYear');
      if (hm) hm.textContent = t.hijri.month.ar;
      if (hd) hd.textContent = t.hijri.day;
      if (hy) hy.textContent = t.hijri.year;
    }
    if (t.name) { const ln = $('#locName'); if (ln) ln.textContent = t.name === 'موقعي الحالي' ? t.name : `${t.name}، ليبيا`; }
  }).catch(() => {
    const grid = $('#prayerCards');
    if (grid) grid.innerHTML = `<div class="notice" style="grid-column:1/-1">تعذّر جلب مواقيت الصلاة — تحتاج اتصالًا بالإنترنت أول مرة.</div>`;
  });
}

/* ---------------- quran ---------------- */
async function viewSurahList() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">القرآن الكريم</h1><p class="page-sub">١١٤ سورة — نص عثماني مع التفسير الميسر والترجمة</p></div>
    <div class="search">${icon('i-search')}<input id="sq" type="search" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off"></div>
    ${spinner()}`;
  const idx = await loadJSON('q-index.json');
  const listEl = document.createElement('div');
  listEl.className = 'list';
  listEl.id = 'surahList';
  app.querySelector('.loading').replaceWith(listEl);
  const draw = (q) => {
    const term = (q || '').trim();
    const rows = idx.filter(s => !term || s.name.includes(term) || String(s.n) === term || s.name.replace(/[ًٌٍَُِّْٰ]/g, '').includes(term.replace(/[ًٌٍَُِّْٰ]/g, '')) || s.en.toLowerCase().includes(term.toLowerCase()));
    listEl.innerHTML = rows.map(s => `
      <a class="row" href="#/quran/${s.n}">
        <div class="row-badge">${s.n}</div>
        <div class="row-main">
          <div class="row-title">${esc(s.name)}</div>
          <div class="row-sub">${s.count} آية · ${s.type === 'Meccan' ? 'مكية' : 'مدنية'}</div>
        </div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('') || emptyBox('لا نتائج');
  };
  draw('');
  $('#sq').addEventListener('input', e => draw(e.target.value));
}

async function viewSurah(n) {
  app.innerHTML = spinner();
  const idx = await loadJSON('q-index.json');
  const meta = idx.find(s => s.n === n);
  if (!meta) { app.innerHTML = emptyBox('السورة غير موجودة'); return; }
  const data = await loadSurah(n);
  store.set('lastRead', { n, name: meta.name });
  const showTaf = settings.tafsir, showTr = settings.trans;

  app.innerHTML = `
    <div class="surah-bar">
      <div><div class="t">${esc(meta.name)}</div><div class="s">${meta.count} آية · ${meta.type === 'Meccan' ? 'مكية' : 'مدنية'} · السورة ${n}</div></div>
      <button class="icon-btn" id="bm" title="حفظ موضع القراءة">${icon('i-bookmark')}</button>
    </div>
    <div class="tools-row">
      <button class="tool ${showTaf ? 'active' : ''}" id="tTaf">${icon('i-scroll')} التفسير</button>
      <button class="tool ${showTr ? 'active' : ''}" id="tTr">${icon('i-quote')} الترجمة</button>
      <button class="tool" id="fMinus">${icon('i-minus')} تصغير</button>
      <button class="tool" id="fPlus">${icon('i-plus')} تكبير</button>
    </div>
    ${n !== 1 && n !== 9 ? '<div class="bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>' : ''}
    <div id="ayahs">${data.ayahs.map(a => ayahHTML(a, n, showTaf, showTr)).join('')}</div>
    <div class="list" style="margin-top:16px">
      ${n > 1 ? `<a class="row" href="#/quran/${n - 1}"><div class="row-main"><div class="row-title">السورة السابقة: ${esc(idx[n - 2].name)}</div></div>${icon('i-back', 'ic chev')}</a>` : ''}
      ${n < 114 ? `<a class="row" href="#/quran/${n + 1}"><div class="row-main"><div class="row-title">السورة التالية: ${esc(idx[n].name)}</div></div>${icon('i-back', 'ic chev')}</a>` : ''}
    </div>`;
  applyQfs();
  $('#bm').addEventListener('click', () => { store.set('lastRead', { n, name: meta.name }); toast('تم حفظ موضع القراءة'); });
  $('#tTaf').addEventListener('click', e => { settings.tafsir = !settings.tafsir; store.set('tafsir', settings.tafsir); e.currentTarget.classList.toggle('active'); toggleSections(); });
  $('#tTr').addEventListener('click', e => { settings.trans = !settings.trans; store.set('trans', settings.trans); e.currentTarget.classList.toggle('active'); toggleSections(); });
  $('#fPlus').addEventListener('click', () => { settings.qfs = Math.min(40, settings.qfs + 2); store.set('qfs', settings.qfs); applyQfs(); });
  $('#fMinus').addEventListener('click', () => { settings.qfs = Math.max(18, settings.qfs - 2); store.set('qfs', settings.qfs); applyQfs(); });

  app.querySelectorAll('.ayah').forEach(card => {
    card.querySelector('[data-act=play]').addEventListener('click', () => {
      const a = +card.dataset.a;
      audio.src = `https://everyayah.com/data/Alafasy_128kbps/${pad3(n)}${pad3(a)}.mp3`;
      audio.play().catch(() => toast('تعذّر تشغيل الآية — تحقق من الاتصال'));
      toast('جارٍ تشغيل الآية ' + a);
    });
    card.querySelector('[data-act=copy]').addEventListener('click', () => {
      const a = +card.dataset.a;
      const ay = data.ayahs.find(x => x.a === a);
      copyText(`${ay.t}\n\n[${meta.name} — آية ${a}]`);
    });
    card.querySelector('[data-act=share]').addEventListener('click', () => {
      const a = +card.dataset.a;
      const ay = data.ayahs.find(x => x.a === a);
      shareText('آية من القرآن الكريم', `${ay.t}\n\n[${meta.name} — آية ${a}]`);
    });
  });
}
function toggleSections() {
  document.querySelectorAll('.ayah').forEach(c => {
    const f = c.querySelector('.tafsir'), t = c.querySelector('.trans');
    if (f) f.hidden = !settings.tafsir;
    if (t) t.hidden = !settings.trans;
  });
}
function applyQfs() { document.documentElement.style.setProperty('--qfs', settings.qfs + 'px'); }
function ayahHTML(a, surah, showTaf, showTr) {
  return `<article class="ayah" data-a="${a.a}">
    <span class="ayah-num">${a.a}</span>
    <div class="ayah-text">${esc(a.t)}</div>
    ${a.f ? `<div class="tafsir" ${showTaf ? '' : 'hidden'}><span class="tafsir-label">التفسير الميسر</span>${esc(a.f)}</div>` : ''}
    ${a.e ? `<div class="trans" ${showTr ? '' : 'hidden'}><span class="tafsir-label">English — Saheeh International</span>${esc(a.e)}</div>` : ''}
    <div class="ayah-actions">
      <button class="mini-btn" data-act="play">${icon('i-beads')} سماع</button>
      <button class="mini-btn" data-act="copy">${icon('i-copy')} نسخ</button>
      <button class="mini-btn" data-act="share">${icon('i-share')} مشاركة</button>
    </div>
  </article>`;
}

/* ---------------- adhkar ---------------- */
async function viewAdhkar() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الأذكار</h1><p class="page-sub">من كتاب «حصن المسلم» — أذكار وأدعية مأثورة</p></div>${spinner()}`;
  const d = await loadJSON('adhkar.json');
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الأذكار</h1><p class="page-sub">من كتاب «حصن المسلم» — أذكار وأدعية مأثورة</p></div>
    <div class="list">${d.groups.map(g => `
      <a class="row" href="#/adhkar/${g.id}">
        <div class="row-badge">${g.chapters.length}</div>
        <div class="row-main"><div class="row-title">${esc(g.title)}</div><div class="row-sub">${g.chapters.reduce((a, c) => a + c.items.length, 0)} ذكرًا</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>
    <div class="notice">المصدر: «حصن المسلم من أذكار الكتاب والسنة» — د. سعيد بن علي بن وهف القحطاني.</div>`;
}

async function viewAdhkarGroup(gid) {
  const d = await loadJSON('adhkar.json');
  const g = d.groups.find(x => x.id === gid);
  if (!g) { app.innerHTML = emptyBox('القسم غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(g.title)}</h1><p class="page-sub">${g.chapters.length} بابًا</p></div>
    <div class="list">${g.chapters.map(c => `
      <a class="row" href="#/adhkar/${gid}/${c.id}">
        <div class="row-main"><div class="row-title">${esc(c.title)}</div><div class="row-sub">${c.items.length} ذكر</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
}

async function viewAdhkarChapter(gid, cid) {
  const d = await loadJSON('adhkar.json');
  const g = d.groups.find(x => x.id === gid);
  const c = g && g.chapters.find(x => x.id === cid);
  if (!c) { app.innerHTML = emptyBox('الباب غير موجود'); return; }
  const key = 'cnt:' + cid;
  const saved = store.get(key, null);
  const today = new Date().toDateString();
  const counts = (saved && saved.date === today) ? saved.vals : {};
  const snd = store.get('sound', true);
  let i = 0, size = 22;

  const draw = () => {
    const it = c.items[i];
    const n = counts[i] || 0;
    const dots = Array.from({ length: Math.min(it.r, 33) }, (_, k) => `<i class="${k < Math.round(n / it.r * Math.min(it.r, 33)) ? 'on' : ''}"></i>`).join('');
    app.innerHTML = `
      <div class="adh-screen">
        <div class="adh-top">
          <div class="adh-head">
            <button class="adh-ic" id="aClose" aria-label="رجوع">${icon('i-back')}</button>
            <div class="adh-title">${esc(c.title)}</div>
            <button class="adh-ic" id="aFont" aria-label="حجم الخط">أب</button>
            <button class="adh-ic" id="aShare" aria-label="مشاركة">${icon('i-share')}</button>
            <button class="adh-ic" id="aReset" aria-label="إعادة">${icon('i-minus')}</button>
          </div>
          <div class="adh-progress"><i style="width:${Math.round((i + 1) / c.items.length * 100)}%"></i></div>
          <div class="adh-meta">
            <span>الذكر ${i + 1} من ${c.items.length}</span>
            <button id="aSkip" style="background:none;border:none;color:#f0c987;font-size:12.5px;font-family:inherit">تخطّي</button>
          </div>
        </div>
        <div class="adh-body" id="aBody">
          <div class="adh-card"><p style="font-size:${size}px">${esc(it.t)}</p></div>
        </div>
        <div class="adh-counter" id="aCounter">
          <div class="adh-num" id="aNum">${n}</div>
          <div class="adh-hint">من ${it.r} · اضغط للعدّ</div>
          <div class="adh-dots" id="aDots">${dots}</div>
        </div>
        <div class="adh-bottom">
          <button class="adh-play" id="aPlay" aria-label="استماع">${icon('i-plus')}</button>
          <span class="adh-listen">استماع</span>
          <div class="adh-nav">
            <button id="aPrev" aria-label="السابق">${icon('i-back')}</button>
            <button id="aNext" aria-label="التالي" style="transform:rotate(180deg)">${icon('i-back')}</button>
          </div>
        </div>
      </div>`;
    $('#aClose').onclick = () => { location.hash = '#/adhkar/' + gid; };
    $('#aFont').onclick = () => { size = size >= 30 ? 18 : size + 4; draw(); };
    $('#aShare').onclick = () => shareText(c.title, it.t);
    $('#aReset').onclick = () => { counts[i] = 0; store.set(key, { date: today, vals: counts }); draw(); };
    $('#aSkip').onclick = () => go(1);
    $('#aPrev').onclick = () => go(-1);
    $('#aNext').onclick = () => go(1);
    $('#aPlay').onclick = () => speak(it.t, c.title);
    $('#aCounter').onclick = tap;
    const body = $('#aBody');
    let sx = null;
    body.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    body.addEventListener('touchend', e => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1);
      sx = null;
    });
  };
  const go = (dir) => {
    const next = i + dir;
    if (next < 0) return;
    if (next >= c.items.length) { toast('تم إنهاء الباب'); return; }
    i = next; draw();
  };
  const tap = () => {
    const it = c.items[i];
    counts[i] = Math.min(it.r, (counts[i] || 0) + 1);
    store.set(key, { date: today, vals: counts });
    if (snd) beep(counts[i] >= it.r ? 760 : 520, .06);
    if (navigator.vibrate) navigator.vibrate(counts[i] >= it.r ? [30, 50, 30] : 12);
    if (counts[i] >= it.r) { toast('تم'); setTimeout(() => go(1), 450); return; }
    const num = $('#aNum'), dots = $('#aDots');
    if (num) num.textContent = counts[i];
    if (dots) {
      const total = dots.children.length;
      const on = Math.round(counts[i] / it.r * total);
      [...dots.children].forEach((el, k) => el.classList.toggle('on', k < on));
    }
  };
  draw();
}

function dhikrHTML(it, i, count) {
  const done = count >= it.r;
  return `<article class="dhikr" data-i="${i}" data-r="${it.r}">
    <div class="dhikr-text">${esc(it.t)}</div>
    <div class="dhikr-foot">
      <button class="count-btn ${done ? 'done' : ''}">${done ? icon('i-check') : icon('i-beads')} ${count}/${it.r}</button>
      <span class="dhikr-meta">${it.r > 1 ? 'يُقال ' + it.r + ' مرات' : 'مرة واحدة'}</span>
    </div>
  </article>`;
}

/* ---------------- duas ---------------- */
async function viewDuas() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الأدعية</h1><p class="page-sub">أدعية الأنبياء من القرآن، وأدعية الكرب والفرج والاستخارة من السنة</p></div>${spinner()}`;
  const d = await loadJSON('duas.json');
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الأدعية</h1><p class="page-sub">أدعية الأنبياء من القرآن، وأدعية الكرب والفرج والاستخارة من السنة</p></div>
    <div class="section-label">أدعية الأنبياء والصالحين من القرآن</div>
    <div class="list">${d.quran.map((g, i) => `
      <a class="row" href="#/duas/q/${i}">
        <div class="row-badge">${g.items.length}</div>
        <div class="row-main"><div class="row-title">${esc(g.title)}</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>
    <div class="section-label">أدعية من السنة</div>
    <div class="list">${d.hisn.map(g => `
      <a class="row" href="#/duas/h/${g.id}">
        <div class="row-badge">${g.chapters.length}</div>
        <div class="row-main"><div class="row-title">${esc(g.title)}</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
}

async function viewDuaCat(i) {
  const d = await loadJSON('duas.json');
  const g = d.quran[i];
  if (!g) { app.innerHTML = emptyBox('القسم غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(g.title)}</h1><p class="page-sub">${g.items.length} دعاء</p></div>
    ${g.items.map(it => `
      <article class="dhikr">
        <div class="row-sub" style="color:var(--gold-dim);font-weight:700">${esc(it.title)}</div>
        <div class="dhikr-text">${esc(it.text)}</div>
        <div class="dhikr-foot">
          <span class="chip">${esc(it.ref)}</span>
          <button class="mini-btn" data-copy="${esc(it.text + '\n\n[' + it.ref + ']')}">${icon('i-copy')} نسخ</button>
        </div>
      </article>`).join('')}`;
  app.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copyText(b.dataset.copy)));
}

async function viewDuaHisn(gid) {
  const d = await loadJSON('duas.json');
  const g = d.hisn.find(x => x.id === gid);
  if (!g) { app.innerHTML = emptyBox('القسم غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(g.title)}</h1><p class="page-sub">${g.chapters.length} بابًا — اضغط الباب لعرض الأدعية</p></div>
    ${g.chapters.map((c, i) => `
      <section class="card" style="margin-bottom:10px">
        <button class="row" style="width:100%;background:none;border:none;box-shadow:none;text-align:right" data-acc="${i}">
          <div class="row-main"><div class="row-title">${esc(c.title)}</div><div class="row-sub">${c.items.length} دعاء</div></div>
          ${icon('i-plus', 'ic chev')}
        </button>
        <div class="card-pad" data-body="${i}" hidden>
          ${c.items.map(it => `<div class="prose"><p class="dhikr-text">${esc(it.t)}</p>${it.r > 1 ? `<p class="dhikr-meta">يُقال ${it.r} مرات</p>` : ''}</div>`).join('')}
        </div>
      </section>`).join('')}`;
  app.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => {
    const body = app.querySelector(`[data-body="${b.dataset.acc}"]`);
    body.hidden = !body.hidden;
    b.querySelector('.chev use').setAttribute('href', body.hidden ? '#i-plus' : '#i-minus');
  }));
}

/* ---------------- prayer ---------------- */
async function viewPrayer() {
  const loc = locNow();
  const bearing = Math.round(qiblaBearing(loc.lat, loc.lon));
  app.innerHTML = `<div class="page-head"><h1 class="page-title">مواقيت الصلاة</h1><p class="page-sub">${esc(loc.name)} · ${esc(gregToday())}</p></div>
    <section class="hero">
      <div class="hero-row">
        <div><p class="hero-label">التاريخ الهجري</p><p class="hero-big" id="hijri">${esc(hijriToday())}</p><p class="hero-small" id="locLine">${esc(loc.name)}</p></div>
        <div style="text-align:left"><p class="hero-label">الصلاة القادمة</p><p class="hero-big" id="nextName">…</p><p class="hero-small" id="nextIn">جارٍ الحساب</p></div>
      </div>
    </section>
    <div class="section-label">مواقيت اليوم</div>
    <div class="pt-grid" id="ptGrid">${spinner()}</div>
    <div class="section-label">اتجاه القبلة</div>
    <div class="card card-pad">
      <div class="compass">
        <div class="compass-ring">
          <span class="compass-n">ش</span>
          <div class="compass-needle" id="needle" style="transform:rotate(${bearing}deg)"></div>
          <div class="compass-center">${bearing}°<br><span class="row-sub">من الشمال</span></div>
        </div>
        <div class="row-sub" style="text-align:center">اتجاه الكعبة المشرفة من موقعك — ${esc(loc.name)}</div>
      </div>
    </div>
    <div class="list" style="margin-top:12px">
      <a class="row" href="#/prayer/month"><div class="row-main"><div class="row-title">تقويم الشهر</div><div class="row-sub">مواقيت الشهر كاملًا بالتاريخ الهجري</div></div>${icon('i-back', 'ic chev')}</a>
      <a class="row" href="#/settings"><div class="row-main"><div class="row-title">طريقة الحساب والموقع</div><div class="row-sub">${esc((METHODS.find(m => m.id === settings.method) || METHODS[0]).name)}</div></div>${icon('i-back', 'ic chev')}</a>
    </div>
    <div class="notice">المواقيت محسوبة عبر Aladhan API حسب الإحداثيات وطريقة الحساب المختارة. تُحفظ آخر نتيجة لتعمل بدون إنترنت.</div>`;

  fetchTimings(new Date()).then(t => {
    const grid = $('#ptGrid');
    const np = nextPrayer(t.timings);
    grid.innerHTML = PRAYER_KEYS.map(([k, name]) => `
      <div class="pt ${k === np.key && !np.tomorrow ? 'next' : ''}">
        <span class="pt-name">${name}</span><span class="pt-time">${t12(t.timings[k])}</span>
      </div>`).join('');
    $('#nextName').textContent = np.name + (np.tomorrow ? ' (غدًا)' : '');
    $('#nextIn').textContent = `${t12(np.at)} · ${humanMin(np.inMin)}`;
    if (t.hijri) $('#hijri').textContent = `${t.hijri.day} ${t.hijri.month.ar} ${t.hijri.year} هـ`;
    if (t.name) $('#locLine').textContent = t.name;
  }).catch(() => {
    $('#ptGrid').innerHTML = `<div class="notice" style="grid-column:1/-1">تعذّر جلب المواقيت — تأكد من الاتصال بالإنترنت أو اضبط الموقع من الإعدادات.</div>`;
    $('#nextIn').textContent = 'غير متاح';
    $('#nextName').textContent = '—';
  });

  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    window.addEventListener('deviceorientation', onOrient, true);
  }
  function onOrient(e) {
    const needle = $('#needle');
    if (!needle || e.webkitCompassHeading == null && e.alpha == null) return;
    const heading = e.webkitCompassHeading != null ? e.webkitCompassHeading : (360 - (e.alpha || 0));
    needle.style.transform = `rotate(${(bearing - heading + 360) % 360}deg)`;
  }
}

async function viewMonth() {
  const loc = locNow();
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">تقويم الشهر</h1><p class="page-sub">${esc(loc.name)} · ${m}/${y}</p></div>${spinner()}`;
  const key = `cal:${y}-${m}:${loc.lat.toFixed(3)}:${loc.lon.toFixed(3)}:${settings.method}`;
  let data = null;
  try {
    const r = await fetch(`https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${loc.lat}&longitude=${loc.lon}&method=${settings.method}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    data = j.data;
    store.set(key, data);
  } catch (e) { data = store.get(key, null); }
  if (!data) { app.innerHTML = `<div class="page-head"><h1 class="page-title">تقويم الشهر</h1></div><div class="notice">تعذّر جلب تقويم الشهر — يحتاج اتصالًا بالإنترنت أول مرة.</div>`; return; }
  const today = now.getDate();
  app.innerHTML = `<div class="page-head"><h1 class="page-title">تقويم الشهر</h1><p class="page-sub">${esc(loc.name)} · ${m}/${y}</p></div>
    <div class="list">${data.map(d => {
      const day = +d.date.gregorian.day;
      const isToday = day === today;
      return `<div class="row" style="${isToday ? 'border-color:var(--gold)' : ''}">
        <div class="row-badge" style="${isToday ? 'background:var(--gold);color:#123' : ''}">${day}</div>
        <div class="row-main">
          <div class="row-title">${d.date.hijri.day} ${esc(d.date.hijri.month.ar)} ${d.date.hijri.year} هـ</div>
          <div class="row-sub">فجر ${t12(d.timings.Fajr)} · ظهر ${t12(d.timings.Dhuhr)} · عصر ${t12(d.timings.Asr)} · مغرب ${t12(d.timings.Maghrib)} · عشاء ${t12(d.timings.Isha)}</div>
        </div>
      </div>`;
    }).join('')}</div>`;
}

/* ---------------- names ---------------- */
let NAMES_CACHE = null;
async function viewNames() {
  app.innerHTML = spinner();
  const names = NAMES_CACHE || await loadJSON('names.json');
  NAMES_CACHE = names;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">أسماء الله الحسنى</h1><p class="page-sub">٩٩ اسمًا — اضغط على الاسم لمعناه</p></div>
    <div class="names-grid">${names.map((n, i) => `
      <button class="name-cell" data-i="${i}">
        <div class="name-ar">${esc(n.n)}</div>
        <div class="name-idx">${i + 1}</div>
      </button>`).join('')}</div>
    <div class="notice">المعاني والفضائل من بيانات أسماء الله الحسنى المعتمدة (islamic-library-data).</div>`;
  app.querySelectorAll('.name-cell').forEach(b => b.addEventListener('click', () => {
    const n = names[+b.dataset.i];
    showModal(n.n, `<p><b>المعنى:</b> ${esc(n.m)}</p>${n.v ? `<p style="margin-top:10px"><b>من فضلها:</b> ${esc(n.v)}</p>` : ''}`);
  }));
}

function showModal(title, html) {
  const prev = $('#modal');
  if (prev) prev.remove();
  const div = document.createElement('div');
  div.className = 'modal';
  div.id = 'modal';
  div.innerHTML = `<div class="modal-card"><h3 class="modal-title">${title}</h3><div class="modal-body">${html}</div><button class="modal-close" id="mClose">إغلاق</button></div>`;
  document.body.appendChild(div);
  const close = () => div.remove();
  div.addEventListener('click', e => { if (e.target === div) close(); });
  $('#mClose').addEventListener('click', close);
}

/* ---------------- seerah ---------------- */
let SEERAH = null;
async function viewSeerah() {
  app.innerHTML = spinner();
  const d = SEERAH || await loadJSON('seerah.json');
  SEERAH = d;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">السيرة النبوية</h1><p class="page-sub">محطات من حياة النبي ﷺ والغزوات وسيرة ابن هشام كاملة</p></div>
    <div class="section-label">محطات في السيرة</div>
    <div class="card card-pad"><div class="timeline">
      ${d.milestones.map(m => `<div class="tl-item"><div class="tl-year">${esc(m.y)} ${m.h ? '· ' + esc(m.h) : ''}</div><div class="tl-title">${esc(m.t)}</div></div>`).join('')}
    </div></div>
    <div class="section-label">الغزوات</div>
    <div class="list">${d.battles.map(b => `
      <a class="row" href="#/seerah/battle/${b.id}">
        <div class="row-badge">${b.year}هـ</div>
        <div class="row-main"><div class="row-title">${esc(b.name)}</div><div class="row-sub">${esc(b.result || '')} · ${b.timeline.length} محطة</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>
    <div class="section-label">الكتاب كاملًا</div>
    <div class="list">${d.book.parts.map(p => `
      <a class="row" href="#/seerah/book/${p.id}">
        <div class="row-main"><div class="row-title">${esc(p.title)}</div><div class="row-sub">${p.entries.length} فصلًا</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>
    <div class="notice">المصدر: «السيرة النبوية» لابن هشام — النص الكامل داخل التطبيق.</div>`;
}

async function viewBattle(id) {
  app.innerHTML = spinner();
  const d = SEERAH || await loadJSON('seerah.json');
  SEERAH = d;
  const b = d.battles.find(x => x.id === id);
  if (!b) { app.innerHTML = emptyBox('الغزوة غير موجودة'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(b.name)}</h1><p class="page-sub">${b.year} هـ · ${esc(b.greg || '')} · ${esc(b.result || '')}</p></div>
    <div class="stat-row">
      ${b.forces && b.forces.muslims ? `<div class="stat"><b>${b.forces.muslims}</b><span>المسلمون</span></div>` : ''}
      ${b.forces && b.forces.enemy ? `<div class="stat"><b>${b.forces.enemy}</b><span>المشركون</span></div>` : ''}
      <div class="stat"><b>${b.timeline.length}</b><span>محطات</span></div>
    </div>
    <div class="card card-pad prose"><p>${esc(b.summary)}</p></div>
    <div class="section-label">أحداث الغزوة</div>
    <div class="card card-pad"><div class="timeline">
      ${b.timeline.map(t => `<div class="tl-item"><div class="tl-title">${esc(t.title)}</div><div class="row-sub" style="margin-top:4px;line-height:1.9">${esc(t.text)}</div></div>`).join('')}
    </div></div>`;
}

async function viewSeerahBook(partId) {
  app.innerHTML = spinner();
  const d = SEERAH || await loadJSON('seerah.json');
  SEERAH = d;
  const p = d.book.parts.find(x => String(x.id) === String(partId));
  if (!p) { app.innerHTML = emptyBox('الجزء غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(d.book.title)} — ${esc(p.title)}</h1><p class="page-sub">${esc(d.book.author)} · ${p.entries.length} فصلًا</p></div>
    <div class="card card-pad prose">${p.entries.map(e => `<div class="entry">${esc(e.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>`;
}

/* ---------------- fiqh ---------------- */
let FIQH = null;
async function viewFiqh() {
  app.innerHTML = spinner();
  const d = FIQH || await loadJSON('fiqh.json');
  FIQH = d;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الفقه</h1><p class="page-sub">${esc(d.source.title)} — ${esc(d.source.author)}</p></div>
    <div class="list">${d.groups.map(g => `
      <a class="row" href="#/fiqh/${g.id}">
        <div class="row-badge">${g.chapters.length}</div>
        <div class="row-main"><div class="row-title">${esc(g.title)}</div><div class="row-sub">${g.chapters.reduce((a, c) => a + c.entries.length, 0)} مسألة</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>
    <div class="notice">النص من كتاب «عمدة الفقه» لابن قدامة المقدسي، وهو متن في الفقه على مذهب الإمام أحمد بن حنبل.</div>`;
}
async function viewFiqhGroup(gid) {
  const d = FIQH || await loadJSON('fiqh.json');
  FIQH = d;
  const g = d.groups.find(x => x.id === gid);
  if (!g) { app.innerHTML = emptyBox('القسم غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(g.title)}</h1><p class="page-sub">${g.chapters.length} كتابًا</p></div>
    <div class="list">${g.chapters.map(c => `
      <a class="row" href="#/fiqh/${gid}/${c.id}">
        <div class="row-main"><div class="row-title">${esc(c.title)}</div><div class="row-sub">${c.entries.length} مسألة</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
}
async function viewFiqhChapter(gid, cid) {
  const d = FIQH || await loadJSON('fiqh.json');
  FIQH = d;
  const g = d.groups.find(x => x.id === gid);
  const c = g && g.chapters.find(x => x.id === cid);
  if (!c) { app.innerHTML = emptyBox('الكتاب غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(c.title)}</h1><p class="page-sub">${esc(g.title)}</p></div>
    <div class="card card-pad prose">${c.entries.map(e => `<div class="entry">${esc(e.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>`;
}

/* ---------------- hadith ---------------- */
let HADITH = null;
async function viewHadith() {
  app.innerHTML = spinner();
  const d = HADITH || await loadJSON('hadith.json');
  HADITH = d;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">أحاديث مختارة</h1><p class="page-sub">${esc(d.source.title)} — ${esc(d.source.author)} · ${d.items.length} حديثًا بالشرح</p></div>
    <div class="list">${d.items.map(h => {
      const first = h.t.split('\n').filter(Boolean).slice(-1)[0] || '';
      return `<a class="row" href="#/hadith/${h.n}">
        <div class="row-badge">${h.n}</div>
        <div class="row-main"><div class="row-title" style="font-size:14px;line-height:1.7">${esc(first.slice(0, 90))}${first.length > 90 ? '…' : ''}</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`;
    }).join('')}</div>`;
}
async function viewHadithItem(n) {
  const d = HADITH || await loadJSON('hadith.json');
  HADITH = d;
  const h = d.items.find(x => x.n === n);
  if (!h) { app.innerHTML = emptyBox('الحديث غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الحديث ${h.n}</h1><p class="page-sub">${esc(d.source.title)}</p></div>
    <div class="card card-pad"><div class="prose" style="font-size:17px;line-height:2.05">${esc(h.t).replace(/\n/g, '<br>')}</div></div>
    <div class="section-label">${esc(d.source.sharh)}</div>
    <div class="card card-pad prose">${esc(h.s).replace(/\n/g, '<br>')}</div>
    <div class="list" style="margin-top:12px">
      <button class="row" id="copyH" style="width:100%;text-align:right">${icon('i-copy')}<div class="row-main"><div class="row-title">نسخ الحديث</div></div></button>
    </div>`;
  $('#copyH').addEventListener('click', () => copyText(`${h.t}\n\n${h.s}\n\n[${d.source.title}]`));
}

/* ---------------- munaasabat ---------------- */
function hijriParts() {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const parts = f.formatToParts(new Date());
    const get = t => +(parts.find(p => p.type === t) || {}).value;
    return { d: get('day'), m: get('month'), y: get('year') };
  } catch (e) { return { d: 1, m: 1, y: 1448 }; }
}
async function viewMunaasabat() {
  app.innerHTML = spinner();
  const d = await loadJSON('munaasabat.json');
  const hp = hijriParts();
  const next = d.events
    .map(e => ({ ...e, diff: (e.m - hp.m) * 30 + (e.d - hp.d) }))
    .filter(e => e.diff >= 0)
    .sort((a, b) => a.diff - b.diff)[0] || d.events[0];
  app.innerHTML = `<div class="page-head"><h1 class="page-title">المناسبات والأشهر</h1><p class="page-sub">اليوم: ${hp.d} ${esc(d.months[hp.m - 1][0])} ${hp.y} هـ</p></div>
    <div class="hero">
      <div class="hero-row">
        <div><p class="hero-label">المناسبة القادمة</p><p class="hero-big">${esc(next.t)}</p>
        <p class="hero-small">${next.d} ${esc(d.months[next.m - 1][0])}</p></div>
      </div>
    </div>
    <div class="section-label">الأشهر الحرم</div>
    <div class="pill-row">${d.hurum.map(h => `<span class="pill active">${esc(h)}</span>`).join('')}</div>
    <div class="section-label">مناسبات هجرية</div>
    <div class="list">${d.events.map(e => `
      <div class="row">
        <div class="row-badge">${e.d}</div>
        <div class="row-main"><div class="row-title">${esc(e.t)}</div><div class="row-sub">${e.d} ${esc(d.months[e.m - 1][0])}</div></div>
      </div>`).join('')}</div>
    <div class="section-label">أشهر السنة الهجرية</div>
    <div class="list">${d.months.map((m, i) => `
      <div class="row" style="${i + 1 === hp.m ? 'border-color:var(--gold)' : ''}">
        <div class="row-badge">${i + 1}</div>
        <div class="row-main"><div class="row-title">${esc(m[0])}</div>${m[1] ? `<div class="row-sub">${esc(m[1])}</div>` : ''}</div>
      </div>`).join('')}</div>`;
}

/* ---------------- library ---------------- */
let LIB = null;
async function viewLibrary() {
  app.innerHTML = spinner();
  const d = LIB || await loadJSON('library.json');
  LIB = d;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">المكتبة</h1><p class="page-sub">التوبة وفضائل الأعمال وأقوال العلماء</p></div>
    <div class="list">${d.books.map(b => `
      <a class="row" href="#/library/${b.id}">
        <div class="row-ic tile-ic">${icon('i-books')}</div>
        <div class="row-main"><div class="row-title">${esc(b.title)}</div><div class="row-sub">${esc(b.author)} · ${b.chapters.length} بابًا</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
}
async function viewLibBook(bid) {
  const d = LIB || await loadJSON('library.json');
  LIB = d;
  const b = d.books.find(x => x.id === bid);
  if (!b) { app.innerHTML = emptyBox('الكتاب غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(b.title)}</h1><p class="page-sub">${esc(b.author)} · ${esc(b.desc)}</p></div>
    <div class="list">${b.chapters.map(c => `
      <a class="row" href="#/library/${bid}/${c.id}">
        <div class="row-main"><div class="row-title">${esc(c.title)}</div><div class="row-sub">${c.entries.length} نصًا</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
}
async function viewLibChapter(bid, cid) {
  const d = LIB || await loadJSON('library.json');
  LIB = d;
  const b = d.books.find(x => x.id === bid);
  const c = b && b.chapters.find(x => x.id === cid);
  if (!c) { app.innerHTML = emptyBox('الباب غير موجود'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(c.title)}</h1><p class="page-sub">${esc(b.title)} — ${esc(b.author)}</p></div>
    <div class="card card-pad prose">${c.entries.map(e => `<div class="entry">${esc(e.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>`;
}

/* ---------------- more / about / settings ---------------- */
async function viewMore() {
  const more = SECTIONS.filter(s => ['names', 'seerah', 'fiqh', 'hadith', 'munaasabat', 'library', 'about'].includes(s.id));
  app.innerHTML = `<div class="page-head"><h1 class="page-title">المزيد</h1><p class="page-sub">باقي أقسام التطبيق</p></div>
    ${tilesHTML(more)}
    <div class="section-label">إعدادات</div>
    <div class="list">
      <a class="row" href="#/settings"><div class="row-ic tile-ic">${icon('i-gear')}</div><div class="row-main"><div class="row-title">الإعدادات</div><div class="row-sub">الوضع الليلي، حجم الخط، طريقة الحساب، الموقع</div></div>${icon('i-back', 'ic chev')}</a>
    </div>`;
}

async function viewAbout() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">عن التطبيق</h1></div>
    <div class="hero" style="text-align:center">
      <div style="position:relative">
        <div style="font-size:26px;font-weight:700;color:var(--gold-soft)">الحليم</div>
        <div style="font-size:14px;opacity:.85;margin-top:4px">كل ما يخص المسلم</div>
        <div style="margin-top:12px;font-size:13px;opacity:.9">تصميم وتطوير<br><b style="font-size:16px;color:var(--gold-soft)">هاشم أحمد عبد الحليم</b></div>
      </div>
    </div>
    <div class="section-label">المحتوى والمصادر</div>
    <div class="card card-pad prose">
      <p><b>القرآن الكريم:</b> النص العثماني، مع «التفسير الميسر» الصادر عن مجمع الملك فهد لطباعة المصحف الشريف، وترجمة «صحيح إنترناشونال» إلى الإنجليزية.</p>
      <p><b>الأذكار والأدعية:</b> من كتاب «حصن المسلم من أذكار الكتاب والسنة» للدكتور سعيد بن علي بن وهف القحطاني.</p>
      <p><b>أسماء الله الحسنى:</b> ٩٩ اسمًا بمعانيها وفضائلها.</p>
      <p><b>السيرة النبوية:</b> «السيرة النبوية» لابن هشام، ومحطات وغزوات موثقة.</p>
      <p><b>الفقه:</b> «عمدة الفقه» لابن قدامة المقدسي.</p>
      <p><b>الأحاديث:</b> «الأربعون النووية» للإمام النووي بشرحها.</p>
      <p><b>المكتبة:</b> «كتاب التوابين» لابن قدامة، «الوابل الصيب» لابن القيم، «بستان العارفين» للنووي.</p>
      <p><b>مواقيت الصلاة والقبلة والتقويم الهجري:</b> حسابات فلكية محلية وخدمة Aladhan.</p>
      <p>لا يوجد في التطبيق أي نص مؤلَّف أو منسوب لغير مصدره، وكل نص ديني مأخوذ من مصدر مطبوع معروف.</p>
    </div>
    <div class="section-label">عن التطبيق</div>
    <div class="card card-pad prose">
      <p>يعمل التطبيق في المتصفح على أي هاتف، ويمكن إضافته إلى الشاشة الرئيسية ليعمل كتطبيق مستقل.</p>
      <p>بعض المحتوى يعمل بدون إنترنت بعد أول فتح (القرآن، الأذكار، الأدعية، السيرة، الفقه، الأحاديث، المكتبة)، ومواقيت الصلاة تحتاج الإنترنت أول مرة ثم تُحفظ آخر نتيجة.</p>
      <p style="text-align:center;color:var(--ink-soft);font-size:13px">الإصدار 1.0.0</p>
    </div>`;
}

async function viewSettings() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الإعدادات</h1></div>
    <div class="section-label">المظهر</div>
    <div class="card card-pad">
      <div class="row" style="box-shadow:none;border:none;padding:0 0 10px">
        <div class="row-main"><div class="row-title">الوضع الليلي</div><div class="row-sub">مريح للعين في الإضاءة المنخفضة</div></div>
        <button class="count-btn" id="themeToggle">${settings.theme === 'dark' ? 'مفعّل' : 'مغلق'}</button>
      </div>
      <div class="row" style="box-shadow:none;border:none;padding:10px 0 0;border-top:1px solid var(--line)">
        <div class="row-main"><div class="row-title">حجم خط القرآن</div><div class="row-sub">${settings.qfs}px</div></div>
        <div style="display:flex;gap:6px"><button class="count-btn" id="fsMinus">−</button><button class="count-btn" id="fsPlus">+</button></div>
      </div>
    </div>
    <div class="section-label">مواقيت الصلاة</div>
    <div class="card card-pad">
      <label class="row-sub" style="display:block;margin-bottom:6px">طريقة الحساب</label>
      <select id="methodSel" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-family:inherit;font-size:14px">
        ${METHODS.map(m => `<option value="${m.id}" ${m.id === settings.method ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
      </select>
      <div class="row" style="box-shadow:none;border:none;padding:12px 0 0">
        <div class="row-main"><div class="row-title">الموقع الحالي</div><div class="row-sub">${esc(locNow().name)} (${locNow().lat.toFixed(3)}, ${locNow().lon.toFixed(3)})</div></div>
        <button class="count-btn" id="locBtn">${icon('i-pin')} تحديد</button>
      </div>
    </div>
    <div class="section-label">البيانات</div>
    <div class="list">
      <button class="row" id="clearBtn" style="width:100%;text-align:right"><div class="row-main"><div class="row-title">مسح البيانات المحفوظة</div><div class="row-sub">الموضع المحفوظ، العدادات، والمواقيت المخزنة</div></div></button>
    </div>`;

  $('#themeToggle').addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    store.set('theme', settings.theme);
    applyTheme();
    viewSettings();
  });
  $('#fsPlus').addEventListener('click', () => { settings.qfs = Math.min(40, settings.qfs + 2); store.set('qfs', settings.qfs); applyQfs(); viewSettings(); });
  $('#fsMinus').addEventListener('click', () => { settings.qfs = Math.max(18, settings.qfs - 2); store.set('qfs', settings.qfs); applyQfs(); viewSettings(); });
  $('#methodSel').addEventListener('change', e => { settings.method = +e.target.value; store.set('method', settings.method); toast('تم تحديث طريقة الحساب'); });
  $('#locBtn').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('الجهاز لا يدعم تحديد الموقع'); return; }
    toast('جارٍ تحديد الموقع…');
    navigator.geolocation.getCurrentPosition(
      pos => {
        settings.loc = { lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'موقعي الحالي' };
        store.set('loc', settings.loc);
        toast('تم تحديد الموقع');
        viewSettings();
      },
      () => toast('تعذّر تحديد الموقع — يمكنك البقاء على المدينة الافتراضية'),
      { timeout: 10000, maximumAge: 600000 }
    );
  });
  $('#clearBtn').addEventListener('click', () => {
    Object.keys(localStorage).filter(k => k.startsWith('alhalim:') && !['alhalim:theme', 'alhalim:qfs', 'alhalim:method', 'alhalim:loc'].includes(k)).forEach(k => localStorage.removeItem(k));
    toast('تم مسح البيانات المحفوظة');
  });
}

/* ---------------- boot ---------------- */
applyTheme();
applyBg();
$('#themeBtn').addEventListener('click', () => {
  settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
  store.set('theme', settings.theme);
  applyTheme();
});
$('#backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/'; });

setTimeout(playerBar, 300);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
/* ---------------- tasbih ---------------- */
const TASBIH_DHIKR = [
  { t: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', sub: 'سبحان الله العظيم', target: 33 },
  { t: 'الْحَمْدُ لِلَّهِ', sub: 'الحمد لله رب العالمين', target: 33 },
  { t: 'اللَّهُ أَكْبَرُ', sub: 'الله أكبر كبيرًا', target: 33 },
  { t: 'لَا إِلَهَ إِلَّا اللَّهُ', sub: 'لا إله إلا الله وحده لا شريك له', target: 100 },
  { t: 'أَسْتَغْفِرُ اللَّهَ', sub: 'أستغفر الله العظيم وأتوب إليه', target: 100 }
];

function tasbihState() {
  const s = store.get('tasbih', null) || { total: 0, cycles: 0, count: 0, idx: 0, sound: false, vibrate: true, streak: 0, last: '' };
  return s;
}
function tasbihSave(s) { store.set('tasbih', s); }

let audioCtx = null;
function beep(freq, dur) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = freq || 880;
    g.gain.value = 0.08;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); g.stop(audioCtx.currentTime + (dur || 0.08));
  } catch (e) {}
}

function viewTasbih() {
  const s = tasbihState();
  if (s.last !== dayKey()) {
    if (s.last) {
      const prev = new Date(s.last + 'T00:00:00');
      const diff = Math.round((new Date(dayKey() + 'T00:00:00') - prev) / 86400000);
      s.streak = diff === 1 ? (s.streak || 0) + 1 : 1;
    } else s.streak = 1;
    s.last = dayKey();
    tasbihSave(s);
  }
  const d = TASBIH_DHIKR[s.idx] || TASBIH_DHIKR[0];

  app.innerHTML = `
    <div class="tasbih-head">
      <a class="icon-btn" href="#/settings" aria-label="إعدادات">${icon('i-gear')}</a>
      <div class="brand-title" style="color:var(--green-700);font-size:18px">المسبحة</div>
      <a class="icon-btn" href="#/" aria-label="الرئيسية">${icon('i-back')}</a>
    </div>
    <div class="tasbih-dhikr"><b id="tDhikr">${esc(d.t)}</b><span id="tSub">${esc(d.sub)}</span></div>
    <div class="tasbih-stats">
      <div class="tasbih-stat"><b id="tTotal">${s.total}</b><span>العدد الكلي</span></div>
      <div class="tasbih-stat"><b id="tCycles">${s.cycles}</b><span>عدد الدورات</span></div>
    </div>
    <div class="tasbih-chips">
      <span class="chip-pill">${icon('i-star')} <b id="tProg">${s.count} / ${d.target}</b></span>
      <span class="chip-pill">${icon('i-check')} <b id="tStreak">${s.streak || 1}</b> يوم</span>
    </div>
    <div class="tasbih-actions">
      <button class="ta-btn" id="tAuto"><span class="ta-ic">${icon('i-plus')}</span>تلقائي</button>
      <button class="ta-btn ${s.sound ? 'on' : ''}" id="tSound"><span class="ta-ic">${icon('i-beads')}</span>صوت</button>
      <button class="ta-btn ${s.vibrate ? 'on' : ''}" id="tVib"><span class="ta-ic">${icon('i-share')}</span>اهتزاز</button>
      <button class="ta-btn" id="tReset"><span class="ta-ic">${icon('i-minus')}</span>إعادة</button>
    </div>
    <div class="dhikr-tabs tasbih-tabs" id="tTabs">${TASBIH_DHIKR.map((x, i) => `<button class="dhikr-tab ${i === s.idx ? 'active' : ''}" data-i="${i}">${esc(x.t.replace(/[\u064B-\u0652]/g, ''))}</button>`).join('')}</div>
    <div class="ring-wrap">
      <button class="ring" id="ring" aria-label="اضغط للتسبيح">
        <svg viewBox="0 0 200 200"><g id="dots"></g></svg>
        <div class="ring-center"><div class="ring-num" id="ringNum">${s.count}</div><div class="ring-of">من <span id="ringTarget">${d.target}</span></div></div>
      </button>
    </div>
    <div class="ring-hint">اضغط على الدائرة للتسبيح</div>`;

  const N = 33;
  const dots = $('#dots');
  dots.innerHTML = Array.from({ length: N }, (_, i) => {
    const ang = (i / N) * 2 * Math.PI - Math.PI / 2;
    const cx = 100 + 86 * Math.cos(ang), cy = 100 + 86 * Math.sin(ang);
    return `<circle class="ring-dot" data-d="${i}" cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="5.5"/>`;
  }).join('');

  const paint = () => {
    const d2 = TASBIH_DHIKR[s.idx];
    const filled = Math.round((s.count / d2.target) * N);
    dots.querySelectorAll('.ring-dot').forEach((c, i) => c.classList.toggle('on', i < filled));
    $('#ringNum').textContent = s.count;
    $('#ringTarget').textContent = d2.target;
    $('#tTotal').textContent = s.total;
    $('#tCycles').textContent = s.cycles;
    $('#tProg').textContent = `${s.count} / ${d2.target}`;
    $('#tStreak').textContent = s.streak || 1;
  };
  paint();

  let autoTimer = null;
  const tap = () => {
    const d2 = TASBIH_DHIKR[s.idx];
    s.count++; s.total++;
    if (s.count >= d2.target) {
      s.cycles++; s.count = 0;
      if (s.vibrate && navigator.vibrate) navigator.vibrate([40, 60, 40]);
      if (s.sound) { beep(660, 0.12); setTimeout(() => beep(990, 0.16), 130); }
      toast('تمت دورة كاملة');
    } else {
      if (s.vibrate && navigator.vibrate) navigator.vibrate(18);
      if (s.sound) beep(880, 0.05);
    }
    tasbihSave(s); paint();
  };
  $('#ring').addEventListener('click', tap);
  $('#tReset').addEventListener('click', () => { s.count = 0; tasbihSave(s); paint(); toast('تمت إعادة العدّ'); });
  $('#tSound').addEventListener('click', e => { s.sound = !s.sound; tasbihSave(s); e.currentTarget.classList.toggle('on', s.sound); if (s.sound) beep(880, 0.06); });
  $('#tVib').addEventListener('click', e => { s.vibrate = !s.vibrate; tasbihSave(s); e.currentTarget.classList.toggle('on', s.vibrate); if (s.vibrate && navigator.vibrate) navigator.vibrate(30); });
  $('#tAuto').addEventListener('click', e => {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; timers = timers.filter(t => t !== autoTimer); e.currentTarget.classList.remove('on'); toast('تم إيقاف العدّ التلقائي'); return; }
    e.currentTarget.classList.add('on');
    toast('عدّ تلقائي كل ثانية');
    autoTimer = setInterval(tap, 1100);
    timers.push(autoTimer);
  });
  $('#tTabs').addEventListener('click', ev => {
    const b = ev.target.closest('.dhikr-tab');
    if (!b) return;
    s.idx = +b.dataset.i; s.count = 0; tasbihSave(s);
    app.querySelectorAll('.dhikr-tab').forEach(x => x.classList.toggle('active', x === b));
    const d3 = TASBIH_DHIKR[s.idx];
    $('#tDhikr').textContent = d3.t; $('#tSub').textContent = d3.sub;
    paint();
  });
}
/* ---------------- player ---------------- */
const RECITERS_URL = 'reciters.json', RADIOS_URL = 'radios.json', ADHAN_URL = 'adhan.json';
let REC = null, RADS = null, ADH = null, RIMGS = {};
const audio = new Audio();
audio.preload = 'none';
const player = {
  get() { return store.get('player', { reciterId: null, moshafId: null, surah: null, name: '', server: '' }); },
  set(v) { store.set('player', v); }
};
function pad3(n) { return String(n).padStart(3, '0'); }

function playerBar() {
  let bar = $('#playerBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'playerBar';
    bar.className = 'player-bar';
    document.body.appendChild(bar);
  }
  const p = player.get();
  if (!p.name || !p.server) { bar.style.display = 'none'; return; }
  bar.style.display = 'flex';
  bar.innerHTML = `
    <div class="pb-main"><div class="pb-title">${esc(p.name)}</div><div class="pb-sub">${esc(p.surahName || '')}</div></div>
    <button class="icon-btn" id="pbPlay" aria-label="تشغيل">${icon(audio.paused ? 'i-plus' : 'i-minus')}</button>
    <button class="icon-btn" id="pbStop" aria-label="إيقاف">${icon('i-back')}</button>`;
  $('#pbPlay').onclick = () => { if (audio.paused) { audio.play().catch(() => toast('تعذّر التشغيل')); } else audio.pause(); setTimeout(playerBar, 150); };
  $('#pbStop').onclick = () => { audio.pause(); audio.src = ''; player.set({ reciterId: null, moshafId: null, surah: null, name: '', server: '' }); playerBar(); };
}
function playSurah(server, surah, reciterName) {
  const idx = REC_SURAH_NAMES[surah - 1] || '';
  const url = server + pad3(surah) + '.mp3';
  audio.src = url;
  audio.play().catch(() => toast('تعذّر تشغيل التلاوة — تحقق من الاتصال'));
  player.set({ reciterId: player.get().reciterId, moshafId: player.get().moshafId, surah, name: reciterName, surahName: `سورة ${idx}`, server });
  playerBar();
}
function playStream(url, title) {
  audio.src = url;
  audio.play().catch(() => toast('تعذّر تشغيل البث — تحقق من الاتصال'));
  player.set({ reciterId: null, moshafId: null, surah: null, name: title, surahName: 'بث مباشر', server: '' });
  const bar = $('#playerBar');
  if (bar) { bar.style.display = 'flex'; bar.innerHTML = `<div class="pb-main"><div class="pb-title">${esc(title)}</div><div class="pb-sub">بث مباشر</div></div><button class="icon-btn" id="pbStop">${icon('i-back')}</button>`; $('#pbStop').onclick = () => { audio.pause(); audio.src = ''; player.set({}); playerBar(); }; }
}
let REC_SURAH_NAMES = [];
async function ensureReciters() {
  if (!REC) REC = await loadJSON(RECITERS_URL);
  if (!Object.keys(RIMGS).length) { try { RIMGS = await loadJSON('reciter-imgs.json'); } catch (e) { RIMGS = {}; } }
  if (!REC_SURAH_NAMES.length) { const idx = await loadJSON('q-index.json'); REC_SURAH_NAMES = idx.map(s => s.name.replace('سُورَةُ ', '')); }
  if (!REC._photosFirst) { REC = REC.slice().sort((a, b) => (RIMGS[String(b.id)] ? 1 : 0) - (RIMGS[String(a.id)] ? 1 : 0)); REC._photosFirst = true; }
  return REC;
}
function reciterAvatar(r, cls) {
  const uri = RIMGS[String(r.id)];
  if (uri) return `<img class="avatar ${cls === 'avatar' ? '' : (cls || '').replace('avatar','').trim()}" src="${uri}" alt="${esc(r.name)}" loading="lazy">`;
  return avatar(r.name, cls);
}
function avatar(name, cls) {
  const ch = (name || '؟').replace(/^(الشيخ|القارئ|الدكتور)\s+/, '').trim().charAt(0) || '؟';
  const hue = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return `<div class="${cls || 'avatar'}" style="background:linear-gradient(145deg,hsl(${hue},32%,32%),hsl(${hue},38%,18%))">${esc(ch)}</div>`;
}

async function viewPlayer() {
  app.innerHTML = spinner();
  const [recs, rads] = await Promise.all([ensureReciters(), loadJSON(RADIOS_URL)]);
  RADS = rads;
  const featured = [
    { id: 'mujawwad', title: 'مجودة', ic: 'i-beads', filter: 'مجود' },
    { id: 'murattal', title: 'مرتلة', ic: 'i-quote', filter: 'مرتل' },
    { id: 'muathira', title: 'مؤثرة', ic: 'i-hands', filter: 'خاشع' },
    { id: 'khashi', title: 'خاشعة', ic: 'i-moon', filter: 'حدر' }
  ];
  app.innerHTML = `
    <div class="page-head" style="display:flex;justify-content:space-between;align-items:center">
      <div><h1 class="page-title">المشغل</h1><p class="page-sub">تلاوات وقرّاء وبث مباشر وإذاعات</p></div>
      <a class="icon-btn" href="#/adhan" aria-label="الأذان">${icon('i-beads')}</a>
    </div>
    <div class="section-label">قرّاء <a href="#/reciters" style="font-size:12px;color:var(--gold-dim)">عرض الكل (${recs.length})</a></div>
    <div class="hscroll">${recs.slice(0, 12).map(r => `
      <a class="rcard" href="#/player/r/${r.id}">
        ${reciterAvatar(r, 'avatar')}
        <span>${esc(r.name)}</span>
      </a>`).join('')}</div>
    <div class="section-label">مقاطع مميزة</div>
    <div class="grid4">${featured.map(f => `
      <a class="fcard" href="#/reciters?f=${encodeURIComponent(f.filter)}">
        <span class="f-ic">${icon(f.ic)}</span><span>${f.title}</span>
      </a>`).join('')}</div>
    <div class="section-label">البث المباشر</div>
    <div class="grid2">
      <button class="live-card" data-stream="https://stream.radiojar.com/8s5u5tpdtwzuv" data-title="إذاعة القرآن الكريم — بث مباشر">
        <span class="live-badge">مباشر</span><span class="live-t">بث القرآن الكريم مباشر</span>
      </button>
      <button class="live-card" data-stream="https://backup.qurango.net/radio/ahmad_alajmy" data-title="إذاعة تلاوات — بث مباشر">
        <span class="live-badge">مباشر</span><span class="live-t">إذاعة تلاوات مباشرة</span>
      </button>
    </div>
    <div class="section-label">البث الصوتي</div>
    <div class="search">${icon('i-search')}<input id="radq" type="search" placeholder="ابحث في الإذاعات" autocomplete="off"></div>
    <div class="list" id="radList"></div>
    <div class="section-label">الأذان والمؤذنون</div>
    <a class="row" href="#/adhan"><div class="row-main"><div class="row-title">أصوات المؤذنين</div><div class="row-sub">اختر صوت الأذان واسمعه قبل الحفظ</div></div>${icon('i-back','ic chev')}</a>`;

  const drawRadios = (q) => {
    const t = (q || '').trim();
    const list = RADS.filter(r => !t || r.name.includes(t)).slice(0, 40);
    $('#radList').innerHTML = list.map(r => `
      <button class="row" data-stream="${esc(r.url)}" data-title="${esc(r.name)}" style="width:100%;text-align:right">
        <div class="row-badge">${icon('i-beads')}</div>
        <div class="row-main"><div class="row-title">${esc(r.name)}</div><div class="row-sub">إذاعة صوتية</div></div>
        <span class="chip">تشغيل</span>
      </button>`).join('') || emptyBox('لا نتائج');
  };
  drawRadios('');
  $('#radq').addEventListener('input', e => drawRadios(e.target.value));
  app.querySelectorAll('[data-stream]').forEach(b => b.addEventListener('click', () => playStream(b.dataset.stream, b.dataset.title)));
}

async function viewReciters() {
  app.innerHTML = spinner();
  const recs = await ensureReciters();
  const params = new URLSearchParams((location.hash.split('?')[1]) || '');
  const filter = params.get('f') || '';
  app.innerHTML = `<div class="page-head"><h1 class="page-title">القرّاء</h1><p class="page-sub">${recs.length} قارئًا — تلاوات كاملة</p></div>
    <div class="search">${icon('i-search')}<input id="rq" type="search" placeholder="ابحث باسم القارئ" autocomplete="off"></div>
    <div class="pill-row" id="rfilters">${['', 'مرتل', 'مجود', 'خاشع'].map(f => `<button class="pill ${f === filter ? 'active' : ''}" data-f="${f}">${f || 'الكل'}</button>`).join('')}</div>
    <div class="list" id="rlist"></div>`;
  let curF = filter;
  const draw = () => {
    const q = ($('#rq').value || '').trim();
    const list = recs.filter(r => (!q || r.name.includes(q)) && (!curF || r.moshaf.some(m => (m.name || '').includes(curF)))).slice(0, 120);
    $('#rlist').innerHTML = list.map(r => `
      <a class="row" href="#/player/r/${r.id}">
        ${reciterAvatar(r, 'avatar sm')}
        <div class="row-main"><div class="row-title">${esc(r.name)}</div><div class="row-sub">${r.moshaf.length} مصحف · ${r.moshaf[0].total} سورة</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('') || emptyBox('لا نتائج');
  };
  draw();
  $('#rq').addEventListener('input', draw);
  $('#rfilters').addEventListener('click', e => {
    const b = e.target.closest('.pill'); if (!b) return;
    curF = b.dataset.f;
    app.querySelectorAll('#rfilters .pill').forEach(x => x.classList.toggle('active', x === b));
    draw();
  });
}

async function viewReciter(id) {
  app.innerHTML = spinner();
  const recs = await ensureReciters();
  const idx = await loadJSON('q-index.json');
  const r = recs.find(x => String(x.id) === String(id));
  if (!r) { app.innerHTML = emptyBox('القارئ غير موجود'); return; }
  const p = player.get();
  let m = r.moshaf.find(x => x.id === p.moshafId && p.reciterId === r.id) || r.moshaf[0];
  const draw = () => {
    const list = (m.list || '').split(',').filter(Boolean).map(Number);
    app.innerHTML = `<div class="page-head" style="display:flex;gap:12px;align-items:center">
      ${reciterAvatar(r, 'avatar lg')}
      <div><h1 class="page-title">${esc(r.name)}</h1><p class="page-sub">${esc(m.name)} · ${list.length} سورة</p></div>
    </div>
    ${r.moshaf.length > 1 ? `<div class="pill-row" id="moshafs">${r.moshaf.map((x, i) => `<button class="pill ${x.id === m.id ? 'active' : ''}" data-i="${i}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <div class="list">${list.map(n => {
      const s = idx[n - 1]; if (!s) return '';
      return `<button class="row" data-n="${n}" style="width:100%;text-align:right">
        <div class="row-badge">${n}</div>
        <div class="row-main"><div class="row-title">${esc(s.name)}</div><div class="row-sub">${s.count} آية</div></div>
        <span class="chip">تشغيل</span>
      </button>`;
    }).join('')}</div>`;
    app.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => {
      player.set({ reciterId: r.id, moshafId: m.id, surah: +b.dataset.n, name: r.name, server: m.server });
      playSurah(m.server, +b.dataset.n, r.name);
      toast('جارٍ تشغيل التلاوة');
    }));
    const ms = $('#moshafs');
    if (ms) ms.addEventListener('click', e => { const b = e.target.closest('.pill'); if (!b) return; m = r.moshaf[+b.dataset.i]; draw(); });
  };
  draw();
}

async function viewAdhan() {
  app.innerHTML = spinner();
  const list = ADH || await loadJSON(ADHAN_URL);
  ADH = list;
  const sel = store.get('adhanVoice', list[0] && list[0].id);
  const cfg = store.get('adhanCfg', { on: true, vibrate: true, notify: false });
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الأذان والمؤذنون</h1><p class="page-sub">${list.length} صوتًا — اسمع ثم اختر</p></div>
    <div class="card card-pad" style="margin-bottom:12px">
      <div class="row" style="box-shadow:none;border:none;padding:0 0 10px">
        <div class="row-main"><div class="row-title">تشغيل الأذان في وقته</div><div class="row-sub">يرنّ التطبيق عند دخول وقت الصلاة وهو مفتوح</div></div>
        <button class="count-btn ${cfg.on ? 'done' : ''}" id="aOn">${cfg.on ? 'مفعّل' : 'مغلق'}</button>
      </div>
      <div class="row" style="box-shadow:none;border:none;padding:8px 0;border-top:1px solid var(--line)">
        <div class="row-main"><div class="row-title">اهتزاز</div></div>
        <button class="count-btn ${cfg.vibrate ? 'done' : ''}" id="aVib">${cfg.vibrate ? 'مفعّل' : 'مغلق'}</button>
      </div>
      <div class="row" style="box-shadow:none;border:none;padding:8px 0;border-top:1px solid var(--line)">
        <div class="row-main"><div class="row-title">إشعار</div><div class="row-sub">${typeof Notification !== 'undefined' ? 'يتطلب إذن الإشعارات' : 'غير مدعوم في هذا المتصفح'}</div></div>
        <button class="count-btn ${cfg.notify ? 'done' : ''}" id="aNot">${cfg.notify ? 'مفعّل' : 'مغلق'}</button>
      </div>
    </div>
    <div class="list">${list.map(v => `
      <div class="row">
        ${v.img ? `<img class="avatar sm" src="${v.img}" alt="${esc(v.name)}" loading="lazy">` : avatar(v.name, 'avatar sm')}
        <div class="row-main"><div class="row-title">${esc(v.name)}</div><div class="row-sub">${Math.round(v.seconds / 60)} دقيقة</div></div>
        <button class="mini-btn" data-play="${esc(v.url)}">${icon('i-plus')} سماع</button>
        <button class="mini-btn ${v.id === sel ? 'active' : ''}" data-sel="${esc(v.id)}">${v.id === sel ? 'مختار' : 'اختيار'}</button>
      </div>`).join('')}</div>
    <div class="notice">يُشغَّل الأذان تلقائيًا عند دخول وقت الصلاة إذا كان التطبيق مفتوحًا (المتصفحات لا تسمح بالصوت في الخلفية عند إغلاق التطبيق).</div>`;
  app.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => { audio.src = b.dataset.play; audio.play().catch(() => toast('تعذّر التشغيل')); }));
  app.querySelectorAll('[data-sel]').forEach(b => b.addEventListener('click', () => { store.set('adhanVoice', b.dataset.sel); toast('تم اختيار صوت الأذان'); viewAdhan(); }));
  $('#aOn').onclick = () => { cfg.on = !cfg.on; store.set('adhanCfg', cfg); viewAdhan(); };
  $('#aVib').onclick = () => { cfg.vibrate = !cfg.vibrate; store.set('adhanCfg', cfg); viewAdhan(); };
  $('#aNot').onclick = async () => {
    if (typeof Notification === 'undefined') { toast('الإشعارات غير مدعومة'); return; }
    if (!cfg.notify) { const p = await Notification.requestPermission(); cfg.notify = p === 'granted'; } else cfg.notify = false;
    store.set('adhanCfg', cfg); viewAdhan();
  };
}
/* ---------------- tools hub ---------------- */
/* ---------------- khatma ---------------- */
function viewKhatma() {
  const k = store.get('khatma', null);
  const today = statsGet()[dayKey()] || 0;
  if (!k) {
    app.innerHTML = `<div class="page-head"><h1 class="page-title">الختمة</h1><p class="page-sub">اختر مدة الختمة ويُحسب لك وردك اليومي</p></div>
      <div class="list">${[30, 60, 90, 180].map(d => `
        <button class="row" data-days="${d}" style="width:100%;text-align:right">
          <div class="row-badge">${d}</div>
          <div class="row-main"><div class="row-title">ختمة في ${d} يومًا</div><div class="row-sub">${Math.ceil(604 / d)} صفحة يوميًا</div></div>
          ${icon('i-back','ic chev')}
        </button>`).join('')}</div>`;
    app.querySelectorAll('[data-days]').forEach(b => b.addEventListener('click', () => {
      const days = +b.dataset.days;
      store.set('khatma', { days, start: dayKey(), pages: Math.ceil(604 / days) });
      toast('تم بدء الختمة'); viewKhatma();
    }));
    return;
  }
  const days = Math.ceil((new Date(dayKey()) - new Date(k.start)) / 86400000) + 1;
  const target = Math.min(604, days * k.pages);
  const pct = Math.min(100, Math.round(target / 604 * 100));
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الختمة</h1><p class="page-sub">${k.days} يومًا · بدأت ${k.start}</p></div>
    <div class="card card-pad">
      <div class="stat-row">
        <div class="stat"><b>${k.pages}</b><span>صفحة يوميًا</span></div>
        <div class="stat"><b>${days}</b><span>يوم مضى</span></div>
        <div class="stat"><b>${Math.max(0, target - (statsGet()[dayKey()] || 0))}</b><span>باقي اليوم</span></div>
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <p class="row-sub" style="margin-top:8px">أنجزت ${pct}% من المصحف حتى اليوم. قرأت اليوم ${today} صفحة.</p>
    </div>
    <div class="list" style="margin-top:12px">
      <a class="row" href="#/quran"><div class="row-main"><div class="row-title">ابدأ القراءة الآن</div><div class="row-sub">يُحسب ما تقرأه تلقائيًا</div></div>${icon('i-back','ic chev')}</a>
      <button class="row" id="kReset" style="width:100%;text-align:right"><div class="row-main"><div class="row-title">إنهاء الختمة وبدء غيرها</div></div></button>
    </div>`;
  $('#kReset').onclick = () => { store.del('khatma'); viewKhatma(); };
}

/* ---------------- habits ---------------- */
const HABITS = [
  { id: 'quran', title: 'قراءة القرآن', sub: 'صفحة واحدة على الأقل' },
  { id: 'adhkar', title: 'أذكار الصباح والمساء', sub: 'الورد اليومي' },
  { id: 'tasbih', title: 'التسبيح', sub: '١٠٠ تسبيحة' },
  { id: 'sadaqa', title: 'صدقة أو حسن خلق', sub: 'كل يوم' }
];
function viewHabits() {
  const all = store.get('habits', {});
  const today = all[dayKey()] || {};
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = dayKey(d);
    const v = all[k] || {};
    days.push({ k, label: AR_DAY_LETTERS[d.getDay()], count: Object.values(v).filter(Boolean).length });
  }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">العادات</h1><p class="page-sub">متابعة يومية لأعمالك</p></div>
    <div class="card card-pad">
      ${HABITS.map(h => `
        <div class="habit">
          <div class="habit-main"><div class="habit-title">${esc(h.title)}</div><div class="habit-sub">${esc(h.sub)}</div></div>
          <button class="tick ${today[h.id] ? 'on' : ''}" data-h="${h.id}">${icon('i-check')}</button>
        </div>`).join('')}
    </div>
    <div class="section-label">آخر ٧ أيام</div>
    <div class="card card-pad">
      <div class="week-grid">${days.map(d => `<div class="week-cell"><i class="${d.count ? 'on' : ''}"></i>${esc(d.label)}</div>`).join('')}</div>
    </div>`;
  app.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => {
    const all2 = store.get('habits', {});
    const k = dayKey();
    all2[k] = all2[k] || {};
    all2[k][b.dataset.h] = !all2[k][b.dataset.h];
    store.set('habits', all2);
    viewHabits();
  }));
}

/* ---------------- quiz ---------------- */
function weekSeed() {
  const d = new Date();
  const onejan = new Date(d.getFullYear(), 0, 1);
  return d.getFullYear() * 53 + Math.floor(((d - onejan) / 86400000 + onejan.getDay()) / 7);
}
function rnd(seed) { let x = Math.sin(seed) * 10000; return x - Math.floor(x); }
async function viewQuiz() {
  app.innerHTML = spinner();
  const idx = await loadJSON('q-index.json');
  const seed = weekSeed();
  const score = store.get('quiz:' + seed, null);
  const qs = [];
  for (let i = 0; i < 10; i++) {
    const s = idx[Math.floor(rnd(seed + i * 7) * 114)];
    const kind = i % 3;
    const opts = [];
    if (kind === 0) {
      const wrong = idx.filter(x => x.count !== s.count).map(x => x.count);
      const pick = [];
      for (let j = 0; j < 3; j++) pick.push(wrong[Math.floor(rnd(seed + i * 13 + j) * wrong.length)]);
      const all = [s.count, ...pick].sort((a, b) => a - b);
      qs.push({ q: `كم عدد آيات سورة ${s.name}؟`, opts: all.map(String), ans: String(s.count) });
    } else if (kind === 1) {
      qs.push({ q: `سورة ${s.name} مكية أم مدنية؟`, opts: ['مكية', 'مدنية'], ans: s.type === 'Meccan' ? 'مكية' : 'مدنية' });
    } else {
      const opts = [s.n, Math.max(1, s.n - 3), Math.min(114, s.n + 5), Math.max(1, s.n + 11)].map(String);
      qs.push({ q: `ما رقم سورة ${s.name} في المصحف؟`, opts: [...new Set(opts)], ans: String(s.n) });
    }
  }
  let i = 0, right = 0;
  const draw = () => {
    if (i >= qs.length) {
      store.set('quiz:' + seed, { right, total: qs.length });
      app.innerHTML = `<div class="page-head"><h1 class="page-title">المسابقة الأسبوعية</h1></div>
        <div class="card card-pad" style="text-align:center">
          <div class="big-num">${right} / ${qs.length}</div>
          <p class="row-sub">نتيجتك هذا الأسبوع</p>
          <p style="margin-top:12px">${right >= 8 ? 'ما شاء الله، نتيجة ممتازة.' : right >= 5 ? 'جيد، واصل.' : 'لا بأس، أعد المحاولة.'}</p>
        </div>
        <div class="list" style="margin-top:12px"><button class="row" id="again" style="width:100%"><div class="row-main"><div class="row-title">إعادة المسابقة</div></div></button></div>`;
      $('#again').onclick = () => { i = 0; right = 0; draw(); };
      return;
    }
    const q = qs[i];
    app.innerHTML = `<div class="page-head"><h1 class="page-title">المسابقة الأسبوعية</h1><p class="page-sub">سؤال ${i + 1} من ${qs.length}</p></div>
      <div class="card card-pad"><p style="font-size:16px;font-weight:600;margin:0 0 12px">${esc(q.q)}</p>
      <div id="opts">${q.opts.map(o => `<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
    $('#opts').addEventListener('click', e => {
      const b = e.target.closest('.opt'); if (!b) return;
      const ok = b.dataset.o === q.ans;
      b.classList.add(ok ? 'correct' : 'wrong');
      if (ok) right++;
      app.querySelectorAll('.opt').forEach(x => x.disabled = true);
      setTimeout(() => { i++; draw(); }, 700);
    });
  };
  if (score) {
    app.innerHTML = `<div class="page-head"><h1 class="page-title">المسابقة الأسبوعية</h1></div>
      <div class="card card-pad" style="text-align:center"><div class="big-num">${score.right} / ${score.total}</div><p class="row-sub">نتيجتك المحفوظة هذا الأسبوع</p></div>
      <div class="list" style="margin-top:12px"><button class="row" id="redo" style="width:100%"><div class="row-main"><div class="row-title">أعد المسابقة</div></div></button></div>`;
    $('#redo').onclick = () => { store.del('quiz:' + seed); viewQuiz(); };
    return;
  }
  draw();
}


/* ---------------- surah index (الفهرس) ---------------- */
const SURAH_TYPE = { Meccan: 'مكية', Medinan: 'مدنية' };
let IDX_CACHE = null, JUZ_CACHE = null;
async function viewIndex() {
  app.innerHTML = spinner();
  const [idx, juz] = await Promise.all([
    IDX_CACHE || loadJSON('q-index.json'),
    JUZ_CACHE || loadJSON('q-juz.json')
  ]);
  IDX_CACHE = idx; JUZ_CACHE = juz;
  const last = store.get('lastRead', null);
  const lastMeta = last ? idx.find(x => x.n === last.n) : null;
  const lastPage = lastMeta ? (lastMeta.page || 1) : 1;
  const juzOf = n => { let j = 1; juz.forEach(z => { if (z.s < n || (z.s === n && z.a <= 1)) j = z.j; }); return j; };
  const surahRow = s => `
    <a class="row" href="#/quran/${s.n}">
      <div class="row-badge">${s.n}</div>
      <div class="row-main"><div class="row-title">${esc(s.name.replace('سُورَةُ ', ''))}</div>
      <div class="row-sub">رقمها ${s.n} · آياتها ${s.count} · ${SURAH_TYPE[s.type] || ''}</div></div>
      ${icon('i-back', 'ic chev')}
    </a>`;
  const drawSurahs = (q) => {
    const t = (q || '').trim();
    if (t) {
      const hits = idx.filter(s => s.name.includes(t) || (s.en || '').toLowerCase().includes(t.toLowerCase()) || String(s.n) === t);
      $('#idxList').innerHTML = hits.length
        ? `<div class="list">${hits.map(surahRow).join('')}</div>`
        : `<div class="empty">لا سورة بهذا الاسم</div>`;
      return;
    }
    let html = '';
    for (let j = 1; j <= 30; j++) {
      const inJuz = idx.filter(s => juzOf(s.n) === j);
      if (!inJuz.length) continue;
      html += `<div class="juz-label" id="juz${j}">الجزء ${j}${j === 1 ? ' <span class="juz-hint">— ' + inJuz.length + ' سورة</span>' : ''}</div>
        <div class="list">${inJuz.map(surahRow).join('')}</div>`;
    }
    $('#idxList').innerHTML = html;
  };
  const drawJuz = () => {
    $('#idxList').innerHTML = `<div class="list">${juz.map(z => `
      <a class="row" href="#/mushaf/${z.page || 1}">
        <div class="row-badge">${z.j}</div>
        <div class="row-main"><div class="row-title">الجزء ${z.j}</div>
        <div class="row-sub">يبدأ من ${esc((idx.find(x => x.n === z.s) || {}).name || '').replace('سُورَةُ ', '')} — الآية ${z.a} · صفحة ${z.page || 1}</div></div>
        ${icon('i-back', 'ic chev')}
      </a>`).join('')}</div>`;
  };
  app.innerHTML = `
    <div class="idx-head">
      <div class="brand-title" style="flex:1;justify-content:flex-start"><span class="brand-name" style="color:var(--gold-dim)">الفهرس</span></div>
      <a class="icon-btn" href="#/" aria-label="إغلاق">${icon('i-close')}</a>
    </div>
    <a class="card card-pad idx-mushaf" href="#/mushaf/${lastPage}">
      <div class="idx-mushaf-l"><div class="row-title">مصحف التلاوة</div>
        <div class="row-sub">صفحة ${lastPage} من ٦٠٤</div></div>
      <span class="idx-change">تغيير</span>
    </a>
    <div class="idx-tabs">
      <button class="idx-tab active" data-t="surahs">${icon('i-quran')} الفهرس</button>
      <button class="idx-tab" data-t="juz">${icon('i-beads')} الأجزاء</button>
    </div>
    <a class="card card-pad idx-sep" href="#/mushaf/${lastPage}">
      <div class="idx-sep-ic">${icon('i-quran')}</div>
      <div class="row-main"><div class="row-title">فاصل الصفحة</div>
        <div class="row-sub">${lastMeta ? esc(lastMeta.name.replace('سُورَةُ ', '')) + ' · صفحة ' + lastPage : 'لم تحدد موضع قراءتك بعد'}</div></div>
      ${icon('i-back', 'ic chev')}
    </a>
    <div class="search">${icon('i-search')}<input id="idxQ" type="search" placeholder="بحث في أسماء السور" autocomplete="off"></div>
    <div id="idxList"></div>`;
  drawSurahs('');
  $('#idxQ').addEventListener('input', e => drawSurahs(e.target.value));
  app.querySelectorAll('.idx-tab').forEach(b => b.addEventListener('click', () => {
    app.querySelectorAll('.idx-tab').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    if (b.dataset.t === 'juz') drawJuz(); else drawSurahs($('#idxQ').value);
  }));
}

/* ---------------- tasmi3 ---------------- */
function normAr(s) {
  return (s || '').replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
async function viewTasmi3() {
  app.innerHTML = spinner();
  const idx = await loadJSON('q-index.json');
  const last = store.get('lastRead', null);
  const startN = last ? last.n : 1;
  const startMeta = idx.find(x => x.n === startN) || idx[0];
  const row = s => `
    <a class="row tasmi-row" href="#/tasmi3/${s.n}">
      <div class="row-badge">${s.n}</div>
      <div class="row-main"><div class="row-title">${esc(s.name.replace('سُورَةُ ', ''))}</div>
        <div class="row-sub">${esc(s.en || '')}${s.tr ? ' · ' + esc(s.tr) : ''}</div></div>
      ${icon('i-back', 'ic chev')}
    </a>`;
  app.innerHTML = `
    <div class="idx-head">
      <a class="icon-btn" href="#/" aria-label="رجوع">${icon('i-back')}</a>
      <div class="brand-title"><span class="brand-name">تسميع القرآن</span></div>
      <a class="icon-btn" href="#/stats" aria-label="إحصاءات">${icon('i-star')}</a>
    </div>
    <div class="page-sub" style="text-align:center;margin:-4px 0 12px">اقرأ، وسيراجع التطبيق كلمة كل كلمة</div>
    <button class="tasmi-hero" id="tStart">
      <span class="tasmi-mic">${icon('i-quote')}</span>
      <span class="tasmi-hero-t"><b>تسميع صوتي</b><span>اقرأ الآية وسيقارن التطبيق كلماتك بالنص</span></span>
      ${icon('i-back', 'ic chev')}
    </button>
    <div class="list" style="margin-top:12px">
      <a class="row tasmi-row" href="#/tasmi3/${startMeta.n}">
        <span class="tasmi-ic play">${icon('i-back')}</span>
        <div class="row-main"><div class="row-title">أكمل من حيث توقفت</div>
          <div class="row-sub">${esc(startMeta.name.replace('سُورَةُ ', ''))} · ${startMeta.count} آية</div></div>
      </a>
      <a class="row tasmi-row" href="#/stats">
        <span class="tasmi-ic">${icon('i-star')}</span>
        <div class="row-main"><div class="row-title">لوحة تقدمك</div>
          <div class="row-sub">إحصاءات تسميعك وقراءتك — محفوظة على جهازك</div></div>
      </a>
    </div>
    <div class="section-label">أو اختر سورة</div>
    <div class="search">${icon('i-search')}<input id="tq" type="search" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off"></div>
    <div class="list" id="tlist"></div>`;
  const draw = (q) => {
    const t = (q || '').trim();
    const hits = idx.filter(s => !t || s.name.includes(t) || (s.en || '').toLowerCase().includes(t.toLowerCase()) || String(s.n) === t);
    $('#tlist').innerHTML = hits.length ? hits.slice(0, 60).map(row).join('') : '<div class="empty">لا سورة بهذا الاسم</div>';
  };
  draw('');
  $('#tq').addEventListener('input', e => draw(e.target.value));
  $('#tStart').onclick = () => location.hash = '#/tasmi3/' + startMeta.n;
}

async function viewTasmi3Surah(n) {
  app.innerHTML = spinner();
  const data = await loadSurah(n);
  const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  let i = 0;
  const draw = () => {
    const a = data.ayahs[i];
    app.innerHTML = `<div class="page-head"><h1 class="page-title">تسميع — ${esc(data.name)}</h1><p class="page-sub">الآية ${a.a} من ${data.ayahs.length}</p></div>
      <div class="ayah-recite"><div class="ayah-text" style="text-align:center">${esc(a.t)}</div>
        ${supported ? `<button class="mic-btn" id="mic">${icon('i-plus')}</button><p class="row-sub" style="text-align:center;margin-top:8px" id="hint">اضغط الميكروفون ثم اقرأ الآية</p>`
        : `<div class="notice">المتصفح لا يدعم التسميع الصوتي. يمكنك استخدام زر «إظهار» للمقارنة اليدوية.</div>`}
      </div>
      <div id="result"></div>
      <div class="list">
        ${i > 0 ? `<button class="row" id="prev" style="width:100%"><div class="row-main"><div class="row-title">الآية السابقة</div></div></button>` : ''}
        ${i < data.ayahs.length - 1 ? `<button class="row" id="next" style="width:100%"><div class="row-main"><div class="row-title">الآية التالية</div></div></button>` : `<a class="row" href="#/quran/${n}"><div class="row-main"><div class="row-title">تم — افتح السورة كاملة</div></div></a>`}
      </div>`;
    if (i > 0) $('#prev').onclick = () => { i--; draw(); };
    if (i < data.ayahs.length - 1) $('#next').onclick = () => { i++; draw(); };
    if (supported) $('#mic').onclick = () => startRec(a);
  };
  const startRec = (a) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = 'ar-SA'; rec.interimResults = false; rec.maxAlternatives = 1;
    const btn = $('#mic');
    btn.classList.add('rec');
    $('#hint').textContent = 'جارٍ الاستماع…';
    rec.onresult = ev => {
      const said = ev.results[0][0].transcript;
      const saidW = normAr(said).split(' ');
      const origW = normAr(a.t).split(' ');
      let hit = 0;
      const marks = origW.map(w => { if (saidW.includes(w)) { hit++; return `<span class="match">${esc(w)}</span>`; } return `<span class="miss">${esc(w)}</span>`; });
      const pct = Math.round(hit / origW.length * 100);
      $('#result').innerHTML = `<div class="card card-pad"><p class="row-sub">ما سمعته: ${esc(said)}</p>
        <div class="big-num" style="font-size:26px">${pct}%</div>
        <p class="row-sub">الكلمات المطابقة: ${hit} من ${origW.length}</p>
        <p style="line-height:2;margin-top:8px">${marks.join(' ')}</p></div>`;
    };
    rec.onerror = () => { $('#hint').textContent = 'تعذّر الاستماع — جرّب مرة أخرى'; btn.classList.remove('rec'); };
    rec.onend = () => { btn.classList.remove('rec'); const h = $('#hint'); if (h && h.textContent === 'جارٍ الاستماع…') h.textContent = 'انتهى الاستماع'; };
    try { rec.start(); } catch (e) { toast('تعذّر بدء الميكروفون'); }
  };
  draw();
}

/* ---------------- prophets ---------------- */
let PROPHETS = null;
async function viewProphets() {
  app.innerHTML = spinner();
  const list = PROPHETS || await loadJSON('prophets.json');
  PROPHETS = list;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">قصص الأنبياء</h1><p class="page-sub">${list.length} قصة — نص كامل مع الاستماع</p></div>
    <div class="list">${list.sort((a, b) => a.order - b.order).map(p => `
      <a class="row" href="#/prophets/${p.id}">
        <div class="row-badge">${p.order}</div>
        <div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">${esc((p.summary || '').slice(0, 70))}…</div></div>
        ${icon('i-back','ic chev')}
      </a>`).join('')}</div>
    <div class="notice">النصوص من مصادر موثوقة، ولا يوجد أي رسم أو تصوير للأنبياء عليهم السلام.</div>`;
}

async function viewProphet(id) {
  app.innerHTML = spinner();
  const list = PROPHETS || await loadJSON('prophets.json');
  PROPHETS = list;
  const p = list.find(x => x.id === id);
  if (!p) { app.innerHTML = emptyBox('القصة غير موجودة'); return; }
  const chapters = (p.raw.adult || []).map(c => ({ title: c.titleAr, text: c.contentAr }));
  const fullText = chapters.map(c => c.title + '\n' + c.text).join('\n\n');
  app.innerHTML = `<div class="page-head" style="display:flex;justify-content:space-between;align-items:center">
      <div><h1 class="page-title">${esc(p.name)}</h1><p class="page-sub">${chapters.length} فصلًا</p></div>
      <button class="icon-btn" id="listen">${icon('i-beads')}</button>
    </div>
    <div class="card card-pad" style="background:linear-gradient(150deg,var(--green-700),var(--green-900));color:var(--cream);border:none">
      <div style="font-size:15px;line-height:1.9">${esc(p.summary)}</div>
    </div>
    ${chapters.map(c => `<div class="card card-pad" style="margin-top:10px"><h3 style="font-size:15.5px;color:var(--gold-dim);margin:0 0 8px">${esc(c.title)}</h3><div class="prose">${esc(c.text)}</div></div>`).join('')}
    <div class="notice">استخدم زر الاستماع أعلى الصفحة لسماع القصة بالكامل.</div>`;
  $('#listen').onclick = () => speak(fullText, p.name);
}

function speak(text, title) {
  if (!('speechSynthesis' in window)) { toast('الاستماع غير مدعوم في هذا المتصفح'); return; }
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); toast('تم إيقاف القراءة'); return; }
  const u = new SpeechSynthesisUtterance(text.slice(0, 30000));
  const voices = speechSynthesis.getVoices();
  const ar = voices.find(v => v.lang && v.lang.startsWith('ar'));
  if (ar) u.voice = ar;
  u.lang = 'ar-SA'; u.rate = 0.95;
  speechSynthesis.speak(u);
  toast('جارٍ الاستماع: ' + title);
}

/* ---------------- dhikr of the day ---------------- */
async function viewDhikr() {
  app.innerHTML = spinner();
  const idx = await loadJSON('q-index.json');
  const day = Math.floor(Date.now() / 86400000);
  const picks = [[2, 152], [13, 28], [33, 41], [3, 191], [2, 286], [29, 45], [62, 10], [8, 2]];
  const [s, a] = picks[day % picks.length];
  const data = await loadJSON(`data/q/${s}.json`);
  const ay = data.ayahs.find(x => x.a === a) || data.ayahs[0];
  const d = TASBIH_DHIKR[day % TASBIH_DHIKR.length];
  app.innerHTML = `<div class="page-head"><h1 class="page-title">تذكار اليوم</h1><p class="page-sub">${esc(gregToday())}</p></div>
    <div class="card card-pad" style="text-align:center">
      <div class="ayah-text">${esc(ay.t)}</div>
      <div class="row-sub" style="margin-top:8px">${esc(data.name)} — آية ${a}</div>
      <button class="mini-btn" style="margin-top:10px" id="cpy">${icon('i-copy')} نسخ</button>
    </div>
    <div class="card card-pad" style="margin-top:10px;text-align:center">
      <div class="tasbih-dhikr"><b>${esc(d.t)}</b><span>${esc(d.sub)}</span></div>
      <a class="hero-btn" style="margin-top:10px;display:inline-flex" href="#/tasbih">${icon('i-beads')} افتح المسبحة</a>
    </div>
    <div class="list" style="margin-top:12px"><a class="row" href="#/quran/${s}"><div class="row-main"><div class="row-title">اقرأ سورة ${esc(data.name)}</div></div>${icon('i-back','ic chev')}</a></div>`;
  $('#cpy').onclick = () => copyText(`${ay.t}\n\n[${data.name} — آية ${a}]`);
}
/* ---------------- qibla & mosques ---------------- */
function haversine(a, b, c, d) {
  const R = 6371000, p = Math.PI / 180;
  const dLat = (c - a) * p, dLon = (d - b) * p;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function tileUrl(z, x, y) { return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`; }
function lonLatToTile(lat, lon, z) {
  const n = 2 ** z, x = Math.floor((lon + 180) / 360 * n);
  const latR = lat * Math.PI / 180;
  const y = Math.floor((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2 * n);
  return { x, y };
}
async function viewQibla() {
  const loc = locNow();
  const bearing = qiblaBearing(loc.lat, loc.lon);
  const z = 15;
  const t = lonLatToTile(loc.lat, loc.lon, z);
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles.push(tileUrl(z, t.x + dx, t.y + dy));
  const distKaaba = Math.round(haversine(loc.lat, loc.lon, 21.4225, 39.8262) / 1000);
  app.innerHTML = `<div class="page-head"><h1 class="page-title">القبلة والمساجد</h1><p class="page-sub">${esc(locLabel())}</p></div>
    <div class="map-wrap">
      <div class="map-tiles">${tiles.map(u => `<img src="${u}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`).join('')}</div>
      <div class="map-overlay">
        <div class="map-line" style="transform:rotate(${bearing}deg)"></div>
        <div class="map-pin"></div>
        <div class="map-deg">${Math.round(bearing)}°</div>
        <div class="map-badge left">${distKaaba.toLocaleString('ar-EG')} كم للكعبة</div>
        <div class="map-badge" id="mosqueBadge">جارٍ البحث عن أقرب مسجد…</div>
      </div>
    </div>
    <div class="card card-pad" style="margin-top:12px">
      <div class="compass">
        <div class="compass-ring">
          <span class="compass-n">ش</span>
          <div class="compass-needle" id="needle" style="transform:rotate(${bearing}deg)"></div>
          <div class="compass-center">${Math.round(bearing)}°<br><span class="row-sub">من الشمال</span></div>
        </div>
        <div class="row-sub">وجّه أعلى الهاتف نحو الشمال ثم اتبع السهم</div>
      </div>
    </div>
    <div class="list" style="margin-top:12px">
      <a class="row" href="#/settings"><div class="row-main"><div class="row-title">تغيير الموقع</div><div class="row-sub">تحديد تلقائي أو اختيار المدينة</div></div>${icon('i-back','ic chev')}</a>
      <a class="row" href="#/stats"><div class="row-main"><div class="row-title">الإحصائيات</div><div class="row-sub">قراءتك اليومية والأسبوعية</div></div>${icon('i-back','ic chev')}</a>
    </div>`;

  // nearest mosque via Overpass
  const q = `[out:json][timeout:20];(node["amenity"="place_of_worship"]["religion"="muslim"](around:3000,${loc.lat},${loc.lon});way["amenity"="place_of_worship"]["religion"="muslim"](around:3000,${loc.lat},${loc.lon}););out center 20;`;
  try {
    let j = { elements: [] };
    for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
      try {
        const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (!r.ok) continue;
        const t = await r.json();
        if (t && t.elements) { j = t; break; }
      } catch (err) { /* try next mirror */ }
    }
    const els = (j.elements || []).map(e => ({ name: (e.tags && (e.tags.name || e.tags['name:ar'])) || 'مسجد', lat: e.lat || (e.center && e.center.lat), lon: e.lon || (e.center && e.center.lon) })).filter(e => e.lat);
    els.forEach(e => e.d = haversine(loc.lat, loc.lon, e.lat, e.lon));
    els.sort((a, b) => a.d - b.d);
    const badge = $('#mosqueBadge');
    if (els.length && badge) badge.textContent = `${Math.round(els[0].d)} م · ${els[0].name}`;
    else if (badge) badge.textContent = 'لا توجد مساجد مسجّلة قريبة';
    if (els.length) {
      const list = document.createElement('div');
      list.className = 'list';
      list.style.marginTop = '12px';
      list.innerHTML = `<div class="section-label">أقرب المساجد</div>` + els.slice(0, 6).map(e => `
        <div class="row"><div class="row-badge">${icon('i-mosque')}</div><div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${Math.round(e.d)} متر</div></div></div>`).join('');
      app.appendChild(list);
    }
  } catch (e) {
    const badge = $('#mosqueBadge'); if (badge) badge.textContent = 'بيانات المساجد غير متاحة الآن';
  }
  if (window.DeviceOrientationEvent) {
    const onOrient = ev => {
      const needle = $('#needle'); if (!needle) return;
      if (ev.webkitCompassHeading == null && ev.alpha == null) return;
      const heading = ev.webkitCompassHeading != null ? ev.webkitCompassHeading : (360 - (ev.alpha || 0));
      needle.style.transform = `rotate(${(bearing - heading + 360) % 360}deg)`;
    };
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    window.addEventListener('deviceorientation', onOrient, true);
  }
}

/* ---------------- stats ---------------- */
function viewStats() {
  const s = statsGet();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = dayKey(d);
    days.push({ k, label: AR_DAY_LETTERS[d.getDay()], v: s[k] || 0  });
  }
  const total = days.reduce((a, b) => a + b.v, 0);
  const max = Math.max(1, ...days.map(d => d.v));
  const avg = (total / 7).toFixed(1);
  const prayers = getLog()[dayKey()] || {};
  const prayedCount = Object.values(prayers).filter(v => v === 'yes').length;
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الإحصائيات</h1><p class="page-sub">قراءتك يومًا بيوم</p></div>
    <div class="stat-row">
      <div class="stat"><b>${total}</b><span>صفحة هذا الأسبوع</span></div>
      <div class="stat"><b>${avg}</b><span>معدل الصفحات اليومي</span></div>
      <div class="stat"><b>${prayedCount}/5</b><span>صلوات مسجّلة اليوم</span></div>
    </div>
    <div class="card card-pad">
      <div class="row-sub">آخر ٧ أيام</div>
      ${total === 0 ? `<div class="chart-empty">لا قراءة مسجّلة بعد — ابدأ من المصحف وسيُحسب تلقائيًا</div>` : ''}
      <div class="chart">${days.map(d => `<div class="chart-col"><div class="chart-bar" style="height:${Math.round(d.v / max * 100)}%"></div><div class="chart-lbl">${esc(d.label)}</div></div>`).join('')}</div>
    </div>
    <div class="card card-pad" style="margin-top:10px">
      <div class="row-sub">سجل الصلوات — اليوم</div>
      <div class="pt-grid" style="margin-top:8px">${PRAYER_KEYS.filter(([k]) => k !== 'Sunrise').map(([k, name]) => `
        <div class="pt ${prayers[k] === 'yes' ? 'next' : ''}"><span class="pt-name">${name}</span><span class="pt-time" style="font-size:13px">${prayers[k] === 'yes' ? icon('i-check') + ' في وقتها' : prayers[k] === 'no' ? icon('i-close') : '—'}</span></div>`).join('')}</div>
    </div>
    <div class="list" style="margin-top:12px">
      <a class="row" href="#/quran"><div class="row-main"><div class="row-title">زد في قراءتك</div><div class="row-sub">يُحسب ما تقرأه تلقائيًا</div></div>${icon('i-back','ic chev')}</a>
    </div>`;
}

/* ---------------- mushaf page ---------------- */
const MP_CACHE = new Map();
async function mushafLines(page) {
  if (MP_CACHE.has(page)) return MP_CACHE.get(page);
  const url = `https://api.quran.com/api/v4/verses/by_page/${page}?words=true&word_fields=line_number,text_uthmani&fields=text_uthmani&per_page=60`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('api');
  const j = await r.json();
  const lines = {};
  let juz = 1, surahName = '';
  (j.verses || []).forEach(v => {
    (v.words || []).forEach(w => {
      const ln = w.line_number || 1;
      (lines[ln] = lines[ln] || []).push({ t: (w.text_uthmani || '').replace(/\s+/g, ' ').trim(), end: w.char_type_name === 'end' });
    });
  });
  const out = {
    lines: Object.keys(lines).sort((a, b) => a - b).map(k => lines[k]),
    surah: (j.verses && j.verses[0] && j.verses[0].verse_key || '').split(':')[0]
  };
  if (MP_CACHE.size > 80) MP_CACHE.clear();
  MP_CACHE.set(page, out);
  return out;
}
function fitMushafLines() {
  const wrap = app.querySelector('.mushaf-lines');
  if (!wrap) return;
  const lines = [...wrap.querySelectorAll('.ml')];
  if (!lines.length) return;
  const box = Math.max(120, wrap.clientWidth - 4);
  let size = 19;
  for (let pass = 0; pass < 7; pass++) {
    wrap.style.fontSize = size + 'px';
    let max = 0;
    lines.forEach(l => {
      const r = document.createRange();
      r.selectNodeContents(l);
      const w = r.getBoundingClientRect().width;
      if (w > max) max = w;
    });
    if (max <= box || size <= 12) break;
    size = Math.max(12, size * (box / max) * 0.98);
  }
}
/* ---------------- mushaf: svg pages + ayah interactions ---------------- */
const MP_BASE = 'https://cdn.quran.ws/svg/pages/v1.1.1/hafs-kfqc/';
const MP_PNG = (n) => `https://cdn.jsdelivr.net/gh/SakinaDevGroup/mushaf-madani-cdn@main/light/p${n}.png`;
const MP_POLY = new Map();
const MP_AUD = new Audio();
let MP_SEL = null, MP_RECID = null, MP_SEQ = false, MP_ED = null;

function mpPath(poly) {
  const s = String(poly || '').trim();
  if (!s) return '';
  if (s.charAt(0) === 'M') return s;
  const nums = s.match(/-?\d+(?:\.\d+)?/g) || [];
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push(nums[i] + ' ' + nums[i + 1]);
  return pts.length > 2 ? 'M ' + pts.join(' L ') + ' Z' : '';
}
async function mpPolys(page) {
  if (MP_POLY.has(page)) return MP_POLY.get(page);
  const r = await fetch(MP_BASE + pad3(page) + '.json');
  if (!r.ok) throw new Error('poly');
  const arr = await r.json();
  const out = arr.map(x => ({ s: +x.surahNumber, a: +x.ayahNumber, d: mpPath(x.polygon) })).filter(x => x.d);
  MP_POLY.set(page, out);
  return out;
}
async function mpEditions() {
  if (!MP_ED) { try { MP_ED = await loadJSON('reciter-ayah.json'); } catch (e) { MP_ED = {}; } }
  return MP_ED;
}
async function mpAyahText(s, a) {
  try { const d = await loadSurah(s); const x = d.ayahs.find(y => y.a === a); return x ? String(x.t).replace(/\s+/g, ' ').trim() : ''; } catch (e) { return ''; }
}
async function mpPlayAyah(s, a, seq) {
  const ed = await mpEditions();
  const folder = ed[String(MP_RECID || 123)] || 'Alafasy_128kbps';
  MP_SEQ = !!seq;
  MP_SEL = { s, a };
  MP_AUD.src = `https://everyayah.com/data/${folder}/${pad3(s)}${pad3(a)}.mp3`;
  try { await MP_AUD.play(); } catch (e) { toast('مش قادر أشغّل الصوت'); }
}
MP_AUD.addEventListener('ended', async () => {
  if (!MP_SEQ || !MP_SEL) return;
  try {
    const d = await loadSurah(MP_SEL.s);
    const next = MP_SEL.a + 1;
    if (next <= d.ayahs.length) mpPlayAyah(MP_SEL.s, next, true);
    else { MP_SEQ = false; toast('خلصت السورة'); }
  } catch (e) { MP_SEQ = false; }
});
function mpSheet(html, mount) {
  const w = document.createElement('div');
  w.className = 'mp-sheet-wrap';
  w.innerHTML = `<div class="mp-sheet-back"></div><div class="mp-sheet">${html}</div>`;
  document.body.appendChild(w);
  requestAnimationFrame(() => w.classList.add('on'));
  const close = () => { w.classList.remove('on'); setTimeout(() => w.remove(), 220); };
  const bk = w.querySelector('.mp-sheet-back'); if (bk) bk.onclick = close;
  const xb = w.querySelector('[data-close]'); if (xb) xb.onclick = close;
  if (mount) mount(w, close);
  return close;
}
function mpTilawa(s, a, text, sName, onMore) {
  mpSheet(`
    <div class="mp-sheet-head">
      <button class="mp-sheet-play" data-play>${icon('i-play')}</button>
      <div class="mp-sheet-title">خيارات التلاوة</div>
      <button class="mp-sheet-x" data-close>${icon('i-close')}</button>
    </div>
    <div class="mp-sheet-ayah">${esc(text)} <span class="mp-anum">${arN(a)}</span></div>
    <div class="mp-sheet-src">${esc(sName)} ${arN(a)}</div>
    <div class="mp-rows">
      <button class="mp-row" data-one>${icon('i-play', 'ic mp-ri')}<span class="mp-row-t">الاستماع لهذه الآية فقط</span>${icon('i-back', 'ic mp-chev')}</button>
      <button class="mp-row" data-from>${icon('i-list', 'ic mp-ri')}<span class="mp-row-t">بدء الاستماع من هذه الآية</span>${icon('i-back', 'ic mp-chev')}</button>
      <button class="mp-row" data-more>${icon('i-list', 'ic mp-ri')}<span class="mp-row-t">المزيد من خيارات الاستماع</span>${icon('i-back', 'ic mp-chev')}</button>
    </div>`, (w, close) => {
    w.querySelector('[data-one]').onclick = () => { mpPlayAyah(s, a, false); toast('تلاوة ' + sName + ' — آية ' + a); };
    w.querySelector('[data-from]').onclick = () => { mpPlayAyah(s, a, true); toast('تشغيل متتابع من آية ' + a); };
    w.querySelector('[data-more]').onclick = () => { close(); onMore(); };
    const pb = w.querySelector('[data-play]');
    pb.onclick = async () => {
      if (MP_AUD.paused) {
        if (MP_AUD.src) { MP_AUD.play().catch(() => mpPlayAyah(s, a, MP_SEQ)); }
        else mpPlayAyah(s, a, MP_SEQ);
        pb.innerHTML = icon('i-pause');
      } else { MP_AUD.pause(); pb.innerHTML = icon('i-play'); }
    };
  });
}
async function mpReciters(s, a, sName) {
  const list = await ensureReciters();
  const ed = await mpEditions();
  const rows = list.map(r => {
    const f = ed[String(r.id)];
    return `<button class="mp-rec" data-id="${r.id}" data-f="${f || ''}">${reciterAvatar(r, 'avatar')}<span class="mp-rec-n">${esc(r.name)}</span><span class="mp-rec-b">${f ? 'آية بآية' : 'سورة كاملة'}</span></button>`;
  }).join('');
  mpSheet(`<div class="mp-sheet-head"><div class="mp-sheet-title">القرّاء</div><button class="mp-sheet-x" data-close>${icon('i-close')}</button></div><div class="mp-recs">${rows}</div>`, (w, close) => {
    w.querySelectorAll('.mp-rec').forEach(b => b.onclick = () => {
      MP_RECID = +b.dataset.id;
      try { localStorage.setItem('mpRec', String(MP_RECID)); } catch (e) {}
      const r = list.find(x => x.id === MP_RECID);
      const nm = r ? r.name : '';
      close();
      if (b.dataset.f) { mpPlayAyah(s, a, true); toast('تلاوة ' + nm); }
      else if (r && r.moshaf && r.moshaf[0]) { playSurah(r.moshaf[0].server, s, nm); toast('سورة كاملة بصوت ' + nm); }
      else toast('القارئ ده مش متاح');
    });
  });
}
function mpNote(s, a, text) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem('mpNotes') || '{}'); } catch (e) {}
  const k = s + ':' + a;
  mpSheet(`
    <div class="mp-sheet-head"><div class="mp-sheet-title">ملاحظة على الآية</div><button class="mp-sheet-x" data-close>${icon('i-close')}</button></div>
    <div class="mp-sheet-ayah small">${esc(text)} <span class="mp-anum">${arN(a)}</span></div>
    <textarea class="mp-note-ta" id="mpNoteTa" placeholder="اكتب ملاحظتك على الآية">${esc(all[k] || '')}</textarea>
    <button class="mp-note-save" id="mpNoteSave">حفظ الملاحظة</button>`, (w, close) => {
    w.querySelector('#mpNoteSave').onclick = () => {
      const v = w.querySelector('#mpNoteTa').value.trim();
      if (v) all[k] = v; else delete all[k];
      try { localStorage.setItem('mpNotes', JSON.stringify(all)); } catch (e) {}
      close();
      toast(v ? 'الملاحظة اتحفظت' : 'الملاحظة اتشالت');
    };
  });
}

async function viewMushaf(page) {
  app.innerHTML = spinner();
  mpStopSheet();
  const idx = await loadJSON('q-index.json');
  page = Math.min(604, Math.max(1, page || 1));
  let surah = idx.filter(s => s.page <= page).pop() || idx[0];
  const data = await loadSurah(surah.n);
  const ayahs = data.ayahs.filter(a => a.p === page);
  if (!ayahs.length) {
    const next = idx.find(s => s.page >= page);
    app.innerHTML = emptyBox('لا توجد آيات في هذه الصفحة', next ? 'جرّب صفحة ' + next.page : '');
    return;
  }
  const juz = ayahs[0].j || 1;
  store.set('lastPos', { n: surah.n, name: surah.name, page, ayah: ayahs[0].a });
  try { const saved = localStorage.getItem('mpRec'); if (saved) MP_RECID = +saved; } catch (e) {}
  const nameOf = (n) => { const x = idx.find(y => y.n === n); return x ? x.name.replace('سُورَةُ ', '').replace('سورة ', '').trim() : ''; };
  let polys = [];
  try { polys = await mpPolys(page); } catch (e) { polys = []; }
  const hit = polys.map(p => `<path class="mp-ay" data-s="${p.s}" data-a="${p.a}" d="${p.d}"/>`).join('');
  let marks = [];
  try { marks = JSON.parse(localStorage.getItem('mpMarks') || '[]'); } catch (e) {}
  const marked = marks.indexOf(page) !== -1;
  const sName = nameOf(surah.n);
  app.innerHTML = `
    <div class="mp-top">
      <div class="mp-side">
        <button class="mp-ic${marked ? ' on' : ''}" id="mpBm" aria-label="حفظ الصفحة">${icon('i-bookmark')}</button>
        <a class="mp-chip" href="#/index">${icon('i-back', 'ic mp-chev')}<span>الجزء ${arN(juz)}</span></a>
        <a class="mp-ic" href="#/index" aria-label="فهرس المصحف">${icon('i-grid')}</a>
        <a class="mp-ic" href="#/search" aria-label="بحث">${icon('i-search')}</a>
      </div>
      <div class="mp-side">
        <a class="mp-surah" href="#/quran/${surah.n}">${esc(sName)}</a>
        <a class="mp-back" href="#/" aria-label="رجوع">${icon('i-back')}</a>
      </div>
    </div>
    <div class="mp-stage">
      <img class="mushaf-img" src="${MP_BASE}${pad3(page)}.svg" alt="صفحة ${page} من مصحف المدينة" decoding="async">
      <svg class="mp-hit" viewBox="0 0 345 550" preserveAspectRatio="none">${hit}</svg>
    </div>
    <div class="mp-tools" id="mpTools" hidden>
      <button data-act="listen">${icon('i-play', 'ic')}<span>استماع</span></button>
      <button data-act="note">${icon('i-pen', 'ic')}<span>ملاحظة</span></button>
      <button data-act="stop">${icon('i-bookmark', 'ic')}<span>فاصل</span></button>
      <button data-act="mark">${icon('i-flag', 'ic')}<span>علامة</span></button>
      <button data-act="copy">${icon('i-copy', 'ic')}<span>نسخ</span></button>
      <button data-act="share">${icon('i-share', 'ic')}<span>مشاركة</span></button>
    </div>
    <div class="mp-foot">
      <a class="mp-pg" href="#/mushaf/${Math.max(1, page - 1)}" aria-label="الصفحة السابقة">${icon('i-back', 'ic')}</a>
      <span class="mp-num">${page}</span>
      <a class="mp-pg" href="#/mushaf/${Math.min(604, page + 1)}" aria-label="الصفحة التالية">${icon('i-back', 'ic rev')}</a>
    </div>`;
  [page + 1, page + 2, page - 1].forEach(n => { if (n >= 1 && n <= 604) { const im = new Image(); im.src = MP_BASE + pad3(n) + '.svg'; } });
  const bmBtn = app.querySelector('#mpBm');
  if (bmBtn) bmBtn.onclick = () => {
    let m = [];
    try { m = JSON.parse(localStorage.getItem('mpMarks') || '[]'); } catch (e) {}
    const i = m.indexOf(page);
    if (i === -1) { m.push(page); toast('اتحفظت صفحة ' + page); } else { m.splice(i, 1); toast('اتشالت صفحة ' + page); }
    try { localStorage.setItem('mpMarks', JSON.stringify(m)); } catch (e) {}
    bmBtn.classList.toggle('on', i === -1);
  };
  const tools = app.querySelector('#mpTools');
  const stage = app.querySelector('.mp-stage');
  let swiped = false;
  const select = (s, a, el) => {
    app.querySelectorAll('.mp-ay.sel').forEach(x => x.classList.remove('sel'));
    if (el) el.classList.add('sel');
    MP_SEL = { s, a };
    tools.hidden = false;
    tools.dataset.s = s;
    tools.dataset.a = a;
  };
  app.querySelectorAll('.mp-ay').forEach(p => p.addEventListener('click', () => { if (swiped) return; select(+p.dataset.s, +p.dataset.a, p); }));
  if (stage) stage.addEventListener('click', e => {
    if (swiped) return;
    if (e.target.closest('.mp-ay')) return;
    app.querySelectorAll('.mp-ay.sel').forEach(x => x.classList.remove('sel'));
    tools.hidden = true;
  });
  tools.querySelectorAll('button').forEach(b => b.onclick = async () => {
    const s = +tools.dataset.s, a = +tools.dataset.a;
    const act = b.dataset.act;
    const text = await mpAyahText(s, a);
    const nm = nameOf(s);
    if (act === 'listen') mpTilawa(s, a, text, nm, () => mpReciters(s, a, nm));
    else if (act === 'note') mpNote(s, a, text);
    else if (act === 'stop') { try { localStorage.setItem('mpStop', JSON.stringify({ s, a, page })); } catch (e) {} toast('اتحفظ موضع الوقوف'); }
    else if (act === 'mark') {
      let m = [];
      try { m = JSON.parse(localStorage.getItem('mpMarksA') || '[]'); } catch (e) {}
      const k = s + ':' + a, i = m.indexOf(k);
      if (i === -1) { m.push(k); toast('الآية اتحفظت في العلامات'); } else { m.splice(i, 1); toast('الآية اتشالت'); }
      try { localStorage.setItem('mpMarksA', JSON.stringify(m)); } catch (e) {}
    } else if (act === 'copy') {
      const t = text + ' [' + nm + ': ' + a + ']';
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('اتنسخ النص'), () => toast('النسخ مش متاح'));
      else toast('النسخ مش متاح');
    } else if (act === 'share') {
      if (navigator.share) { navigator.share({ title: nm + ' ' + a, text }).catch(() => {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(text).then(() => toast('النص اتنسخ للمشاركة')); }
    }
  });
  if (stage) {
    let sx = 0, sy = 0;
    stage.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; swiped = false; }, { passive: true });
    stage.addEventListener('touchend', e => {
      const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 55 || Math.abs(dy) > Math.abs(dx)) return;
      swiped = true;
      setTimeout(() => { swiped = false; }, 400);
      if (dx < 0 && page < 604) location.hash = '#/mushaf/' + (page + 1);
      else if (dx > 0 && page > 1) location.hash = '#/mushaf/' + (page - 1);
    }, { passive: true });
  }
  const hp = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (hp[2] && /^s\d+$/.test(hp[2])) {
    const a2 = +hp[2].slice(1);
    setTimeout(() => {
      const el2 = app.querySelector('.mp-ay[data-a="' + a2 + '"]');
      if (el2) select(+el2.dataset.s, a2, el2);
    }, 500);
  }
  if (hp[2] && /^\d+$/.test(hp[2])) {
    const a = +hp[2];
    const el = app.querySelector('.mp-ay[data-a="' + a + '"]');
    if (el) {
      select(+el.dataset.s, a, el);
      const s = +el.dataset.s;
      const text = await mpAyahText(s, a);
      mpTilawa(s, a, text, nameOf(s), () => mpReciters(s, a, nameOf(s)));
    }
  }
  addPages(1);
}
function mpStopSheet() { document.querySelectorAll('.mp-sheet-wrap').forEach(x => x.remove()); }


/* ---------------- learn prayer ---------------- */
const WUDU_STEPS = [
  { t: 'النية', d: 'ينوي الوضوء بقلبه ثم يسمّي الله.' },
  { t: 'غسل الكفين', d: 'يغسل كفيه ثلاثًا.' },
  { t: 'المضمضة', d: 'يتمضمض ثلاثًا.' },
  { t: 'الاستنشاق', d: 'يستنشق ثلاثًا ثم يستنثر.' },
  { t: 'غسل الوجه', d: 'من الجبهة إلى اللحية، ومن الأذن إلى الأذن.' },
  { t: 'غسل اليدين', d: 'إلى المرفقين، اليمنى ثم اليسرى.' },
  { t: 'مسح الرأس', d: 'بكفيه من مقدم الرأس إلى مؤخره ثم يعود.' },
  { t: 'مسح الأذنين', d: 'بماء جديد.' },
  { t: 'غسل الرجلين', d: 'إلى الكعبين، اليمنى ثم اليسرى.' }
];
const SALAH_STEPS = [
  { t: 'القيام والتكبير', d: 'يستقبل القبلة، ثم يقول: الله أكبر.' },
  { t: 'قراءة الفاتحة', d: 'ثم يقرأ ما تيسر من القرآن.' },
  { t: 'الركوع', d: 'يكبر ويركع ويقول: سبحان ربي العظيم ثلاثًا.' },
  { t: 'الرفع من الركوع', d: 'يقول: سمع الله لمن حمده، ربنا ولك الحمد.' },
  { t: 'السجود', d: 'يكبر ويسجد ويقول: سبحان ربي الأعلى ثلاثًا.' },
  { t: 'الجلوس بين السجدتين', d: 'يقول: رب اغفر لي.' },
  { t: 'السجدة الثانية', d: 'ثم يسجد الثانية كما سجد الأولى.' },
  { t: 'التشهد', d: 'في الجلسة الأخيرة: التحيات لله…' },
  { t: 'التسليم', d: 'يسلّم عن يمينه وعن يساره: السلام عليكم ورحمة الله.' }
];
function viewLearnPrayer() {
  app.innerHTML = `<div class="page-head"><h1 class="page-title">تعليم الصلاة</h1><p class="page-sub">الوضوء والصلاة خطوة بخطوة</p></div>
    <div class="section-label">الوضوء</div>
    <div class="list">${WUDU_STEPS.map((s, i) => `
      <div class="row"><div class="step-art">${ART[WUDU_ART[i]] || ''}</div><div class="row-main"><div class="row-title">${i + 1}. ${esc(s.t)}</div><div class="row-sub">${esc(s.d)}</div></div></div>`).join('')}</div>
    <div class="section-label">الصلاة</div>
    <div class="list">${SALAH_STEPS.map((s, i) => `
      <div class="row"><div class="step-art">${ART[SALAH_ART[i]] || ''}</div><div class="row-main"><div class="row-title">${i + 1}. ${esc(s.t)}</div><div class="row-sub">${esc(s.d)}</div></div></div>`).join('')}</div>
    <div class="list" style="margin-top:12px">
      <button class="row" id="readSteps" style="width:100%;text-align:right"><div class="row-main"><div class="row-title">استمع للخطوات</div><div class="row-sub">قراءة صوتية للخطوات بالترتيب</div></div>${icon('i-beads','ic chev')}</button>
      <a class="row" href="#/fiqh/salah"><div class="row-main"><div class="row-title">تفصيل الصلاة من كتب الفقه</div><div class="row-sub">عمدة الفقه — كتاب الصلاة</div></div>${icon('i-back','ic chev')}</a>
    </div>
    <div class="notice">الخطوات مأخوذة من صفة الوضوء والصلاة المعروفة، وتجد تفصيلها في قسم الفقه.</div>`;
  $('#readSteps').onclick = () => speak(WUDU_STEPS.map((s, i) => `${i + 1}. ${s.t}: ${s.d}`).join('\n') + '\n\n' + SALAH_STEPS.map((s, i) => `${i + 1}. ${s.t}: ${s.d}`).join('\n'), 'تعليم الصلاة');
}
/* ---------------- settings v2 (themes, background, city) ---------------- */
const THEMES = [
  { id: 'light', name: 'أخضر وذهبي' },
  { id: 'dark', name: 'ليلي' },
  { id: 'sand', name: 'ورقي دافئ' },
  { id: 'navy', name: 'أزرق ليلي' }
];
const BGS = [
  { id: 'none', name: 'بدون خلفية', css: '' },
  { id: 'pattern', name: 'زخرفة إسلامية', css: 'pattern' },
  { id: 'gold', name: 'ذهبي فاتح', css: 'gold' },
  { id: 'green', name: 'أخضر داكن', css: 'green' },
  { id: 'blue', name: 'أزرق هادئ', css: 'blue' }
];
function applyBg() {
  const b = store.get('bg', 'none');
  document.body.setAttribute('data-bg', b);
}
async function viewSettings() {
  app.innerHTML = spinner();
  const cities = await loadJSON('cities.json');
  const bg = store.get('bg', 'none');
  app.innerHTML = `<div class="page-head"><h1 class="page-title">الإعدادات</h1></div>
    <div class="section-label">الثيم</div>
    <div class="pill-row" id="themes">${THEMES.map(t => `<button class="pill ${settings.theme === t.id ? 'active' : ''}" data-theme="${t.id}">${esc(t.name)}</button>`).join('')}</div>
    <div class="section-label">الصوت والاهتزاز</div>
    <div class="card card-pad" style="display:flex;align-items:center;justify-content:space-between">
      <div><div class="row-title">صوت العدّاد</div><div class="row-sub">نقرة مع كل تسبيحة أو ذكر</div></div>
      <button class="count-btn ${store.get('sound', true) ? 'done' : ''}" id="sndToggle">${store.get('sound', true) ? 'مفعّل' : 'مغلق'}</button>
    </div>
    <div class="section-label">خلفية التطبيق</div>
    <div class="pill-row" id="bgs">${BGS.map(b => `<button class="pill ${bg === b.id ? 'active' : ''}" data-bg="${b.id}">${esc(b.name)}</button>`).join('')}</div>
    <div class="section-label">حجم خط القرآن</div>
    <div class="card card-pad" style="display:flex;align-items:center;justify-content:space-between">
      <button class="count-btn" id="fsMinus">−</button>
      <span style="font-size:15px">${settings.qfs}px</span>
      <button class="count-btn" id="fsPlus">+</button>
    </div>
    <div class="section-label">الموقع ومواقيت الصلاة</div>
    <div class="card card-pad">
      <div class="row" style="box-shadow:none;border:none;padding:0 0 10px">
        <div class="row-main"><div class="row-title">الموقع الحالي</div><div class="row-sub">${esc(locLabel())} (${locNow().lat.toFixed(3)}, ${locNow().lon.toFixed(3)})</div></div>
        <button class="count-btn" id="locBtn">${icon('i-pin')} GPS</button>
      </div>
      <label class="row-sub" style="display:block;margin:8px 0 6px">طريقة الحساب</label>
      <select id="methodSel" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-family:inherit;font-size:14px">
        ${METHODS.map(m => `<option value="${m.id}" ${m.id === settings.method ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
      </select>
    </div>
    <div class="section-label">اختيار المدينة</div>
    <div class="search">${icon('i-search')}<input id="cityq" type="search" placeholder="ابحث في مدن ليبيا والعالم" autocomplete="off"></div>
    <div class="list" id="cityList"></div>
    <div class="section-label">البيانات</div>
    <div class="list"><button class="row" id="clearBtn" style="width:100%;text-align:right"><div class="row-main"><div class="row-title">مسح البيانات المحفوظة</div><div class="row-sub">الموضع والعدادات والمواقيت المخزنة</div></div></button></div>`;

  $('#sndToggle').onclick = () => { const v = !store.get('sound', true); store.set('sound', v); beep(600, .06); viewSettings(); };
  $('#themes').onclick = e => { const b = e.target.closest('.pill'); if (!b) return; settings.theme = b.dataset.theme; store.set('theme', settings.theme); applyTheme(); viewSettings(); };
  $('#bgs').onclick = e => { const b = e.target.closest('.pill'); if (!b) return; store.set('bg', b.dataset.bg); applyBg(); viewSettings(); };
  $('#fsPlus').onclick = () => { settings.qfs = Math.min(40, settings.qfs + 2); store.set('qfs', settings.qfs); applyQfs(); viewSettings(); };
  $('#fsMinus').onclick = () => { settings.qfs = Math.max(18, settings.qfs - 2); store.set('qfs', settings.qfs); applyQfs(); viewSettings(); };
  $('#methodSel').onchange = e => { settings.method = +e.target.value; store.set('method', settings.method); toast('تم تحديث طريقة الحساب'); };
  $('#locBtn').onclick = () => {
    if (!navigator.geolocation) { toast('الجهاز لا يدعم تحديد الموقع'); return; }
    toast('جارٍ تحديد الموقع…');
    navigator.geolocation.getCurrentPosition(pos => {
      settings.loc = { lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'موقعي الحالي' };
      store.set('loc', settings.loc);
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&accept-language=ar`)
        .then(r => r.json()).then(j => {
          const a = j.address || {};
          const nm = a.city || a.town || a.village || a.state || 'موقعي الحالي';
          settings.loc.name = nm; store.set('loc', settings.loc); viewSettings();
        }).catch(() => viewSettings());
      toast('تم تحديد الموقع');
    }, () => toast('تعذّر تحديد الموقع — اختر المدينة يدويًا'), { timeout: 10000, maximumAge: 600000 });
  };
  const drawCities = (q) => {
    const t = (q || '').trim();
    const ly = cities.ly.filter(c => !t || c.n.includes(t) || (c.en || '').toLowerCase().includes(t.toLowerCase())).slice(0, 25);
    const w = t ? cities.world.filter(c => c.n.includes(t) || (c.en || '').toLowerCase().includes(t.toLowerCase())).slice(0, 15) : [];
    $('#cityList').innerHTML = (ly.length ? `<div class="section-label" style="margin-top:0">ليبيا</div>` : '') + ly.map(c => cityRow(c, 'ليبيا')).join('') + (w.length ? `<div class="section-label">العالم</div>` + w.map(c => cityRow(c, c.c)).join('') : '');
    app.querySelectorAll('[data-city]').forEach(b => b.addEventListener('click', () => {
      const c = JSON.parse(b.dataset.city);
      settings.loc = { lat: c.lat, lon: c.lon, name: c.n };
      store.set('loc', settings.loc);
      toast('تم اختيار ' + c.n);
      viewSettings();
    }));
  };
  const cityRow = (c, country) => `<button class="row" data-city='${esc(JSON.stringify({ n: c.n, lat: c.lat, lon: c.lon }))}' style="width:100%;text-align:right">
      <div class="row-main"><div class="row-title">${esc(c.n)}</div><div class="row-sub">${esc(country)}</div></div>
      <span class="chip">اختيار</span></button>`;
  drawCities('');
  $('#cityq').addEventListener('input', e => drawCities(e.target.value));
  $('#clearBtn').onclick = () => {
    Object.keys(localStorage).filter(k => k.startsWith('alhalim:') && !['alhalim:theme', 'alhalim:qfs', 'alhalim:method', 'alhalim:loc', 'alhalim:bg'].includes(k)).forEach(k => localStorage.removeItem(k));
    toast('تم مسح البيانات المحفوظة');
  };
}

/* ---------------- illustrations ---------------- */
const ART = {
  niyyah: '<svg viewBox="0 0 100 100"><circle cx="50" cy="34" r="16"/><path d="M50 50v28M34 64h32"/><path d="M38 24c4-6 20-6 24 0" stroke-dasharray="4 4"/></svg>',
  hands: '<svg viewBox="0 0 100 100"><path d="M30 62c0-12 4-26 8-30 3-3 6 0 6 5v-8c0-5 6-5 6 0v10c0-5 6-5 6 0v10c0-5 6-4 6 1v12c0 12-8 20-16 20s-16-8-16-20z"/><path d="M26 30c3 6 3 12 0 18M74 30c-3 6-3 12 0 18" stroke-dasharray="3 4"/></svg>',
  mouth: '<svg viewBox="0 0 100 100"><circle cx="50" cy="46" r="20"/><path d="M38 52c6 8 18 8 24 0"/><path d="M50 26v-8"/></svg>',
  nose: '<svg viewBox="0 0 100 100"><path d="M50 24c0 18 6 28 10 34-6 4-16 4-22 0 6-8 12-18 12-34z"/><circle cx="50" cy="64" r="3"/></svg>',
  face: '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="48" rx="20" ry="24"/><path d="M30 44h-6M76 44h-6M42 44h.1M58 44h.1M44 58c4 4 8 4 12 0"/></svg>',
  arms: '<svg viewBox="0 0 100 100"><path d="M46 26v44M54 26v44"/><circle cx="30" cy="34" r="7"/><circle cx="70" cy="34" r="7"/><path d="M46 26h8M46 70h8"/></svg>',
  head: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="22"/><path d="M34 40c8-8 24-8 32 0" /><path d="M28 56c14 10 30 10 44 0"/></svg>',
  ears: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20"/><path d="M28 44c-6 2-6 12 0 14M72 44c6 2 6 12 0 14"/></svg>',
  feet: '<svg viewBox="0 0 100 100"><path d="M34 30c6 0 8 8 8 18s-2 22-8 22-8-12-8-22 2-18 8-18z"/><path d="M66 30c6 0 8 8 8 18s-2 22-8 22-8-12-8-22 2-18 8-18z"/><path d="M30 72h8M62 72h8"/></svg>',
  stand: '<svg viewBox="0 0 100 100"><circle cx="50" cy="20" r="8"/><path d="M50 28v34M50 40l-14 8M50 40l14 8M50 62l-10 26M50 62l10 26"/></svg>',
  ruku: '<svg viewBox="0 0 100 100"><circle cx="30" cy="42" r="8"/><path d="M36 46h30M66 46l10 18M66 46l6 22M44 50l-6 30"/><path d="M22 76h56" stroke-dasharray="3 4"/></svg>',
  sujud: '<svg viewBox="0 0 100 100"><circle cx="28" cy="66" r="8"/><path d="M36 70h34M70 70l8-10M44 70l-4 14"/><path d="M20 86h64" stroke-dasharray="3 4"/></svg>',
  sit: '<svg viewBox="0 0 100 100"><circle cx="36" cy="34" r="8"/><path d="M36 42v18M36 60h22M58 60l6-18M40 60l-8 20M62 60l10 20"/><path d="M18 84h64" stroke-dasharray="3 4"/></svg>',
  salam: '<svg viewBox="0 0 100 100"><circle cx="50" cy="36" r="10"/><path d="M50 46v26M50 52l-14 10M50 52l14 10"/><path d="M30 22c8-8 32-8 40 0" stroke-dasharray="4 4"/></svg>',
  takbir: '<svg viewBox="0 0 100 100"><circle cx="50" cy="26" r="9"/><path d="M50 35v30M50 44l-16-8M50 44l16-8M50 65l-10 24M50 65l10 24"/></svg>'
};
const WUDU_ART = ['niyyah', 'hands', 'mouth', 'nose', 'face', 'arms', 'head', 'ears', 'feet'];
const SALAH_ART = ['takbir', 'stand', 'ruku', 'stand', 'sujud', 'sit', 'sujud', 'sit', 'salam'];

/* ---------------- global search ---------------- */
let SEARCH_INDEX = null;
function normTxt(s) {
  return String(s || '').replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').toLowerCase();
}
let SEARCH_CORE = null, SEARCH_EXT = null;
function pushIdx(idx, title, snippet, href, sec) { idx.push({ t: title, s: snippet || '', href, sec }); }
async function buildSearchCore() {
  if (SEARCH_CORE) return SEARCH_CORE;
  const idx = [];
  const [qidx, adh, dua, had, nm] = await Promise.all([
    loadJSON('q-index.json'), loadJSON('adhkar.json'), loadJSON('duas.json'), loadJSON('hadith.json'), loadJSON('names.json')
  ]);
  qidx.forEach(s => pushIdx(idx, 'سورة ' + s.name, `${s.count} آية`, `#/quran/${s.n}`, 'القرآن'));
  adh.groups.forEach(g => g.chapters.forEach(c => c.items.forEach(it => pushIdx(idx, c.title, it.t.slice(0, 160), `#/adhkar/${g.id}/${c.id}`, 'الأذكار'))));
  dua.quran.forEach((g, i) => g.items.forEach(it => pushIdx(idx, it.title, it.text.slice(0, 160), `#/duas/q/${i}`, 'الأدعية')));
  dua.hisn.forEach(g => g.chapters.forEach(c => c.items.forEach(it => pushIdx(idx, c.title, it.t.slice(0, 160), `#/duas/h/${g.id}`, 'الأدعية'))));
  had.items.forEach(h => pushIdx(idx, 'حديث ' + h.n, h.t.slice(0, 160), `#/hadith/${h.n}`, 'الأحاديث'));
  nm.forEach(n => pushIdx(idx, n.n, n.m.slice(0, 120), '#/names', 'أسماء الله'));
  SEARCH_CORE = idx.map(x => ({ ...x, n: normTxt(x.t + ' ' + x.s) }));
  return SEARCH_CORE;
}
async function buildSearchExt() {
  if (SEARCH_EXT) return SEARCH_EXT;
  const idx = [];
  try {
    const [fiqh, lib, seer, proph] = await Promise.all([
      loadJSON('fiqh.json'), loadJSON('library.json'), loadJSON('seerah.json'), loadJSON('prophets.json')
    ]);
    fiqh.groups.forEach(g => g.chapters.forEach(c => c.entries.forEach(e => pushIdx(idx, c.title, e.t.slice(0, 160), `#/fiqh/${g.id}/${c.id}`, 'الفقه'))));
    lib.books.forEach(b => b.chapters.forEach(c => c.entries.forEach(e => pushIdx(idx, c.title, e.t.slice(0, 160), `#/library/${b.id}/${c.id}`, 'المكتبة'))));
    seer.battles.forEach(b => pushIdx(idx, b.name, b.summary.slice(0, 160), `#/seerah/battle/${b.id}`, 'السيرة'));
    seer.book.parts.forEach(p2 => p2.entries.forEach(e => pushIdx(idx, p2.title, e.t.slice(0, 160), `#/seerah/book/${p2.id}`, 'السيرة')));
    proph.forEach(p2 => (p2.raw.adult || []).forEach(c => pushIdx(idx, p2.name + ' — ' + (c.titleAr || ''), (c.contentAr || '').slice(0, 160), `#/prophets/${p2.id}`, 'قصص الأنبياء')));
  } catch (e) {}
  SEARCH_EXT = idx.map(x => ({ ...x, n: normTxt(x.t + ' ' + x.s) }));
  return SEARCH_EXT;
}
async function viewSearch(term) {
  const q = term || '';
  app.innerHTML = `<div class="page-head"><h1 class="page-title">البحث</h1><p class="page-sub">بحث في كل الأقسام والكتب والأحاديث والأذكار</p></div>
    <div class="search">${icon('i-search')}<input id="gq" type="search" placeholder="اكتب كلمة أو جزءًا من آية أو حديث" value="${esc(q)}" autocomplete="off"></div>
    <div id="gres">${spinner()}</div>`;
  const input = $('#gq');
  let index = [];
  try { index = await buildSearchCore(); } catch (e) { $('#gres').innerHTML = emptyBox('تعذّر تحميل فهرس البحث'); return; }
  const run = () => {
    const t = normTxt(input.value.trim());
    const box = $('#gres');
    if (!t || t.length < 2) { box.innerHTML = emptyBox('اكتب حرفين على الأقل للبحث', 'مثال: صبر، جنة، الوضوء، العفاسي'); return; }
    const all = SEARCH_EXT ? index.concat(SEARCH_EXT) : index;
    const hits = all.filter(x => x.n.includes(t)).slice(0, 60);
    if (!hits.length) { box.innerHTML = emptyBox('لا نتائج'); return; }
    const groups = {};
    hits.forEach(h => { (groups[h.sec] = groups[h.sec] || []).push(h); });
    box.innerHTML = Object.entries(groups).map(([sec, list]) => `
      <div class="section-label">${esc(sec)} (${list.length})</div>
      <div class="list">${list.slice(0, 12).map(h => `
        <a class="row" href="${h.href}">
          <div class="row-main"><div class="row-title">${esc(h.t)}</div><div class="row-sub">${esc(h.s.slice(0, 90))}…</div></div>
          ${icon('i-back', 'ic chev')}
        </a>`).join('')}</div>`).join('');
  };
  input.addEventListener('input', run);
  buildSearchExt().then(() => { if (input.value.trim().length >= 2) run(); });
  if (q) run(); else { $('#gres').innerHTML = emptyBox('اكتب حرفين على الأقل للبحث', 'مثال: صبر، جنة، الوضوء'); }
  input.focus();
}

/* ---------------- tools hub v2 ---------------- */
function toolCard(href, ic, title, desc, badge) {
  return `<a class="tool-card" href="${href}">${badge ? `<span class="tc-badge">${badge}</span>` : ''}
    <div class="tc-ic">${icon(ic)}</div><h4>${esc(title)}</h4><p>${esc(desc)}</p></a>`;
}
function featureCard(href, ic, title, desc, label) {
  return `<a class="tool-hero" href="${href}" style="display:block">
    <span class="th-chip">${esc(label || 'مميز')}</span>
    <h3>${esc(title)}</h3><p>${esc(desc)}</p>
    <span class="hero-btn" style="background:#fff;color:#5a3320;margin-top:14px">افتح</span></a>`;
}
function viewTools() {
  app.innerHTML = `
    <div class="page-head" style="display:flex;justify-content:space-between;align-items:center">
      <div><h1 class="page-title">أدوات المسلم</h1><p class="page-sub">كل الأدوات في مكان واحد</p></div>
      <a class="icon-btn" href="#/settings">${icon('i-gear')}</a>
    </div>
    ${featureCard('#/tasmi3', 'i-quote', 'تسميع', 'اقرأ من حفظك، ويقارن التطبيق تلاوتك بالنص كلمة بكلمة.', 'مميز')}

    <div class="section-label">الصلاة والعبادات</div>
    <div class="tool-grid">
      ${toolCard('#/learn-prayer', 'i-mosque', 'كيفية الصلاة', 'الوضوء والصلاة خطوة بخطوة برسومات.')}
      ${toolCard('#/prayer/month', 'i-calendar', 'مواعيد الصلاة الشهري', 'جدول الشهر كامل، قابل للطباعة.')}
      ${toolCard('#/hajj', 'i-scroll', 'دليل الحج والعمرة', 'المناسك خطوة بخطوة من كتب الفقه.')}
      ${toolCard('#/zakat', 'i-scale', 'حاسبة الزكاة', 'مال وذهب وفضة وزروع وتجارة.')}
      ${toolCard('#/qada', 'i-books', 'قضاء رمضان', 'عدّاد الأيام التي عليك.')}
      ${toolCard('#/munaasabat', 'i-star', 'المناسبات الإسلامية', 'الأشهر الحرم والمناسبات.')}
    </div>

    <div class="section-label">الحديث والعلم</div>
    <div class="tool-grid">
      ${toolCard('#/hadith', 'i-quote', 'الأحاديث', 'الأربعون النووية بشرحها.')}
      ${toolCard('#/search', 'i-search', 'بحث في السنة', 'ابحث في الأحاديث والأذكار والأدعية.')}
      ${toolCard('#/library', 'i-books', 'المكتبة', 'التوبة وفضائل الأعمال وأقوال العلماء.')}
      ${toolCard('#/prophets', 'i-scroll', 'الموسوعات', 'قصص الأنبياء كاملة بالاستماع.')}
    </div>

    <div class="section-label">المتابعة</div>
    <div class="tool-grid">
      ${toolCard('#/habits', 'i-star', 'العادات', 'قراءتك وأذكارك في رسوم.')}
      ${toolCard('#/stats', 'i-scroll', 'الإحصائيات', 'صفحاتك وصلواتك يومًا بيوم.')}
      ${toolCard('#/khatma', 'i-quran', 'الختمة', 'اختم القرآن في المدة التي تختارها.')}
      ${toolCard('#/dua-wall', 'i-hands', 'مجتمع الدعاء', 'أدعيتك الخاصة ومشاركتها.')}
    </div>

    <div class="section-label">الأطفال</div>
    <div class="tool-grid">
      ${toolCard('#/kids', 'i-quran', 'القرآن للأطفال', 'قصار السور بالصوت والخط الكبير.')}
      ${toolCard('#/quiz', 'i-info', 'المسابقة الأسبوعية', '١٠ أسئلة كل أسبوع.')}
    </div>`;
}

/* ---------------- zakat ---------------- */
function viewZakat() {
  const z = store.get('zakat', { cash: '', gold: '', goldPrice: '', silver: '', silverPrice: '', trade: '', debts: '' });
  app.innerHTML = `<div class="page-head"><h1 class="page-title">حاسبة الزكاة</h1><p class="page-sub">زكاة المال والذهب والفضة والتجارة — ٢.٥٪</p></div>
    <div class="card card-pad">
      ${[['cash', 'النقود والمدخرات', 'المبلغ المتوفر لديك'], ['gold', 'الذهب (جرام)', 'وزن الذهب'], ['goldPrice', 'سعر جرام الذهب', 'سعر اليوم'], ['silver', 'الفضة (جرام)', 'وزن الفضة'], ['silverPrice', 'سعر جرام الفضة', 'سعر اليوم'], ['trade', 'عروض التجارة', 'قيمة البضاعة'], ['debts', 'ديون عليك', 'تُخصم من المال']].map(([k, t, p]) => `
        <div style="margin-bottom:12px">
          <label class="row-sub" style="display:block;margin-bottom:4px">${esc(t)} — ${esc(p)}</label>
          <input class="zinput" data-k="${k}" type="number" inputmode="decimal" value="${esc(z[k] || '')}" placeholder="0" style="width:100%;padding:12px 14px;border-radius:14px;border:none;background:var(--bg-2);font-family:inherit;font-size:15px;color:var(--ink)">
        </div>`).join('')}
    </div>
    <div class="card card-pad" style="margin-top:12px;text-align:center">
      <div class="row-sub">إجمالي المال الخاضع للزكاة</div>
      <div class="big-num" id="zTotal">0</div>
      <div class="row-sub">الزكاة الواجبة (٢.٥٪)</div>
      <div class="big-num" id="zDue" style="color:var(--green)">0</div>
      <div class="notice" style="margin-top:10px">النصاب يعادل ٨٥ جرام ذهب أو ٥٩٥ جرام فضة. الحاسبة تقديرية — راجع أهل العلم لحالتك.</div>
    </div>`;
  const calc = () => {
    const v = {};
    app.querySelectorAll('.zinput').forEach(i => v[i.dataset.k] = parseFloat(i.value) || 0);
    store.set('zakat', v);
    const total = (v.cash || 0) + (v.gold || 0) * (v.goldPrice || 0) + (v.silver || 0) * (v.silverPrice || 0) + (v.trade || 0) - (v.debts || 0);
    const due = Math.max(0, total) * 0.025;
    $('#zTotal').textContent = Math.max(0, total).toLocaleString('ar-EG', { maximumFractionDigits: 2 });
    $('#zDue').textContent = due.toLocaleString('ar-EG', { maximumFractionDigits: 2 });
  };
  app.querySelectorAll('.zinput').forEach(i => i.addEventListener('input', calc));
  calc();
}

/* ---------------- qada ---------------- */
function viewQada() {
  const q = store.get('qada', { days: 0, done: 0 });
  app.innerHTML = `<div class="page-head"><h1 class="page-title">قضاء رمضان</h1><p class="page-sub">متابعة الأيام التي عليك</p></div>
    <div class="card card-pad" style="text-align:center">
      <div class="row-sub">الأيام المتبقية</div>
      <div class="big-num" id="qLeft">${Math.max(0, q.days - q.done)}</div>
      <div class="row-sub">من أصل ${q.days} يومًا · قضيت ${q.done}</div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:14px">
        <button class="count-btn" id="qMinus">− يوم</button>
        <button class="count-btn" id="qPlus">+ يوم</button>
      </div>
    </div>
    <div class="list" style="margin-top:12px"><a class="row" href="#/fiqh/sawm"><div class="row-main"><div class="row-title">أحكام الصيام</div><div class="row-sub">من كتاب عمدة الفقه</div></div>${icon('i-back','ic chev')}</a></div>`;
  const save = () => store.set('qada', q);
  $('#qPlus').onclick = () => { q.days++; q.done = Math.min(q.done, q.days); save(); viewQada(); };
  $('#qMinus').onclick = () => { q.days = Math.max(0, q.days - 1); q.done = Math.min(q.done, q.days); save(); viewQada(); };
  const card = app.querySelector('.card');
  card.addEventListener('click', e => { if (e.target.closest('button')) return; if (q.done < q.days) { q.done++; save(); viewQada(); } });
}

/* ---------------- hajj guide ---------------- */
async function viewHajj() {
  app.innerHTML = spinner();
  const d = FIQH || await loadJSON('fiqh.json');
  FIQH = d;
  const g = d.groups.find(x => x.id === 'hajj');
  const ch = g && g.chapters[0];
  if (!ch) { app.innerHTML = emptyBox('تعذّر تحميل المناسك'); return; }
  app.innerHTML = `<div class="page-head"><h1 class="page-title">دليل الحج والعمرة</h1><p class="page-sub">المناسك خطوة بخطوة — من كتاب ${esc(d.source.title)}</p></div>
    <div class="card card-pad prose">${ch.entries.map((e, i) => `<div class="entry"><span class="chip">${i + 1}</span><div style="margin-top:8px">${esc(e.t).replace(/\n/g, '<br>')}</div></div>`).join('')}</div>
    <div class="list" style="margin-top:12px">
      <button class="row" id="readHajj" style="text-align:right"><div class="row-main"><div class="row-title">استمع للمناسك</div></div>${icon('i-beads','ic chev')}</button>
    </div>`;
  $('#readHajj').onclick = () => speak(ch.entries.map(e => e.t).join('\n'), 'مناسك الحج');
}

/* ---------------- dua wall ---------------- */
function viewDuaWall() {
  const list = store.get('duaWall', []);
  app.innerHTML = `<div class="page-head"><h1 class="page-title">مجتمع الدعاء</h1><p class="page-sub">أدعيتك الخاصة — تُحفظ على جهازك</p></div>
    <div class="card card-pad">
      <textarea id="duaText" placeholder="اكتب دعاءك…" rows="3" style="width:100%;border:none;background:var(--bg-2);border-radius:14px;padding:14px;font-family:inherit;font-size:15px;color:var(--ink);resize:vertical"></textarea>
      <button class="hero-btn" id="duaAdd" style="margin-top:10px">${icon('i-plus')} أضف دعاء</button>
    </div>
    <div class="list" id="duaList" style="margin-top:12px"></div>
    <div class="notice">المشاركة عبر واتساب متاحة لكل دعاء. لتحويلها لمجتمع حقيقي بين المستخدمين تحتاج سيرفر وقاعدة بيانات — مش هنعملها من غير إذن.</div>`;
  const draw = () => {
    const l = store.get('duaWall', []);
    $('#duaList').innerHTML = l.length ? l.map((x, i) => `
      <div class="card card-pad">
        <div class="dhikr-text" style="font-size:16px">${esc(x.t)}</div>
        <div class="dhikr-foot"><span class="chip">${esc(x.d)}</span>
          <div style="display:flex;gap:6px">
            <button class="mini-btn" data-share="${i}">${icon('i-share')} واتساب</button>
            <button class="mini-btn" data-del="${i}">حذف</button>
          </div>
        </div>
      </div>`).join('') : emptyBox('لا أدعية بعد', 'اكتب أول دعاء');
    app.querySelectorAll('[data-share]').forEach(b => b.onclick = () => {
      const x = l[+b.dataset.share];
      window.open('https://wa.me/?text=' + encodeURIComponent(x.t), '_blank');
    });
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const l2 = store.get('duaWall', []); l2.splice(+b.dataset.del, 1); store.set('duaWall', l2); draw();
    });
  };
  draw();
  $('#duaAdd').onclick = () => {
    const t = $('#duaText').value.trim();
    if (!t) { toast('اكتب دعاءً أولًا'); return; }
    const l = store.get('duaWall', []);
    l.unshift({ t, d: new Date().toLocaleDateString('ar-EG') });
    store.set('duaWall', l);
    $('#duaText').value = '';
    draw(); toast('تم الحفظ');
  };
}

/* ---------------- kids ---------------- */
async function viewKids() {
  app.innerHTML = spinner();
  const idx = await loadJSON('q-index.json');
  const short = idx.slice(93);
  app.innerHTML = `<div class="page-head"><h1 class="page-title">القرآن للأطفال</h1><p class="page-sub">قصار السور — خط كبير وصوت</p></div>
    <div class="list">${short.map(s => `
      <a class="row" href="#/kids/${s.n}">
        <div class="row-badge">${s.n}</div>
        <div class="row-main"><div class="row-title">${esc(s.name)}</div><div class="row-sub">${s.count} آية</div></div>
        ${icon('i-back','ic chev')}
      </a>`).join('')}</div>`;
}
async function viewKidsSurah(n) {
  app.innerHTML = spinner();
  const data = await loadSurah(n);
  app.innerHTML = `<div class="page-head"><h1 class="page-title">${esc(data.name)}</h1><p class="page-sub">اضغط على الآية لتسمعها</p></div>
    ${data.ayahs.map(a => `
      <button class="card card-pad" data-play="${a.a}" style="width:100%;text-align:center;margin-bottom:10px;border:none">
        <div style="font-family:'Amiri Quran',serif;font-size:30px;line-height:2.2;color:var(--ink)">${esc(a.t)}</div>
        <div class="row-sub" style="margin-top:8px">${icon('i-beads')} آية ${a.a}</div>
      </button>`).join('')}`;
  app.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
    const a = +b.dataset.play;
    audio.src = `https://everyayah.com/data/Alafasy_128kbps/${pad3(n)}${pad3(a)}.mp3`;
    audio.play().catch(() => toast('تعذّر التشغيل'));
  });
}

/* boot */
render();
