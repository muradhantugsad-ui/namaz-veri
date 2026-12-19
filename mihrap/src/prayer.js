// Namaz vakitleri: önce Diyanet verisi (GitHub'daki namaz-veri deposu), yoksa kendi hesabımız.
// Bu dosya saf JavaScript'tir; depolama ve ağ dışarıdan verilir (io), böylece Node'da test edilebilir.

export const DATA_BASE = 'https://raw.githubusercontent.com/muradhantugsad-ui/namaz-veri/main/data/';

// Sıra: İmsak(Sabah), Güneş, Öğle, İkindi, Akşam, Yatsı
export const NAMES = ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
export const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

const R = Math.PI / 180;
const fix = (x) => ((x % 24) + 24) % 24;
export const tzOf = (d, lat, lon) => (lat > 35.8 && lat < 42.2 && lon > 25.6 && lon < 44.9) ? 3 : -d.getTimezoneOffset() / 60;

export const HAY = ['Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülahir', 'Cemaziyelevvel', 'Cemaziyelahir', 'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function fmt(h) {
  h = fix(h);
  let a = Math.floor(h), m = Math.round((h - a) * 60);
  if (m === 60) { a = (a + 1) % 24; m = 0; }
  return `${pad(a)}:${pad(m)}`;
}

// Diyanet'e göre düzeltilmiş astronomik hesap (yedek). Türkiye'de Diyanet'e en çok ~1-2 dk fark.
export function calcTimes(d, lat, lon) {
  const tz = tzOf(d, lat, lon);
  const jd = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) / 864e5 + 2440587.5;
  const D = jd - 2451545, g = (357.529 + 0.98560028 * D) % 360, q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(g * R) + 0.02 * Math.sin(2 * g * R)) % 360, e = 23.439 - 3.6e-7 * D;
  const RA = fix(Math.atan2(Math.cos(e * R) * Math.sin(L * R), Math.cos(L * R)) / R / 15);
  const dec = Math.asin(Math.sin(e * R) * Math.sin(L * R)) / R;
  const eqt = (((q / 15 - RA + 12) % 24) + 24) % 24 - 12, noon = 12 + tz - lon / 15 - eqt;
  const T = (a) => {
    const c = (Math.sin(a * R) - Math.sin(dec * R) * Math.sin(lat * R)) / (Math.cos(dec * R) * Math.cos(lat * R));
    return Math.acos(Math.max(-1, Math.min(1, c))) / R / 15;
  };
  const A = Math.atan(1 / (1 + Math.tan(Math.abs(lat - dec) * R))) / R;
  return [
    noon - T(-18), noon - T(-0.833) - 8 / 60, noon + 5 / 60,
    noon + T(A) + 4 / 60, noon + T(-0.833) + 7 / 60, noon + T(-17),
  ].map(fmt);
}

export function gToH(date) {
  try {
    const o = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date).map((x) => [x.type, x.value]));
    const y = +(o.relatedYear || o.year), m = +o.month, d = +o.day;
    if (y > 1300 && y < 1600 && m >= 1 && m <= 12 && d >= 1 && d <= 30) return { y, m, d };
  } catch (e) { /* Hermes'te Intl takvimi yoksa aşağıdaki hesap kullanılır */ }
  const yy = date.getFullYear(), mo = date.getMonth() + 1, dd = date.getDate();
  const a = Math.floor((14 - mo) / 12), y2 = yy + 4800 - a, m2 = mo + 12 * a - 3;
  const jdn = dd + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
  const l = jdn - 1948440 + 10632, n = Math.floor((l - 1) / 10631), l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) + Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const mm = Math.floor((24 * l3) / 709);
  return { y: 30 * n + j - 30, m: mm, d: l3 - Math.floor((709 * mm) / 24) };
}
export const hijriStr = (d) => { const h = gToH(d); return `${h.d} ${HAY[h.m - 1]} ${h.y}`; };

// ---------- Diyanet verisi ----------
const DAY = 864e5;

export async function loadPlaces(io) {
  const cached = await io.get('places');
  if (cached && cached.iller && Date.now() - (cached.at || 0) < 30 * DAY) return cached;
  try {
    const p = await io.fetchJson(`${DATA_BASE}places.json`);
    if (p && p.iller) { const v = { iller: p.iller, at: Date.now() }; await io.set('places', v); return v; }
  } catch (e) { /* internet yok */ }
  return cached && cached.iller ? cached : null;
}

// Bir ilçenin Diyanet vakitleri. Yerelde kayıtlıysa onu kullanır, eskiyse internetten yeniler.
export async function loadCity(io, id, now = new Date()) {
  const key = `dt:${id}`;
  let c = await io.get(key);
  const age = c ? Date.now() - (c.at || 0) : Infinity;
  const need = !c || !c.t || age > 3 * DAY || (!c.t[ymd(addDays(now, 3))] && age > 6 * 3600e3);
  if (need) {
    try {
      const j = await io.fetchJson(`${DATA_BASE}times/${id}.json`);
      if (j && j.t) { c = { t: j.t, at: Date.now() }; await io.set(key, c); }
    } catch (e) { /* internet yok: eldekini kullan */ }
  }
  return c && c.t ? c : null;
}

// place: { id?, lat, lon, name }  -> { times: ['HH:MM' x6], src: 'diyanet' | 'hesap' }
export async function dayTimes(io, place, date) {
  if (place.id) {
    const c = await loadCity(io, place.id, date);
    const t = c && c.t[ymd(date)];
    if (t && t.length === 6) return { times: t, src: 'diyanet' };
  }
  if (place.lat == null || place.lon == null) throw new Error('veri yok');
  return { times: calcTimes(date, place.lat, place.lon), src: 'hesap' };
}

