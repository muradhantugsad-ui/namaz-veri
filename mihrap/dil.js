// Dil: hangi dilde açılacağı, o dilin sayfa paketi ve telefon pencerelerinin yazıları.
// Türkçede hiçbir paket okunmaz, yazılar koddaki Türkçe hâliyle kalır.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';

const HTML = require('./assets/salat-web.js');
const APP = require('./assets/dil/app.js');
// Paketler büyük: yalnız seçilen dilinki okunur
const PAKET = {
  en: () => require('./assets/dil/en.js'), id: () => require('./assets/dil/id.js'), ur: () => require('./assets/dil/ur.js'),
  bn: () => require('./assets/dil/bn.js'), ar: () => require('./assets/dil/ar.js'), fa: () => require('./assets/dil/fa.js'),
  ha: () => require('./assets/dil/ha.js'),
};
const DIPNOT = {
  en: () => require('./assets/dil/en-not.js'), id: () => require('./assets/dil/id-not.js'), ur: () => require('./assets/dil/ur-not.js'),
  bn: () => require('./assets/dil/bn-not.js'), ha: () => require('./assets/dil/ha-not.js'),
};
const BASE = 'https://salat.local/';
let cur = 'tr';

const norm = (x) => {
  let k = String(x || '').toLowerCase().split(/[-_]/)[0];
  if (k === 'in') k = 'id';
  if (k === 'az') k = 'tr';
  return k === 'tr' || PAKET[k] ? k : '';
};

// Kayıtlı seçim, yoksa: uygulamayı dil seçeneğinden önce kullanmış olan Türkçe kalır, yeni kuran telefonun dilinde açar
export async function dilOku() {
  let k = '';
  try { k = norm(await AsyncStorage.getItem('dil')); } catch (e) {}
  if (!k) {
    try { if (await AsyncStorage.getItem('wd')) k = 'tr'; } catch (e) {}
    if (!k) { try { k = norm(I18nManager.getConstants().localeIdentifier); } catch (e) {} }
    if (!k) {
      let o = {}; try { o = Intl.DateTimeFormat().resolvedOptions(); } catch (e) {}
      k = norm(o.locale) || (o.timeZone === 'Europe/Istanbul' ? 'tr' : 'en');
    }
    try { await AsyncStorage.setItem('dil', k); } catch (e) {}
  }
  cur = k;
  return k;
}
export async function dilYaz(x) {
  const k = norm(x) || 'tr';
  cur = k;
  try { await AsyncStorage.setItem('dil', k); } catch (e) {}
  return k;
}

// Koddaki Türkçe yazının seçili dildeki karşılığı
export const T = (s, ...a) => {
  const v = (APP[cur] && APP[cur][s]) || s;
  return v.replace(/\{(\d)\}/g, (m, i) => String(a[i]));
};

// Sayfa: seçilen dil ve paketi en başa yazılır, kalan her şey aynı sayfadır
export const kaynak = (k) => ({
  html: HTML.replace('<head>', () => '<head><script>window.__DIL="' + k + '";' + (PAKET[k] ? PAKET[k]() : '') + '</script>'),
  baseUrl: BASE,
});

// Meal dipnotları: sayfa isteyince yalnız o surenin notları gönderilir
let not = {};
export function dipnot(no) {
  if (!DIPNOT[cur]) return {};
  if (not.k !== cur) not = { k: cur, d: JSON.parse(DIPNOT[cur]()) };
  return not.d[no - 1] || {};
}