// ---------- il / ilçe eşleştirme ----------
export const fold = (x) => String(x || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();

// geo: expo-location reverseGeocode sonucu { region, city, subregion, district }
export function matchPlace(places, geo) {
  if (!places || !geo) return null;
  const names = [geo.region, geo.city, geo.subregion].map(fold).filter(Boolean);
  const il = places.iller.find((x) => names.includes(fold(x[1])));
  if (!il) return null;
  const ilceNames = [geo.district, geo.subregion, geo.city].map(fold).filter(Boolean);
  const ilce = il[2].find((c) => ilceNames.includes(fold(c[1]))) || il[2].find((c) => fold(c[1]) === fold(il[1])) || il[2][0];
  return { id: ilce[0], name: `${il[1]} / ${ilce[1]}`, il: il[1] };
}

// ---------- Ramazan ----------
export function ramadanInfo(now = new Date()) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let first = null, last = null;
  for (let i = -35; i <= 430; i++) {
    const d = addDays(base, i), g = gToH(d);
    if (g.m === 9) { if (!first) first = d; last = d; } else if (first) break;
  }
  if (!first) return null;
  return {
    first, last, inR: base >= first && base <= last,
    days: Math.round((last - first) / DAY) + 1, toStart: Math.round((first - base) / DAY),
  };
}

// ---------- Vakit çıkmadan uyarı ----------
export const hm = (day, s) => { const [h, m] = s.split(':').map(Number); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m); };

// Beş vaktin "bitiş" anları: Sabah→Güneş, Öğle→İkindi, İkindi→Akşam, Akşam→Yatsı, Yatsı→ertesi imsak
export function windows(day, t, nextFajr) {
  return [
    { k: 'Fajr', n: 'Sabah', start: hm(day, t[0]), end: hm(day, t[1]) },
    { k: 'Dhuhr', n: 'Öğle', start: hm(day, t[2]), end: hm(day, t[3]) },
    { k: 'Asr', n: 'İkindi', start: hm(day, t[3]), end: hm(day, t[4]) },
    { k: 'Maghrib', n: 'Akşam', start: hm(day, t[4]), end: hm(day, t[5]) },
    { k: 'Isha', n: 'Yatsı', start: hm(day, t[5]), end: hm(addDays(day, 1), nextFajr) },
  ];
}

// ---------- Rapor ve rozetler ----------
// done: { 'Wed Jan 20 2027': ['Fajr', ...] }, opens: ['2027-01-20', ...]
export function stats(done, opens, now = new Date()) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const N = 400, cnt = [], fj = [];
  for (let i = 0; i < N; i++) { const a = done[addDays(base, -i).toDateString()] || []; cnt.push(a.length); fj.push(a.includes('Fajr')); }
  const total = cnt.reduce((a, b) => a + b, 0);
  let cur = 0; for (let i = cnt[0] === 5 ? 0 : 1; i < N && cnt[i] === 5; i++) cur++;
  let best = 0, run = 0; for (let i = N - 1; i >= 0; i--) { if (cnt[i] === 5) { run++; best = Math.max(best, run); } else run = 0; }
  let fbest = 0, fr = 0; for (let i = N - 1; i >= 0; i--) { if (fj[i]) { fr++; fbest = Math.max(fbest, fr); } else fr = 0; }
  const wk = cnt.slice(0, 7).reduce((a, b) => a + b, 0), pw = cnt.slice(7, 14).reduce((a, b) => a + b, 0);
  const set = new Set(opens || []);
  let ocur = 0; for (let i = 0; i < N; i++) { if (set.has(ymd(addDays(base, -i)))) ocur++; else break; }
  let obest = 0, orun = 0; for (let i = N - 1; i >= 0; i--) { if (set.has(ymd(addDays(base, -i)))) { orun++; obest = Math.max(obest, orun); } else orun = 0; }
  return { cnt, total, cur, best, fbest, wk, pw, anyFull: cnt.some((x) => x === 5), opens: set.size, ocur, obest };
}

export const BADGES = [
  ['🌱', 'İlk Adım', 'İlk namazını kaydet', (s) => s.total >= 1],
  ['✨', 'Tam Gün', 'Bir günde 5 vakit', (s) => s.anyFull],
  ['🔥', '3 Gün Seri', '3 gün üst üste 5 vakit', (s) => s.best >= 3],
  ['🌙', '7 Gün Seri', '7 gün üst üste 5 vakit', (s) => s.best >= 7],
  ['⭐', '14 Gün Seri', '14 gün üst üste 5 vakit', (s) => s.best >= 14],
  ['🏅', '30 Gün Seri', '30 gün üst üste 5 vakit', (s) => s.best >= 30],
  ['🌅', 'Sabah Güneşi', '7 gün üst üste sabah namazı', (s) => s.fbest >= 7],
  ['📿', '100 Namaz', 'Toplam 100 namaz', (s) => s.total >= 100],
  ['🕌', '500 Namaz', 'Toplam 500 namaz', (s) => s.total >= 500],
  ['👋', 'Hoş Geldin', 'Uygulamaya ilk giriş', (s) => s.opens >= 1],
  ['📅', '3 Gün Giriş', '3 gün üst üste uygulamaya gir', (s) => s.obest >= 3],
  ['🗓️', '7 Gün Giriş', '7 gün üst üste uygulamaya gir', (s) => s.obest >= 7],
  ['🏆', '30 Gün Giriş', '30 gün üst üste uygulamaya gir', (s) => s.obest >= 30],
];
