import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, FlatList, ScrollView, TouchableOpacity, ActivityIndicator,
  StyleSheet, Platform, StatusBar, Switch, Vibration, Linking, BackHandler, Modal, Animated, TextInput, ImageBackground, Share, useColorScheme, PanResponder, Easing,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as P from './src/prayer';

// Yazı tipleri: Osmanlı süslü stil. Marcellus (metin), Cinzel Decorative (başlık ve sayılar), Amiri (Arapça)
const FONTS = {
  Marcellus: require('./assets/fonts/Marcellus_400Regular.ttf'),
  Cinzel: require('./assets/fonts/CinzelDecorative_700Bold.ttf'),
  Amiri: require('./assets/fonts/Amiri_400Regular.ttf'),
  AmiriBold: require('./assets/fonts/Amiri_700Bold.ttf'),
};
// Her Text'e varsayılan olarak Marcellus verilir; stilde fontFamily varsa o geçerlidir
try {
  const TextAny = Text;
  if (TextAny && typeof TextAny.render === 'function' && !TextAny.__mihrap) {
    const origRender = TextAny.render;
    TextAny.render = function (...args) {
      const el = origRender.apply(this, args);
      return React.cloneElement(el, { style: [{ fontFamily: 'Marcellus' }, el.props.style] });
    };
    TextAny.__mihrap = true;
  }
} catch (e) {}

// Kur'an metni ve Türkçe meal uygulamanın içinde hazır gelir: assets/quran.json -> 114 sure, her ayet [arapça, meal]
const QDATA = require('./assets/quran.json');

// ---------- Ayarlar ----------
// Dört tema (web önizlemesiyle aynı): koyu (gece mavisi), açık (krem), eflatun (şafak), zümrüt
const THEMES = {
  koyu: { name: 'Koyu', bg: '#06121F', card: '#0E2030', text: '#EDF3F5', mute: '#93A9B3', ac: '#F97316', gold: '#D4AF37', ln: '#243A4B', onac: '#1A0F00', hero: '#123A44', heroHi: '#1B5560', mcard: '#0A1B2A', sb: 'light-content' },
  acik: { name: 'Açık', bg: '#FAF7F0', card: '#FFFFFF', text: '#2B2340', mute: '#6E6786', ac: '#6D28D9', gold: '#A8791A', ln: '#E6DBBF', onac: '#FFFFFF', hero: '#F3E6C4', heroHi: '#E9D49A', mcard: '#FFF8EA', sb: 'dark-content' },
  eflatun: { name: 'Eflatun', bg: '#2A0E5E', card: '#3B1C78', text: '#F6F0FF', mute: '#CDBFF0', ac: '#F97316', gold: '#F2D07A', ln: '#5A4A8A', onac: '#1A0F00', hero: '#4C1D95', heroHi: '#6D28D9', mcard: '#2A0E5E', sb: 'light-content' },
  zumrut: { name: 'Zümrüt', bg: '#04201A', card: '#0A3329', text: '#F1EBD3', mute: '#8FB5A6', ac: '#D4AF37', gold: '#E8C96A', ln: '#1E4A3F', onac: '#1A1400', hero: '#075A47', heroHi: '#0E8A6B', mcard: '#031812', sb: 'light-content' },
  kirmizi: { name: 'Kırmızı', bg: '#3A0A12', card: '#531420', text: '#FFF1E6', mute: '#E9C3B6', ac: '#E8A93C', gold: '#F2D07A', ln: '#7A2A38', onac: '#1A0F00', hero: '#6B1423', heroHi: '#9B2335', mcard: '#3A0A12', sb: 'light-content' },
  lacivert: { name: 'Lacivert', bg: '#07142E', card: '#0E2450', text: '#EEF3FF', mute: '#A9BBDD', ac: '#5AA2FF', gold: '#E8C96A', ln: '#223F76', onac: '#06142E', hero: '#0E2A5C', heroHi: '#1B4A94', mcard: '#07142E', sb: 'light-content' },
};
let C = THEMES.koyu;
const SCACHE = {};
let s, q; // tema değişince yeniden kurulur (applyTheme)
function applyTheme(name) {
  C = THEMES[name] || THEMES.koyu;
  if (!SCACHE[name]) SCACHE[name] = { s: mkS(C), q: mkQ(C) };
  s = SCACHE[name].s; q = SCACHE[name].q;
  return C;
}
const KAABA = { lat: 21.4225, lon: 39.8262 };
const MEAL = 'tr.diyanet'; // YAYINLAMADAN ÖNCE meal lisansını kontrol et
const API = 'https://api.alquran.cloud/v1';
const PRAYERS = [['Fajr', 'Sabah'], ['Sunrise', 'Güneş'], ['Dhuhr', 'Öğle'], ['Asr', 'İkindi'], ['Maghrib', 'Akşam'], ['Isha', 'Yatsı']];
const TILE_ICON = { Fajr: '🌙', Sunrise: '🌅', Dhuhr: '☀️', Asr: '🌤️', Maghrib: '🌇', Isha: '🌌' };
const HADIS = [
  ['Ameller niyetlere göredir.', 'Buhârî, Müslim'],
  ['Kolaylaştırın, zorlaştırmayın; müjdeleyin, nefret ettirmeyin.', 'Buhârî, Müslim'],
  ['Sizden biriniz, kendisi için istediğini kardeşi için de istemedikçe iman etmiş olmaz.', 'Buhârî, Müslim'],
  ['Müslüman, elinden ve dilinden diğer Müslümanların emin olduğu kimsedir.', 'Buhârî, Müslim'],
  ['Güzel söz sadakadır.', 'Buhârî, Müslim'],
  ['Temizlik imanın yarısıdır.', 'Müslim'],
];
const FIVE = PRAYERS.filter((p) => p[0] !== 'Sunrise');
const AYAH_SLOTS = { a10: 10, a14: 14, a19: 19, a21: 21 };
const NOTIF_LIST = [
  ...PRAYERS.map(([k, l]) => [k, `${l} vakti`]),
  ['sahur', 'Sahur (Ramazan)'], ['iftar', 'İftar (Ramazan)'], ['warn', 'Vakit çıkmadan uyarı'], ['a10', 'Ayet 10:00'], ['a14', 'Ayet 14:00'],
  ['a19', 'Ayet 19:00'], ['a21', 'Ayet 21:00'], ['sound', 'Bildirim sesi'],
];
const DEFAULT_PREFS = { ...Object.fromEntries(NOTIF_LIST.map(([k]) => [k, true])), warnMin: 30 };
const DUAS = [
  ['Yemekten sonra', 'Elhamdülillâhillezî et‘amenâ ve sekânâ ve cealenâ müslimîn.', 'Bizi yediren, içiren ve Müslümanlardan kılan Allah’a hamd olsun.'],
  ['Eve veya evden çıkarken', 'Bismillâhi tevekkeltü alallâh, lâ havle ve lâ kuvvete illâ billâh.', 'Allah’ın adıyla, Allah’a güvenerek çıktım. Güç ve kuvvet ancak Allah’tandır.'],
  ['Uyurken', 'Allâhümme bismike emûtü ve ahyâ.', 'Allah’ım, Senin adınla ölür (uyur) ve dirilirim (uyanırım).'],
];

const backHandlers = [];
const PLAY_ID = 'com.yourname.namaz'; // yayınlarken kendi paket adınla değiştir
const IOS_ID = '0000000000'; // App Store uygulama numaran

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

// ---------- Yardımcılar ----------
const load = async (k, d) => { try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const save = (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});
function usePersist(key, def) {
  const [v, setV] = useState(def);
  const [ready, setReady] = useState(false);
  useEffect(() => { load(key, def).then((x) => { setV(x); setReady(true); }); }, []);
  return [v, (n) => { setV(n); save(key, n); }, ready];
}
const dmy = (d) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
const atTime = (day, hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m); };

// Depolama ve ağ: src/prayer.js bunları buradan alır
const io = {
  get: async (k) => load(`p:${k}`, null),
  set: async (k, v) => { await save(`p:${k}`, v); },
  fetchJson: async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); },
};
const toObj = (a) => ({ Fajr: a[0], Imsak: a[0], Sunrise: a[1], Dhuhr: a[2], Asr: a[3], Maghrib: a[4], Isha: a[5] });
// place: { id?, lat, lon, name }. Önce Diyanet verisi, yoksa kendi hesabımız.
async function getTimes(place, day) {
  const r = await P.dayTimes(io, place, day);
  return { times: toObj(r.times), arr: r.times, src: r.src, ramadan: P.gToH(day).m === 9 };
}
async function randomAyah() {
  for (let k = 0; k < 20; k++) {
    const si = Math.floor(Math.random() * 114);
    const sure = QDATA[si];
    const ai = Math.floor(Math.random() * sure.length);
    const [ar, tr] = sure[ai];
    if (tr.length <= 220) return `${tr}\n— ${SM[si].n} suresi, ${ai + 1}. ayet`;
  }
  return 'Allah sabredenlerle beraberdir. — Bakara suresi, 153. ayet';
}
function qiblaBearing(lat, lon) {
  const r = Math.PI / 180, p1 = lat * r, p2 = KAABA.lat * r, dl = (KAABA.lon - lon) * r;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}

// Önümüzdeki 3 günün bildirimlerini kurar (iOS 64 bildirim sınırı)
async function scheduleAll(place, prefs) {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Namaz', importance: Notifications.AndroidImportance.HIGH });
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = new Date();
  const done = await load('done', {});
  const warnMin = prefs.warnMin == null ? 30 : prefs.warnMin;
  const jobs = [];
  for (let d = 0; d < 3; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const cur = await getTimes(place, day);
    const nxt = await getTimes(place, P.addDays(day, 1));
    const { times, ramadan } = cur;
    PRAYERS.forEach(([k, label]) => {
      if (prefs[k]) jobs.push({ title: k === 'Sunrise' ? 'Güneş doğdu' : `${label} vakti girdi`, body: k === 'Sunrise' ? 'Sabah namazı vakti çıktı.' : `${label} namazı vakti girdi.`, date: atTime(day, times[k]) });
    });
    // Vakit çıkmadan uyarı: kılınmış namazlar için kurulmaz
    if (prefs.warn !== false && warnMin > 0) {
      const doneToday = done[day.toDateString()] || [];
      P.windows(day, cur.arr, nxt.arr[0]).forEach((w) => {
        if (doneToday.includes(w.k)) return;
        jobs.push({
          id: `warn-${P.ymd(day)}-${w.k}`, title: `${w.n} vaktinin çıkmasına ${warnMin} dk kaldı`,
          body: 'Namazını kılmayı unutma. Kıldıysan uygulamada “Kıldım”a bas.', date: new Date(w.end.getTime() - warnMin * 60000),
        });
      });
    }
    if (ramadan && prefs.sahur) jobs.push({ title: 'Sahur vakti', body: 'İmsaka 45 dakika kaldı.', date: new Date(atTime(day, times.Imsak).getTime() - 45 * 60000) });
    if (ramadan && prefs.iftar) jobs.push({ title: 'İftar vakti', body: 'Akşam ezanı vakti girdi. Orucunu açabilirsin. Allah kabul etsin.', date: atTime(day, times.Maghrib) });
    for (const [k, h] of Object.entries(AYAH_SLOTS)) {
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 0);
      if (prefs[k] && date > now) { try { jobs.push({ title: 'Günün ayeti', body: await randomAyah(), date }); } catch (e) {} }
    }
  }
  for (const j of jobs) {
    if (j.date > now) {
      await Notifications.scheduleNotificationAsync({
        ...(j.id ? { identifier: j.id } : {}),
        content: { title: j.title, body: j.body, sound: prefs.sound ? 'default' : false },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: j.date, channelId: 'default' },
      });
    }
  }
  return true;
}
// "Kıldım" denince o vaktin uyarısını iptal et
const cancelWarn = (k) => Notifications.cancelScheduledNotificationAsync(`warn-${P.ymd(new Date())}-${k}`).catch(() => {});

// ---------- Ortak bileşenler ----------
const Center = ({ children }) => <View style={s.center}>{children}</View>;
const Title = ({ children }) => <Text style={s.h1}>{children}</Text>;

function useDailyAyah() {
  const h = new Date().getHours();
  const slot = h >= 21 ? 3 : h >= 19 ? 2 : h >= 14 ? 1 : 0;
  const day = Math.floor(Date.now() / 864e5);
  for (let k = 0; k < 400; k++) {
    const idx = (day * 4 + slot + k * 7919) % 6236;
    let n = idx;
    for (let si = 0; si < 114; si++) {
      if (n < QDATA[si].length) {
        const [ar, tr] = QDATA[si][n];
        if (ar.length <= 150 && tr.length <= 220) return { ar, tr, ref: `${SM[si].n} ${n + 1}` };
        break;
      }
      n -= QDATA[si].length;
    }
  }
  return null;
}
const AyahFooter = ({ a }) => !a ? null : (
  <View style={s.foot}>
    <Text style={s.mute}>Günün ayeti · {a.ref}</Text>
    <Text style={s.arSmall} numberOfLines={3}>{a.ar}</Text>
    <Text style={s.mealSmall} numberOfLines={4}>{a.tr}</Text>
  </View>
);

// ---------- Sayfalar ----------
// ---------- Animasyonlar ----------
// Yumuşak belirme + hafif yukarı kayma. delay ile sıralı (kademeli) giriş yapılır.
function FadeIn({ delay = 0, y = 14, dur = 420, style, children }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: dur, delay, useNativeDriver: true }).start(); }, []);
  return (
    <Animated.View style={[{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}
// Dokununca hafifçe küçülüp geri yaylanan düğme
function Press({ onPress, style, children, disabled }) {
  const sc = useRef(new Animated.Value(1)).current;
  const to = (v) => Animated.spring(sc, { toValue: v, speed: 40, bounciness: 8, useNativeDriver: true }).start();
  return (
    <TouchableOpacity activeOpacity={0.9} disabled={disabled} onPress={onPress} onPressIn={() => to(0.95)} onPressOut={() => to(1)}>
      <Animated.View style={[style, { transform: [{ scale: sc }] }]}>{children}</Animated.View>
    </TouchableOpacity>
  );
}
// Sürekli çok hafif nefes alan kart (geri sayım için)
function Breathe({ style, children }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 2600, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0, duration: 2600, useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, []);
  return <Animated.View style={[style, { transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }) }] }]}>{children}</Animated.View>;
}
// Açı değişince en kısa yoldan yumuşak dönüş (359° → 1° geçişinde geri dönmez)
function useSmoothAngle(target) {
  const abs = useRef(target);
  const v = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    const d = ((target - (abs.current % 360) + 540) % 360) - 180;
    abs.current += d;
    Animated.timing(v, { toValue: abs.current, duration: 220, useNativeDriver: true }).start();
  }, [target]);
  return v.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] });
}
// Çubuk büyüme animasyonu (rapor grafiği)
function GrowBar({ h, delay, style }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 600, delay, useNativeDriver: false }).start(); }, [h]);
  return <Animated.View style={[style, { height: a.interpolate({ inputRange: [0, 1], outputRange: [4, h] }) }]} />;
}
// Açılan rozet yaylanarak belirir
function PopIn({ delay = 0, style, children }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(a, { toValue: 1, delay, friction: 5, tension: 90, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>{children}</Animated.View>;
}

const HEROES = [require('./assets/hero1.jpg'), require('./assets/hero2.jpg'), require('./assets/hero3.jpg'), require('./assets/hero4.jpg')];
function Hero() {
  const [i, setI] = useState(0);
  const fades = useRef(HEROES.map((_, k) => new Animated.Value(k === 0 ? 1 : 0))).current;
  const zoom = useRef(HEROES.map(() => new Animated.Value(1))).current;
  const tmr = useRef(null);
  const auto = () => { clearInterval(tmr.current); tmr.current = setInterval(() => setI((x) => (x + 1) % HEROES.length), 7000); };
  useEffect(() => { auto(); return () => clearInterval(tmr.current); }, []);
  useEffect(() => {
    Animated.parallel(fades.map((f, k) => Animated.timing(f, { toValue: k === i ? 1 : 0, duration: 1200, useNativeDriver: true }))).start();
    zoom[i].setValue(1);
    Animated.timing(zoom[i], { toValue: 1.13, duration: 9000, easing: Easing.linear, useNativeDriver: true }).start();
  }, [i]);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) { setI((x) => (x + (g.dx < 0 ? 1 : -1) + HEROES.length) % HEROES.length); auto(); } },
  })).current;
  return (
    <View style={s.heroImg} {...pan.panHandlers}>
      {HEROES.map((src, k) => <Animated.Image key={k} source={src} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: fades[k], transform: [{ scale: zoom[k] }] }]} />)}
      <View style={s.heroShade} />
      <Text style={s.heroTitle}>Salât</Text>
      <View style={s.heroDots}>{HEROES.map((_, k) => <View key={k} style={[s.heroDot, k === i && s.heroDotOn]} />)}</View>
    </View>
  );
}

const two = (n) => String(n).padStart(2, '0');
const dur = (ms) => { const x = Math.max(0, Math.floor(ms / 1000)); return `${two(Math.floor(x / 3600))}:${two(Math.floor((x % 3600) / 60))}:${two(x % 60)}`; };
function useNow(ms = 1000) {
  const [n, setN] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setN(new Date()), ms); return () => clearInterval(i); }, [ms]);
  return n;
}

function Vakitler({ info, ayah, place, prefs, goTo }) {
  const now = useNow(1000);
  const [done, setDone, ready] = usePersist('done', {});
  if (!place) {
    return (
      <Center>
        <Text style={s.h1}>Konum seçilmedi</Text>
        <Text style={s.note}>Vakitleri görmek için konum izni ver ya da il ve ilçeni seç.</Text>
        <TouchableOpacity style={[s.chip, s.chipOn, { marginTop: 16 }]} onPress={() => goTo('daha', 'konum')}><Text style={[s.chipT, { color: C.onac }]}>İl / ilçe seç</Text></TouchableOpacity>
      </Center>
    );
  }
  if (!info) return <Center><ActivityIndicator color={C.ac} /></Center>;
  const { times, arr, tomorrow } = info;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = PRAYERS.find(([k]) => atTime(now, times[k]) > now);
  const nextAt = next ? atTime(now, times[next[0]]) : P.hm(P.addDays(day, 1), tomorrow[0]);
  const nextName = next ? next[1] : 'Sabah (İmsak)';
  // Ramazan
  const ram = P.ramadanInfo(now);
  let ramCard = null;
  if (ram && ram.inR) {
    const f = atTime(now, times.Fajr), mg = atTime(now, times.Maghrib);
    const lbl = now < f ? ['İmsağa kalan', f] : now < mg ? ['İftara kalan', mg] : ['Yarınki imsağa kalan', P.hm(P.addDays(day, 1), tomorrow[0])];
    const gun = Math.round((day - ram.first) / 864e5) + 1;
    ramCard = [`Ramazan · ${gun}. gün`, lbl[0], dur(lbl[1] - now)];
  } else if (ram && ram.toStart > 0 && ram.toStart <= 45) {
    ramCard = ['Ramazan yaklaşıyor', `${ram.first.getDate()} ${['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'][ram.first.getMonth()]} ${ram.first.getFullYear()} civarı`, `${ram.toStart} gün`];
  }
  // Vakit çıkmadan uyarı
  let warn = null;
  const wm = prefs.warnMin == null ? 30 : prefs.warnMin;
  if (prefs.warn !== false && wm > 0 && ready) {
    const sets = [[day, arr, tomorrow[0]]];
    for (const [d0, a, nf] of sets) {
      for (const w of P.windows(d0, a, nf)) {
        const left = (w.end - now) / 60000;
        if (now >= w.start && left > 0 && left <= wm && !(done[w.start.toDateString()] || []).includes(w.k)) warn = { ...w, left: Math.ceil(left) };
      }
    }
  }
  const doneToday = (done[day.toDateString()] || []);
  const dueList = FIVE.filter(([k]) => atTime(now, times[k]) <= now && !doneToday.includes(k));
  const markDone = (k, dayDate) => { const key = dayDate.toDateString(); setDone({ ...done, [key]: [...(done[key] || []), k] }); cancelWarn(k); };
  return (
    <ScrollView>
      <Hero />
      <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <FadeIn delay={80}><View style={s.ayahCard}><AyahFooter a={ayah} /></View></FadeIn>
        <View style={s.topLine}>
          <TouchableOpacity onPress={() => goTo('daha', 'konum')}><Text style={s.place}>📍 {place.name}</Text></TouchableOpacity>
          <Text style={s.mute}>{P.hijriStr(now)}</Text>
        </View>
        {warn && (
          <FadeIn y={-14}><View style={s.warn}>
            <Text style={s.warnT}>{warn.n} vaktinin çıkmasına {warn.left} dk kaldı</Text>
            <TouchableOpacity style={[s.chip, s.chipOn, { marginRight: 0, marginBottom: 0 }]} onPress={() => markDone(warn.k, warn.start)}><Text style={[s.chipT, { color: C.onac }]}>Kıldım</Text></TouchableOpacity>
          </View></FadeIn>
        )}
        <FadeIn delay={200}>
          <Breathe style={s.hero}>
            <Text style={s.heroT}>{nextName} vaktine kalan</Text>
            <Text style={s.big}>{dur(nextAt - now)}</Text>
            <Text style={s.mute}>{two(nextAt.getHours())}:{two(nextAt.getMinutes())}</Text>
          </Breathe>
        </FadeIn>
        {ramCard && (
          <TouchableOpacity style={s.ram} onPress={() => goTo('daha', 'ramazan', 'vakit')}>
            <View><Text style={s.ramS}>{ramCard[0]}</Text><Text style={s.ramS}>{ramCard[1]}</Text></View>
            <Text style={s.ramN}>{ramCard[2]}</Text>
          </TouchableOpacity>
        )}
        <FadeIn delay={300} y={10}>
          <View style={s.glass}>
            <View style={s.glassHead}>
              <Text style={s.glassT}>NAMAZ VAKİTLERİ</Text>
              <Text style={s.mute}>{info.src === 'diyanet' ? 'Diyanet' : 'Hesap'}</Text>
            </View>
            <View style={s.tiles}>
              {PRAYERS.map(([k, l]) => {
                const on = next && next[0] === k;
                return (
                  <View key={k} style={[s.tile, on && { borderColor: C.gold, borderWidth: 2 }]}>
                    <Text style={{ fontSize: 22 }}>{TILE_ICON[k]}</Text>
                    <Text style={[s.tileN, on && { color: C.gold }]}>{l}</Text>
                    <Text style={s.tileT}>{times[k]}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </FadeIn>
        <FadeIn delay={380} y={10}>
          <View style={s.duaRow}>
            <TouchableOpacity style={s.duaBtn} onPress={() => goTo('daha', 'dua', 'vakit')}><Text style={s.duaT}>🤲  Günün Duası</Text></TouchableOpacity>
            <TouchableOpacity style={s.duaBtn} onPress={() => goTo('daha', 'hadis', 'vakit')}><Text style={s.duaT}>📜  Günün Hadisi</Text></TouchableOpacity>
          </View>
        </FadeIn>
        <FadeIn delay={440} y={10}>
          <View style={s.glass}>
            <View style={s.glassHead}>
              <Text style={s.glassT}>NAMAZLARIM</Text>
              <TouchableOpacity onPress={() => goTo('takip')}><Text style={s.place}>Tümü ›</Text></TouchableOpacity>
            </View>
            <View style={s.barBg}><View style={[s.barFill, { width: `${Math.min(100, (doneToday.length / 5) * 100)}%` }]} /></View>
            <Text style={s.mute}>Bugün {doneToday.length}/5 namaz</Text>
            <View style={{ height: 8 }} />
            {dueList.map(([k, l]) => <VanishRow key={k} label={l} onDone={() => markDone(k, day)} />)}
            {!dueList.length && <Text style={s.note}>{doneToday.length === 5 ? 'Bugünkü namazlarını tamamladın. Allah kabul etsin 🤲' : 'Vakti gelen namaz burada görünür.'}</Text>}
          </View>
        </FadeIn>
        <Text style={[s.note, { fontSize: 12 }]}>{info.src === 'diyanet' ? 'Kaynak: Diyanet İşleri Başkanlığı' : 'Kaynak: yaklaşık hesap (Diyanet verisi indirilemedi)'}</Text>
      </View>
    </ScrollView>
  );
}

// Keşfet: bütün özelliklerin kısayolları
function Kesfet({ goTo }) {
  const items = [
    ['🧭', 'Kıble', 'Yönünü bul', () => goTo('kible')],
    ['✅', 'Namazlarım', 'Kıldım takibi', () => goTo('takip')],
    ['📿', 'Zikirmatik', '33 · serbest', () => goTo('daha', 'zikir', 'kesfet')],
    ['🤲', 'Dualar', 'Günlük dualar', () => goTo('daha', 'dua', 'kesfet')],
    ['🌙', 'Ramazan', 'İmsakiye', () => goTo('daha', 'ramazan', 'kesfet')],
    ['📊', 'Rapor ve rozet', 'Haftalık özet', () => goTo('daha', 'rapor', 'kesfet')],
    ['🕌', 'Camiler', 'Yakındakiler', () => goTo('daha', 'cami', 'kesfet')],
    ['📍', 'Konum', 'İl / ilçe', () => goTo('daha', 'konum', 'kesfet')],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <Title>Keşfet</Title>
      <View style={s.grid}>
        {items.map(([e, n, d, f], i) => (
          <FadeIn key={n} delay={i * 60} style={{ width: '48%' }}>
            <Press onPress={f} style={[s.badge, { width: '100%' }]}>
              <Text style={{ fontSize: 32 }}>{e}</Text>
              <Text style={[s.rowL, { marginTop: 4 }]}>{n}</Text>
              <Text style={[s.mute, { fontSize: 12 }]}>{d}</Text>
            </Press>
          </FadeIn>
        ))}
      </View>
    </ScrollView>
  );
}

function VanishRow({ label, onDone }) {
  const a = useRef(new Animated.Value(1)).current;
  const go = () => {
    Vibration.vibrate(20);
    Animated.timing(a, { toValue: 0, duration: 800, useNativeDriver: true }).start(() => onDone());
  };
  return (
    <Animated.View style={{ opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] }}>
      <View style={s.row}>
        <Text style={s.rowL}>{label}</Text>
        <TouchableOpacity style={[s.chip, s.chipOn, { marginRight: 0, marginBottom: 0 }]} onPress={go}>
          <Text style={[s.chipT, { color: C.onac }]}>Kıldım</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

function Takip() {
  const [done, setDone] = usePersist('done', {});
  const [kaza, setKaza] = usePersist('kaza', {});
  const today = new Date().toDateString();
  const d = done[today] || [];
  const toggle = (k) => { if (!d.includes(k)) cancelWarn(k); setDone({ ...done, [today]: d.includes(k) ? d.filter((x) => x !== k) : [...d, k] }); };
  let week = 0;
  for (let i = 0; i < 7; i++) week += (done[new Date(Date.now() - i * 864e5).toDateString()] || []).length;
  const bump = (k, n) => setKaza({ ...kaza, [k]: Math.max(0, (kaza[k] || 0) + n) });
  return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <Title>Namazlarım</Title>
      <View style={s.barBg}><View style={[s.barFill, { width: `${d.length * 20}%` }]} /></View>
      <Text style={s.mute}>Bugün {d.length}/5 · Son 7 gün {week}/35</Text>
      <View style={{ height: 12 }} />
      {FIVE.filter(([k]) => !d.includes(k)).map(([k, l]) => (
        <VanishRow key={k} label={l} onDone={() => toggle(k)} />
      ))}
      {d.length === 5 && <Text style={s.note}>Bugünkü namazlarını tamamladın. Allah kabul etsin 🤲</Text>}
      <Text style={[s.h1, { marginTop: 24 }]}>Kaza namazı sayacı</Text>
      {FIVE.map(([k, l]) => (
        <View key={k} style={s.row}>
          <Text style={s.rowL}>{l}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity style={s.pm} onPress={() => bump(k, -1)}><Text style={s.pmT}>−</Text></TouchableOpacity>
            <Text style={[s.rowR, { minWidth: 44, textAlign: 'center' }]}>{kaza[k] || 0}</Text>
            <TouchableOpacity style={s.pm} onPress={() => bump(k, 1)}><Text style={s.pmT}>+</Text></TouchableOpacity>
          </View>
        </View>
      ))}
      <View style={[s.row, { marginTop: 16 }]}>
        <Text style={s.rowL}>Top 10 listesi</Text><Text style={s.mute}>Sunucu bağlanınca açılır</Text>
      </View>
    </ScrollView>
  );
}

function Kible({ coords }) {
  const [heading, setHeading] = useState(null);
  useEffect(() => {
    let sub;
    Location.watchHeadingAsync((h) => setHeading(h.trueHeading >= 0 ? h.trueHeading : h.magHeading)).then((x) => (sub = x));
    return () => sub && sub.remove();
  }, []);
  const qb = coords ? qiblaBearing(coords.latitude, coords.longitude) : 0;
  const rot = heading == null ? qb : (qb - heading + 360) % 360;
  const spin = useSmoothAngle(rot);
  const ok = heading != null && (rot < 6 || rot > 354);
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(glow, { toValue: ok ? 1 : 0, duration: 350, useNativeDriver: true }).start(); }, [ok]);
  if (!coords) return <Center><ActivityIndicator color={C.ac} /></Center>;
  return (
    <Center>
      <View style={[s.dial, ok && { borderColor: C.ac }]}>
        <Animated.View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: C.ac, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.04] }) }] }} />
        <Animated.View style={{ alignItems: 'center', transform: [{ rotate: spin }] }}>
          <Text style={{ fontSize: 30 }}>🕋</Text>
          <Text style={[s.arrow, { color: ok ? C.ac : C.gold }]}>▲</Text>
          <View style={[s.shaft, { backgroundColor: ok ? C.ac : C.gold }]} />
        </Animated.View>
      </View>
      <Text style={s.h1}>{ok ? 'Kıbledesin' : 'Oku yukarı getir'}</Text>
      <Text style={s.note}>Kıble: {Math.round(qb)}°. Telefonu düz tut, 8 çizerek pusulayı kalibre et.</Text>
    </Center>
  );
}

// ---------- Kur'an: 114 sure (uygulamanın içinde) ----------
const BANNER_URI = 'data:image/png;base64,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';
const SM = `1|Fâtiha|7|m|1|الفاتحة
2|Bakara|286|d|1|البقرة
3|Âl-i İmrân|200|d|3|آل عمران
4|Nisâ|176|d|4|النساء
5|Mâide|120|d|6|المائدة
6|En'âm|165|m|7|الأنعام
7|A'râf|206|m|8|الأعراف
8|Enfâl|75|d|9|الأنفال
9|Tevbe|129|d|10|التوبة
10|Yûnus|109|m|11|يونس
11|Hûd|123|m|11|هود
12|Yûsuf|111|m|12|يوسف
13|Ra'd|43|d|13|الرعد
14|İbrâhîm|52|m|13|إبراهيم
15|Hicr|99|m|14|الحجر
16|Nahl|128|m|14|النحل
17|İsrâ|111|m|15|الإسراء
18|Kehf|110|m|15|الكهف
19|Meryem|98|m|16|مريم
20|Tâhâ|135|m|16|طه
21|Enbiyâ|112|m|17|الأنبياء
22|Hac|78|d|17|الحج
23|Mü'minûn|118|m|18|المؤمنون
24|Nûr|64|d|18|النور
25|Furkân|77|m|18|الفرقان
26|Şuarâ|227|m|19|الشعراء
27|Neml|93|m|19|النمل
28|Kasas|88|m|20|القصص
29|Ankebût|69|m|20|العنكبوت
30|Rûm|60|m|21|الروم
31|Lokmân|34|m|21|لقمان
32|Secde|30|m|21|السجدة
33|Ahzâb|73|d|21|الأحزاب
34|Sebe'|54|m|22|سبأ
35|Fâtır|45|m|22|فاطر
36|Yâsîn|83|m|22|يس
37|Sâffât|182|m|23|الصافات
38|Sâd|88|m|23|ص
39|Zümer|75|m|23|الزمر
40|Mü'min|85|m|24|غافر
41|Fussilet|54|m|24|فصلت
42|Şûrâ|53|m|25|الشورى
43|Zuhruf|89|m|25|الزخرف
44|Duhân|59|m|25|الدخان
45|Câsiye|37|m|25|الجاثية
46|Ahkaf|35|m|26|الأحقاف
47|Muhammed|38|d|26|محمد
48|Feth|29|d|26|الفتح
49|Hucurât|18|d|26|الحجرات
50|Kaf|45|m|26|ق
51|Zâriyât|60|m|26|الذاريات
52|Tûr|49|m|27|الطور
53|Necm|62|m|27|النجم
54|Kamer|55|m|27|القمر
55|Rahmân|78|d|27|الرحمن
56|Vâkıa|96|m|27|الواقعة
57|Hadîd|29|d|27|الحديد
58|Mücâdele|22|d|28|المجادلة
59|Haşr|24|d|28|الحشر
60|Mümtehine|13|d|28|الممتحنة
61|Saff|14|d|28|الصف
62|Cum'a|11|d|28|الجمعة
63|Münâfikûn|11|d|28|المنافقون
64|Teğâbün|18|d|28|التغابن
65|Talâk|12|d|28|الطلاق
66|Tahrîm|12|d|28|التحريم
67|Mülk|30|m|29|الملك
68|Kalem|52|m|29|القلم
69|Hâkka|52|m|29|الحاقة
70|Meâric|44|m|29|المعارج
71|Nûh|28|m|29|نوح
72|Cin|28|m|29|الجن
73|Müzzemmil|20|m|29|المزمل
74|Müddessir|56|m|29|المدثر
75|Kıyâme|40|m|29|القيامة
76|İnsân|31|d|29|الإنسان
77|Mürselât|50|m|29|المرسلات
78|Nebe'|40|m|30|النبأ
79|Nâziât|46|m|30|النازعات
80|Abese|42|m|30|عبس
81|Tekvîr|29|m|30|التكوير
82|İnfitâr|19|m|30|الانفطار
83|Mutaffifîn|36|m|30|المطففين
84|İnşikak|25|m|30|الانشقاق
85|Bürûc|22|m|30|البروج
86|Târık|17|m|30|الطارق
87|A'lâ|19|m|30|الأعلى
88|Ğâşiye|26|m|30|الغاشية
89|Fecr|30|m|30|الفجر
90|Beled|20|m|30|البلد
91|Şems|15|m|30|الشمس
92|Leyl|21|m|30|الليل
93|Duhâ|11|m|30|الضحى
94|İnşirâh|8|m|30|الشرح
95|Tîn|8|m|30|التين
96|Alak|19|m|30|العلق
97|Kadir|5|m|30|القدر
98|Beyyine|8|d|30|البينة
99|Zilzâl|8|d|30|الزلزلة
100|Âdiyât|11|m|30|العاديات
101|Kâria|11|m|30|القارعة
102|Tekâsür|8|m|30|التكاثر
103|Asr|3|m|30|العصر
104|Hümeze|9|m|30|الهمزة
105|Fîl|5|m|30|الفيل
106|Kureyş|4|m|30|قريش
107|Mâûn|7|m|30|الماعون
108|Kevser|3|m|30|الكوثر
109|Kâfirûn|6|m|30|الكافرون
110|Nasr|3|d|30|النصر
111|Tebbet|5|m|30|المسد
112|İhlâs|4|m|30|الإخلاص
113|Felak|5|m|30|الفلق
114|Nâs|6|m|30|الناس`.split('\n').map((l) => {
  const a = l.split('|');
  return { no: +a[0], n: a[1], c: +a[2], t: a[3] === 'm' ? 'Mekki' : 'Medeni', j: +a[4], ar: a[5] };
});
const NAMAZ = new Set([1, 93, 94, 95, 96, 97, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
const fold = (x) => x.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const normAr = (x) => x.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
const arNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// Sure uygulamanın içinden okunur; internet gerekmez.
async function getSurah(no) {
  return QDATA[no - 1] || null;
}

const mkQ = (C) => StyleSheet.create({
  input: { backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, borderRadius: 12, color: C.text, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  chip: { borderColor: C.ln, borderWidth: 1, backgroundColor: C.card, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14, marginRight: 8 },
  chipOn: { backgroundColor: C.ac, borderColor: C.ac },
  chipT: { color: C.text },
  li: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, borderRadius: 14, padding: 10, marginHorizontal: 16, marginBottom: 6 },
  ln: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.heroHi, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  lnT: { color: C.gold, fontWeight: '700' },
  lt: { color: C.text, fontSize: 17, fontWeight: '600' },
  la: { color: '#E8C96A', fontSize: 22, fontWeight: '700' },
  top: { backgroundColor: '#5E4A27', paddingHorizontal: 12, paddingVertical: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  topT: { color: '#FBF3DC', fontWeight: '700', fontSize: 16 },
  tb: { backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12, marginLeft: 6, marginTop: 6 },
  tbOn: { backgroundColor: '#FBF3DC' },
  banner: { width: '100%', aspectRatio: 596 / 114, alignItems: 'center', justifyContent: 'center' },
  bannerT: { color: '#FFF3CF', fontSize: 34, fontWeight: '700', textShadowColor: '#3a2f12', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 },
  meta: { color: '#7a6a45', textAlign: 'center', marginVertical: 8 },
  bsm: { color: '#1B2A22', fontSize: 28, textAlign: 'center', marginBottom: 8 },
  ay: { paddingHorizontal: 18, paddingVertical: 12, borderBottomColor: '#e2d3a5', borderBottomWidth: 1 },
  ayHi: { backgroundColor: 'rgba(201,162,74,0.3)' },
  ar: { color: '#1B2A22', textAlign: 'right', writingDirection: 'rtl' },
  no: { color: '#8a6a1f' },
  ml: { color: '#4F3E1F', marginTop: 6 },
  star: { position: 'absolute', left: 6, top: 4, color: '#B8923A' },
  card: { backgroundColor: '#fff', borderColor: '#b8923a', borderWidth: 3, borderRadius: 8, padding: 18, margin: 20 },
  pAr: { color: '#1F4E8C', fontSize: 28, textAlign: 'center', writingDirection: 'rtl', lineHeight: 52 },
  pMl: { color: '#1B2A22', fontSize: 18, marginTop: 8, lineHeight: 26 },
});
const QChip = ({ on, label, onPress }) => (
  <TouchableOpacity style={[q.chip, on && q.chipOn]} onPress={onPress}>
    <Text style={[q.chipT, on && { color: C.onac }]}>{label}</Text>
  </TouchableOpacity>
);

function Kuran() {
  const [open, setOpen] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [juz, setJuz] = useState('all');
  const [jn, setJn] = useState('');
  const [ja, setJa] = useState('');
  const [jmsg, setJmsg] = useState('');
  const [mode, setMode] = useState('both');
  const [size, setSize] = usePersist('qsize', 26);
  const [bm, setBm] = usePersist('qbm', {});
  const [pop, setPop] = useState(null);
  const [hi, setHi] = useState(null);
  const listRef = useRef(null);
  const target = useRef(1);
  const curNo = useRef(0);

  useEffect(() => {
    if (open === null) return;
    const h = () => { setOpen(null); return true; };
    backHandlers.push(h);
    return () => { const i = backHandlers.indexOf(h); if (i >= 0) backHandlers.splice(i, 1); };
  }, [open]);

  useEffect(() => {
    if (!data || target.current <= 1) return;
    const i = Math.min(target.current - 1, data.length - 1);
    target.current = 1;
    setHi(i);
    const t1 = setTimeout(() => { try { listRef.current && listRef.current.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); } catch (e) {} }, 350);
    const t2 = setTimeout(() => setHi(null), 3000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [data]);

  const openSurah = async (no, ay = 1) => {
    curNo.current = no;
    target.current = ay;
    setOpen(no); setData(null); setErr(false); setHi(null); setPop(null);
    const v = await getSurah(no);
    if (curNo.current !== no) return;
    if (!v) { setErr(true); return; }
    setData(v);
  };

  const jump = () => {
    const no = +jn; const ay = +ja || 1;
    if (!(no >= 1 && no <= 114)) { setJmsg('Sure no 1 ile 114 arasında olmalı.'); return; }
    if (ay < 1 || ay > SM[no - 1].c) { setJmsg(`${SM[no - 1].n} suresinde 1 ile ${SM[no - 1].c} arasında ayet var.`); return; }
    setJmsg('');
    openSurah(no, ay);
  };

  // ---- Sure listesi ----
  if (open === null) {
    const qf = fold(query.trim());
    const f = SM.filter((S) => {
      const cm = cat === 'all' || (cat === 'mekki' && S.t === 'Mekki') || (cat === 'medeni' && S.t === 'Medeni') || (cat === 'namaz' && NAMAZ.has(S.no)) || (cat === 'uzun' && S.c >= 100);
      return cm && (juz === 'all' || juz === S.j) && (!qf || String(S.no).includes(qf) || fold(S.n).includes(qf));
    });
    const marks = Object.keys(bm);
    return (
      <FlatList
        data={f}
        keyExtractor={(x) => String(x.no)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={(
          <View style={{ padding: 16 }}>
            <TextInput style={q.input} value={query} onChangeText={setQuery} placeholder="Sure adı veya no ara…" placeholderTextColor={C.mute} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {[['all', 'Tümü'], ['mekki', 'Mekki'], ['medeni', 'Medeni'], ['namaz', 'Namaz sureleri'], ['uzun', 'Uzun sureler']].map(([k, l]) => (
                <QChip key={k} on={cat === k} label={l} onPress={() => setCat(k)} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              <QChip on={juz === 'all'} label="Tüm cüzler" onPress={() => setJuz('all')} />
              {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
                <QChip key={j} on={juz === j} label={`${j}. cüz`} onPress={() => setJuz(j)} />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <TextInput style={[q.input, { flex: 1, marginRight: 8 }]} value={jn} onChangeText={setJn} keyboardType="number-pad" placeholder="Sure no" placeholderTextColor={C.mute} />
              <TextInput style={[q.input, { flex: 1, marginRight: 8 }]} value={ja} onChangeText={setJa} keyboardType="number-pad" placeholder="Ayet no" placeholderTextColor={C.mute} />
              <TouchableOpacity style={[q.chip, q.chipOn, { marginRight: 0, justifyContent: 'center' }]} onPress={jump}><Text style={[q.chipT, { color: C.onac }]}>Git</Text></TouchableOpacity>
            </View>
            {!!jmsg && <Text style={s.note}>{jmsg}</Text>}
            {marks.length > 0 && (
              <View style={{ marginTop: 10 }}>
                <Text style={s.h1}>Yer imlerim</Text>
                {marks.map((k) => {
                  const [n, ay] = k.split(':').map(Number);
                  return (
                    <TouchableOpacity key={k} style={[s.row, { marginBottom: 6 }]} onPress={() => openSurah(n, ay)}>
                      <Text style={s.rowL}>★ {SM[n - 1].n} · {ay}. ayet</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}
        renderItem={({ item: S }) => (
          <TouchableOpacity style={q.li} onPress={() => openSurah(S.no)}>
            <View style={q.ln}><Text style={q.lnT}>{S.no}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={q.lt}>{S.n}</Text>
              <Text style={s.mute}>{S.c} ayet · {S.t} · {S.j}. cüz</Text>
            </View>
            <Text style={q.la}>{S.ar}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={s.note}>Sonuç yok.</Text>}
        ListFooterComponent={<Text style={[s.note, { fontSize: 12, padding: 16 }]}>Kaynaklar: Arapça metin, Noble Qur’an Encyclopedia. Türkçe meal, Diyanet İşleri Başkanlığı (Tanzil.net). Veri: quran-json, CC BY-SA 4.0.</Text>}
      />
    );
  }

  // ---- Okuma ekranı ----
  const S = SM[open - 1];
  const header = (
    <View>
      <ImageBackground source={{ uri: BANNER_URI }} style={q.banner} resizeMode="stretch">
        <Text style={q.bannerT}>{S.ar}</Text>
      </ImageBackground>
      <Text style={q.meta}>{S.c} ayet · {S.t} · {S.j}. cüz</Text>
      {open !== 1 && open !== 9 && <Text style={q.bsm}>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</Text>}
    </View>
  );
  const sel = pop !== null && data ? data[pop] : null;
  const key = `${open}:${(pop || 0) + 1}`;
  return (
    <View style={{ flex: 1, backgroundColor: '#FBF3DC' }}>
      <View style={q.top}>
        <View style={q.topRow}>
          <TouchableOpacity onPress={() => setOpen(null)}><Text style={q.topT}>‹ Sureler</Text></TouchableOpacity>
          <Text style={q.topT}>{S.n} Suresi</Text>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity style={q.tb} onPress={() => setSize(Math.max(20, size - 2))}><Text style={q.topT}>A−</Text></TouchableOpacity>
            <TouchableOpacity style={q.tb} onPress={() => setSize(Math.min(48, size + 2))}><Text style={q.topT}>A+</Text></TouchableOpacity>
          </View>
        </View>
        <View style={q.topRow}>
          <View style={{ flexDirection: 'row' }}>
            {[['both', 'Arapça + Meal'], ['ar', 'Arapça'], ['meal', 'Meal']].map(([k, l]) => (
              <TouchableOpacity key={k} style={[q.tb, mode === k && q.tbOn, { marginLeft: 0, marginRight: 6 }]} onPress={() => setMode(k)}>
                <Text style={[q.topT, mode === k && { color: '#4F3E1F' }]}>{l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity style={[q.tb, open <= 1 && { opacity: 0.35 }]} disabled={open <= 1} onPress={() => openSurah(open - 1)}><Text style={q.topT}>‹</Text></TouchableOpacity>
            <TouchableOpacity style={[q.tb, open >= 114 && { opacity: 0.35 }]} disabled={open >= 114} onPress={() => openSurah(open + 1)}><Text style={q.topT}>›</Text></TouchableOpacity>
          </View>
        </View>
      </View>
      {data ? (
        <FlatList
          ref={listRef}
          data={data}
          keyExtractor={(_, i) => String(i)}
          ListHeaderComponent={header}
          initialNumToRender={20}
          onScrollToIndexFailed={(info) => {
            listRef.current && listRef.current.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
            setTimeout(() => { try { listRef.current && listRef.current.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 }); } catch (e) {} }, 500);
          }}
          renderItem={({ item, index }) => (
            <TouchableOpacity activeOpacity={0.8} onPress={() => setPop(index)} style={[q.ay, hi === index && q.ayHi]}>
              {!!bm[`${open}:${index + 1}`] && <Text style={q.star}>★</Text>}
              {mode !== 'meal' && (
                <Text style={[q.ar, { fontSize: size, lineHeight: size * 1.9 }]}>{item[0]} <Text style={[q.no, { fontSize: size * 0.7 }]}>﴿{arNum(index + 1)}﴾</Text></Text>
              )}
              {mode !== 'ar' && (
                <Text style={[q.ml, { fontSize: Math.round(size * 0.65), lineHeight: Math.round(size * 0.65 * 1.5) }]}>{index + 1}. {item[1]}</Text>
              )}
            </TouchableOpacity>
          )}
        />
      ) : err ? (
        <Center><Text style={[s.note, { color: '#4F3E1F' }]}>Sure alınamadı. İnternet bağlantını kontrol edip tekrar dene.</Text>
          <TouchableOpacity style={[q.chip, q.chipOn, { marginTop: 12, marginRight: 0 }]} onPress={() => openSurah(open, target.current)}><Text style={[q.chipT, { color: C.onac }]}>Tekrar dene</Text></TouchableOpacity></Center>
      ) : (
        <Center><ActivityIndicator color="#4F3E1F" /></Center>
      )}
      <Modal visible={sel !== null} transparent animationType="fade" onRequestClose={() => setPop(null)}>
        <TouchableOpacity activeOpacity={1} style={s.mBg} onPress={() => setPop(null)}>
          <View style={q.card} onStartShouldSetResponder={() => true}>
            {sel && (<>
              <Text style={q.pAr}>{sel[0]}</Text>
              <Text style={q.pMl}>{(pop || 0) + 1}. {sel[1]}</Text>
              <View style={{ flexDirection: 'row', marginTop: 14 }}>
                <TouchableOpacity style={[q.chip, { flex: 1, alignItems: 'center', backgroundColor: '#efe0b6', borderColor: '#d9c48a' }]} onPress={() => { const n = { ...bm }; if (n[key]) delete n[key]; else n[key] = 1; setBm(n); }}>
                  <Text style={{ color: '#4F3E1F', fontWeight: '700' }}>{bm[key] ? '★ Yer imini kaldır' : '☆ Yer imi ekle'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[q.chip, { flex: 1, alignItems: 'center', backgroundColor: '#4F3E1F', borderColor: '#4F3E1F', marginRight: 0 }]} onPress={() => setPop(null)}>
                  <Text style={{ color: '#FBF3DC', fontWeight: '700' }}>Kapat</Text>
                </TouchableOpacity>
              </View>
            </>)}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function Ramazan({ place }) {
  const [rows, setRows] = useState(null);
  const ram = P.ramadanInfo(new Date());
  useEffect(() => {
    if (!ram || !place) return;
    let on = true;
    (async () => {
      try {
        const out = [];
        for (let i = 0; i < ram.days; i++) {
          const d = P.addDays(ram.first, i);
          const r = await getTimes(place, d);
          out.push([i + 1, d, r.arr]);
        }
        if (on) setRows(out);
      } catch (e) { if (on) setRows([]); }
    })();
    return () => { on = false; };
  }, [place && place.id, place && place.lat]);
  if (!ram) return <Text style={s.note}>Ramazan tarihi hesaplanamadı.</Text>;
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  return (
    <View>
      <Title>Ramazan Modu</Title>
      <View style={s.card}>
        <Text style={s.rowL}>Başlangıç: {ram.first.getDate()} {AY[ram.first.getMonth()]} {ram.first.getFullYear()}</Text>
        <Text style={s.mute}>Bitiş: {ram.last.getDate()} {AY[ram.last.getMonth()]} · {ram.days} gün{ram.toStart > 0 ? ` · ${ram.toStart} gün kaldı` : ''}</Text>
        <Text style={[s.mute, { marginTop: 6, fontSize: 12 }]}>Başlangıç Diyanet takvimine göre 1 gün farklı olabilir.</Text>
      </View>
      <Text style={s.h1}>İmsakiye · {place ? place.name : ''}</Text>
      {!rows ? <ActivityIndicator color={C.ac} /> : rows.length === 0 ? <Text style={s.note}>Vakitler alınamadı. İnternete bağlanıp tekrar aç.</Text> : (
        <View style={s.tbl}>
          <View style={s.tr}>{['Gün', 'Tarih', 'İmsak', 'Güneş', 'Öğle', 'İkindi', 'İftar', 'Yatsı'].map((h) => <Text key={h} style={[s.td, s.th]}>{h}</Text>)}</View>
          {rows.map(([n, d, a]) => (
            <View key={n} style={[s.tr, P.ymd(d) === P.ymd(new Date()) && { backgroundColor: C.heroHi }]}>
              <Text style={s.td}>{n}</Text>
              <Text style={s.td}>{d.getDate()} {AY[d.getMonth()]} {GUN[d.getDay()]}</Text>
              {a.map((x, k) => <Text key={k} style={[s.td, (k === 0 || k === 4) && { color: C.gold, fontWeight: '700' }]}>{x}</Text>)}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function Rapor() {
  const [done, , dr] = usePersist('done', {});
  const [opens, , or] = usePersist('acilis', []);
  if (!dr || !or) return <ActivityIndicator color={C.ac} />;
  const st = P.stats(done, opens);
  const today = new Date();
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const goals = [3, 7, 14, 30].filter((g) => g > st.cur);
  const diff = st.wk - st.pw;
  const share = () => Share.share({ message: `Salât haftalık raporum: son 7 günde ${st.wk}/35 namaz, ${st.cur} gün seri. Allah kabul etsin 🤲` }).catch(() => {});
  return (
    <View>
      <Title>Haftalık Rapor</Title>
      <View style={s.card}>
        <Text style={s.rowL}>Son 7 gün · {st.wk}/35 namaz (%{Math.round((st.wk / 35) * 100)}){diff ? ` · geçen haftaya göre ${diff > 0 ? '+' : ''}${diff}` : ''}</Text>
        <View style={s.bars}>
          {[6, 5, 4, 3, 2, 1, 0].map((i) => {
            const c = st.cnt[i];
            return (
              <View key={i} style={s.barCol}>
                <Text style={s.mute}>{c}</Text>
                <GrowBar h={c * 14 + 4} delay={(6 - i) * 70} style={[s.bar2, { opacity: c ? 1 : 0.35 }]} />
                <Text style={[s.mute, { fontSize: 11 }]}>{i === 0 ? 'Bugün' : GUN[P.addDays(today, -i).getDay()]}</Text>
              </View>
            );
          })}
        </View>
      </View>
      <View style={s.grid}>
        {[[st.wk + ' / 35', 'bu hafta'], [st.cur, 'gün seri'], [st.best, 'en uzun seri'], [st.total, 'toplam namaz']].map(([n, l]) => (
          <View key={l} style={s.stat}><Text style={s.statN}>{n}</Text><Text style={s.mute}>{l}</Text></View>
        ))}
      </View>
      <Text style={s.note}>
        {st.ocur > 1 ? `Uygulamaya ${st.ocur} gündür giriş yapıyorsun. ` : ''}
        {goals.length ? `${st.cur} gün serindesin. ${goals[0]} gün serisine ${goals[0] - st.cur} gün kaldı.` : 'Harika! 30 gün serisini geçtin. Allah kabul etsin.'}
      </Text>
      <TouchableOpacity style={[s.chip, s.chipOn, { alignSelf: 'center', marginTop: 10 }]} onPress={share}><Text style={[s.chipT, { color: C.onac }]}>Raporu paylaş</Text></TouchableOpacity>
      <Text style={[s.h1, { marginTop: 18 }]}>Rozetler</Text>
      <View style={s.grid}>
        {P.BADGES.map(([e, n, d, f], i) => {
          const ok = f(st);
          const inner = (
            <View style={[s.badge, { width: '100%' }, ok ? { borderColor: C.gold } : { opacity: 0.45 }]}>
              <Text style={{ fontSize: 30 }}>{ok ? e : '🔒'}</Text>
              <Text style={s.rowL}>{n}</Text>
              <Text style={[s.mute, { fontSize: 11, textAlign: 'center' }]}>{d}</Text>
            </View>
          );
          return ok ? <PopIn key={n} delay={i * 60} style={{ width: '48%' }}>{inner}</PopIn> : <FadeIn key={n} delay={i * 40} style={{ width: '48%' }}>{inner}</FadeIn>;
        })}
      </View>
    </View>
  );
}

function Konum({ place, setPlace, coords, auto }) {
  const [places, setPlaces] = useState(undefined);
  const [il, setIl] = useState(null);
  const [q2, setQ2] = useState('');
  useEffect(() => { P.loadPlaces(io).then(setPlaces); }, []);
  useEffect(() => {
    if (il === null) return;
    const h = () => { setIl(null); return true; };
    backHandlers.push(h);
    return () => { const i = backHandlers.indexOf(h); if (i >= 0) backHandlers.splice(i, 1); };
  }, [il]);
  if (places === undefined) return <ActivityIndicator color={C.ac} />;
  if (!places) return <Text style={s.note}>İl listesi indirilemedi. İnternete bağlanıp tekrar aç.</Text>;
  const f = P.fold(q2);
  return (
    <View>
      <Title>Konum</Title>
      <View style={s.card}>
        <Text style={s.mute}>Şu an</Text>
        <Text style={s.rowL}>{place ? place.name : 'Seçilmedi'}</Text>
        <Text style={[s.mute, { fontSize: 12 }]}>{place && place.manual ? 'Elle seçildi' : 'Otomatik (konumundan)'}</Text>
      </View>
      <TouchableOpacity style={[s.chip, s.chipOn, { alignSelf: 'flex-start' }]} onPress={auto}><Text style={[s.chipT, { color: C.onac }]}>📍 Konumumu kullan</Text></TouchableOpacity>
      <Text style={[s.h1, { marginTop: 8 }]}>{il ? `${il[1]} · ilçe seç` : 'İl seç'}</Text>
      {il && <TouchableOpacity onPress={() => setIl(null)}><Text style={[s.mute, { marginBottom: 8 }]}>‹ İllere dön</Text></TouchableOpacity>}
      <TextInput style={q.input} value={q2} onChangeText={setQ2} placeholder={il ? 'İlçe ara…' : 'İl ara…'} placeholderTextColor={C.mute} />
      <View style={{ height: 8 }} />
      {(il ? il[2] : places.iller).filter((x) => !f || P.fold(x[1]).includes(f)).map((x) => (
        <TouchableOpacity key={x[0]} style={s.row} onPress={() => {
          if (!il) { setIl(x); setQ2(''); return; }
          setPlace({ id: x[0], name: `${il[1]} / ${x[1]}`, manual: true });
          setIl(null); setQ2('');
        }}>
          <Text style={s.rowL}>{x[1]}</Text><Text style={s.mute}>{il ? '' : `${x[2].length} ilçe ›`}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Daha({ prefs, setPrefs, notifOk, coords, place, setPlace, sub, setSub, autoLoc, tema, setTema }) {
  const camiUrl = coords
    ? `https://www.google.com/maps/search/cami/@${coords.latitude},${coords.longitude},15z`
    : 'https://www.google.com/maps/search/cami';
  const [n, setN, ready] = usePersist('zikir', 0);
  const [hedef, setHedef] = usePersist('hedef', 33);
  const zs = useRef(new Animated.Value(1)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const tap = () => {
    Vibration.vibrate(n + 1 === hedef ? 300 : 15);
    setN(n + 1);
    Animated.sequence([Animated.timing(zs, { toValue: 0.93, duration: 70, useNativeDriver: true }), Animated.spring(zs, { toValue: 1, friction: 4, useNativeDriver: true })]).start();
    ring.setValue(0);
    Animated.timing(ring, { toValue: 1, duration: n + 1 === hedef ? 900 : 550, useNativeDriver: true }).start();
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 20 }}>
      <View style={s.tools}>
        {[['bildirim', 'Bildirim'], ['tema', 'Tema'], ['konum', 'Konum'], ['ramazan', 'Ramazan'], ['rapor', 'Rapor ve rozet'], ['zikir', 'Zikirmatik'], ['dua', 'Dualar'], ['hadis', 'Hadisler'], ['cami', 'Camiler']].map(([k, l]) => (
          <TouchableOpacity key={k} style={[s.chip, sub === k && s.chipOn]} onPress={() => setSub(k)}>
            <Text style={[s.chipT, sub === k && { color: C.onac }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {sub === 'bildirim' && (<>
        {!notifOk && <Text style={s.note}>Bildirim izni yok. Telefon ayarlarından izin ver.</Text>}
        {NOTIF_LIST.map(([k, l]) => (
          <View key={k} style={s.row}>
            <Text style={s.rowL}>{l}</Text>
            <Switch value={prefs[k] !== false} onValueChange={(v) => setPrefs({ ...prefs, [k]: v })} trackColor={{ true: C.ac }} thumbColor={C.gold} />
          </View>
        ))}
        <Text style={[s.mute, { marginTop: 10, marginBottom: 6 }]}>Vakit çıkmadan kaç dakika önce uyarılsın?</Text>
        <View style={s.tools}>
          {[15, 30, 45, 60].map((m) => (
            <TouchableOpacity key={m} style={[s.chip, (prefs.warnMin == null ? 30 : prefs.warnMin) === m && s.chipOn]} onPress={() => setPrefs({ ...prefs, warnMin: m })}>
              <Text style={[s.chipT, (prefs.warnMin == null ? 30 : prefs.warnMin) === m && { color: C.onac }]}>{m} dk</Text>
            </TouchableOpacity>
          ))}
        </View>
      </>)}
      {sub === 'tema' && (
        <View>
          <Title>Tema seçimi</Title>
          {[['otomatik', 'Otomatik', 'Telefonun açık/koyu ayarına uyar'], ['acik', 'Açık', 'Krem ve altın'], ['koyu', 'Koyu', 'Gece mavisi'], ['eflatun', 'Eflatun', 'Şafak moru'], ['zumrut', 'Zümrüt', 'Yeşil ve altın'], ['kirmizi', 'Kırmızı', 'Bordo ve altın'], ['lacivert', 'Lacivert', 'Derin gece mavisi']].map(([k, n, d]) => (
            <TouchableOpacity key={k} style={[s.row, tema === k && { borderColor: C.ac, borderWidth: 2 }]} onPress={() => setTema(k)}>
              <View><Text style={s.rowL}>{n}</Text><Text style={s.mute}>{d}</Text></View>
              {k !== 'otomatik' && <View style={{ flexDirection: 'row' }}>{[THEMES[k].bg, THEMES[k].card, THEMES[k].ac, THEMES[k].gold].map((c, x) => <View key={x} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c, marginLeft: 4, borderWidth: 1, borderColor: C.ln }} />)}</View>}
            </TouchableOpacity>
          ))}
        </View>
      )}
      {sub === 'konum' && <Konum place={place} setPlace={setPlace} coords={coords} auto={autoLoc} />}
      {sub === 'ramazan' && <Ramazan place={place} />}
      {sub === 'rapor' && <Rapor />}
      {sub === 'zikir' && ready && (
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 260, height: 260, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 230, height: 230, borderRadius: 115, borderWidth: 3, borderColor: C.gold, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) }] }} />
            <Animated.View style={{ transform: [{ scale: zs }] }}>
              <TouchableOpacity style={s.zikir} onPress={tap} activeOpacity={0.85}>
                <Text style={s.zikirN}>{n}</Text><Text style={s.mute}>Hedef {hedef}</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          <View style={[s.tools, { marginTop: 16 }]}>
            {[33, 99, 100].map((h) => (
              <TouchableOpacity key={h} style={[s.chip, hedef === h && s.chipOn]} onPress={() => setHedef(h)}>
                <Text style={[s.chipT, hedef === h && { color: C.onac }]}>{h}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={s.chip} onPress={() => setN(0)}><Text style={s.chipT}>Sıfırla</Text></TouchableOpacity>
          </View>
        </View>
      )}
      {sub === 'cami' && (
        <View style={{ alignItems: 'center', paddingTop: 20 }}>
          <Text style={s.note}>Konumuna yakın camileri Google Haritalar'da göster.</Text>
          <TouchableOpacity style={[s.chip, s.chipOn, { marginTop: 16, paddingVertical: 14, paddingHorizontal: 24 }]} onPress={() => Linking.openURL(camiUrl)}>
            <Text style={[s.chipT, { color: C.onac }]}>🕌 Yakındaki camiler</Text>
          </TouchableOpacity>
        </View>
      )}
      {sub === 'hadis' && HADIS.map(([h, k], i) => {
        const bugun = i === Math.floor(Date.now() / 864e5) % HADIS.length;
        return (
          <View key={h} style={[s.card, bugun && { borderColor: C.gold, borderWidth: 2 }]}>
            {bugun && <Text style={s.mute}>Günün hadisi</Text>}
            <Text style={[s.rowL, { marginTop: 4 }]}>{h}</Text>
            <Text style={s.meal}>{k}</Text>
          </View>
        );
      })}
      {sub === 'dua' && DUAS.map(([t, tr, m]) => (
        <View key={t} style={s.card}>
          <Text style={s.rowR}>{t}</Text>
          <Text style={[s.rowL, { marginTop: 6 }]}>{tr}</Text>
          <Text style={s.meal}>{m}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function ReviewPrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    load('rev', null).then((r) => {
      if (!r || (r.state === 'later' && Date.now() - r.t > 3 * 864e5)) setShow(true);
    });
  }, []);
  const close = (state) => { save('rev', { state, t: Date.now() }); setShow(false); };
  const rate = () => {
    close('done');
    const url = Platform.OS === 'ios'
      ? `itms-apps://itunes.apple.com/app/id${IOS_ID}?action=write-review`
      : `market://details?id=${PLAY_ID}`;
    Linking.openURL(url).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PLAY_ID}`));
  };
  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={() => close('later')}>
      <View style={s.mBg}>
        <View style={s.mCard}>
          <Text style={s.stars}>★★★★★</Text>
          <Text style={s.mH}>Sevgili din kardeşim,</Text>
          <Text style={s.mP}>Bu uygulamayı, namazını vaktinde kılman, kıblene yönelmen ve Kur’an’la bağını güçlendirmen için hazırladık. Seninle büyüdükçe daha çok kardeşimize ulaşabiliriz.</Text>
          <Text style={s.mP}>Uygulamamızı geliştirebilmemiz ve görünür kılabilmen için senin yorumuna ihtiyacımız var. Google Play’de bize 5 yıldız verip birkaç güzel söz yazarsan çok seviniriz. Allah razı olsun.</Text>
          <TouchableOpacity style={[s.chip, s.chipOn, { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 14, marginRight: 0 }]} onPress={rate}>
            <Text style={[s.chipT, { color: C.onac }]}>⭐ 5 yıldız ver ve yorum yaz</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => close('later')} style={{ padding: 12 }}><Text style={s.mute}>Daha sonra</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ---------- Uygulama ----------
function AppInner() {
  const [fontsOk, fontErr] = useFonts(FONTS);
  const [tab, setTab] = useState('vakit');
  const [dahaSub, setDahaSub] = useState('bildirim');
  const [dahaFrom, setDahaFrom] = useState(null);
  const [tema, setTema] = usePersist('tema', 'otomatik');
  const scheme = useColorScheme();
  const [coords, setCoords] = useState(null);
  const [info, setInfo] = useState(null);
  const [notifOk, setNotifOk] = useState(false);
  const [err, setErr] = useState(null);
  const [prefs, setPrefs, ready] = usePersist('prefs', DEFAULT_PREFS);
  const [place, setPlaceRaw, placeReady] = usePersist('place', null);
  const [opens, setOpens, opensReady] = usePersist('acilis', []);
  const ayah = useDailyAyah();
  applyTheme(tema === 'otomatik' ? (scheme === 'light' ? 'acik' : 'koyu') : tema);
  const clock = useNow(30000);
  const dayKey = P.ymd(clock);
  const placeRef = useRef(null);
  placeRef.current = place;
  const setPlace = (p) => { setErr(null); setInfo(null); setPlaceRaw(p); };

  // Giriş kaydı (rozetler için)
  useEffect(() => {
    if (!opensReady) return;
    const k = P.ymd(new Date());
    if (!opens.includes(k)) setOpens([...opens, k].slice(-400));
  }, [opensReady]);

  // Konumdan il/ilçe bul
  const autoLoc = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { if (!placeRef.current) setErr('Konum izni verilmedi. Konum sekmesinden il ve ilçeni seçebilirsin.'); return; }
      const pos = await Location.getCurrentPositionAsync({});
      setCoords(pos.coords);
      let np = { lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'Konumum' };
      try {
        const g = (await Location.reverseGeocodeAsync(pos.coords))[0];
        const m = P.matchPlace(await P.loadPlaces(io), g);
        if (m) np = { ...np, id: m.id, name: m.name };
        else if (g && (g.city || g.region)) np.name = g.city || g.region;
      } catch (e) { /* adres bulunamazsa koordinatla hesaplanır */ }
      setPlace(np);
    } catch (e) { if (!placeRef.current) setErr('Konum alınamadı. Konum sekmesinden il ve ilçeni seçebilirsin.'); }
  };

  useEffect(() => {
    if (!placeReady) return;
    if (place && place.manual) {
      Location.getForegroundPermissionsAsync().then(async (r) => {
        if (r.status === 'granted') { try { setCoords((await Location.getCurrentPositionAsync({})).coords); } catch (e) {} }
      }).catch(() => {});
      return;
    }
    autoLoc();
  }, [placeReady]);

  // Bugünün ve yarının vakitleri
  useEffect(() => {
    if (!place) return;
    let on = true;
    (async () => {
      try {
        const now = new Date();
        const a = await getTimes(place, now);
        const b = await getTimes(place, P.addDays(now, 1));
        if (on) { setInfo({ ...a, tomorrow: b.arr }); setErr(null); }
      } catch (e) { if (on) setErr('Vakitler alınamadı. İlk seferde internet gerekir. Bağlanıp tekrar dene.'); }
    })();
    return () => { on = false; };
  }, [place && place.id, place && place.lat, dayKey]);

  useEffect(() => {
    if (!place || !ready || !info) return;
    scheduleAll(place, prefs).then(setNotifOk).catch(() => {});
  }, [place && place.id, place && place.lat, ready, !!info, dayKey, JSON.stringify(prefs)]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (backHandlers.length) return backHandlers[backHandlers.length - 1]();
      if (tab === 'daha' && dahaFrom) { setTab(dahaFrom); setDahaFrom(null); setDahaSub('bildirim'); return true; }
      if (tab === 'daha' && dahaSub !== 'bildirim') { setDahaSub('bildirim'); return true; }
      if (tab === 'kible' || tab === 'takip') { setTab('kesfet'); return true; }
      if (tab !== 'vakit') { setTab('vakit'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, dahaSub, dahaFrom]);

  const goTo = (t2, sub, from) => { if (sub) setDahaSub(sub); setDahaFrom(from || null); setTab(t2); };
  const active = tab === 'kible' || tab === 'takip' ? 'kesfet' : (tab === 'daha' && dahaFrom) ? dahaFrom : tab;
  const insets = useSafeAreaInsets();
  const tabs = [['vakit', 'Ana Sayfa', '🏠'], ['kesfet', 'Keşfet', '🧭'], ['kuran', 'Kur’an', '📖'], ['daha', 'Daha Fazla', '☰']];
  if (!fontsOk && !fontErr) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <StatusBar barStyle={C.sb} />
      <FadeIn key={tab} y={8} dur={260} style={{ flex: 1 }}>
        {tab === 'vakit' ? (err && !info ? <Center><Text style={s.note}>{err}</Text>
          <TouchableOpacity style={[s.chip, s.chipOn, { marginTop: 16, marginRight: 0 }]} onPress={() => goTo('daha', 'konum')}><Text style={[s.chipT, { color: C.onac }]}>İl / ilçe seç</Text></TouchableOpacity></Center>
          : <Vakitler info={info} ayah={ayah} place={placeReady ? place : { name: '…' }} prefs={prefs} goTo={goTo} />)
          : tab === 'kesfet' ? <Kesfet goTo={goTo} />
            : tab === 'takip' ? <Takip />
              : tab === 'kible' ? <Kible coords={coords} />
                : tab === 'kuran' ? <Kuran />
                  : <Daha prefs={prefs} setPrefs={setPrefs} notifOk={notifOk} coords={coords} place={place} setPlace={setPlace} sub={dahaSub} setSub={setDahaSub} autoLoc={autoLoc} tema={tema} setTema={setTema} />}
      </FadeIn>
      <ReviewPrompt />
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {tabs.map(([k, l, e]) => (
          <TouchableOpacity key={k} style={s.tab} onPress={() => goTo(k)}>
            <Text style={{ fontSize: 18, opacity: active === k ? 1 : 0.55 }}>{e}</Text>
            <Text style={[s.tabT, active === k && { color: C.gold }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><AppInner /></SafeAreaProvider>;
}

const mkS = (C) => StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  h1: { color: C.gold, fontSize: 21, marginBottom: 8, letterSpacing: 2, fontFamily: 'Marcellus' },
  hero: { backgroundColor: C.hero, borderColor: C.gold, borderWidth: 1, borderRadius: 18, padding: 20, alignItems: 'center', marginBottom: 14 },
  heroT: { color: C.text, fontSize: 17 },
  big: { color: C.gold, fontSize: 50, fontFamily: 'Marcellus' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, padding: 14, borderRadius: 12, marginBottom: 8 },
  card: { backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, padding: 16, borderRadius: 12, marginBottom: 10 },
  rowL: { color: C.text, fontSize: 17 },
  rowR: { color: C.gold, fontSize: 17, fontFamily: 'Marcellus' },
  mute: { color: C.mute, fontSize: 14 },
  note: { color: C.mute, fontSize: 14, textAlign: 'center', marginTop: 12, lineHeight: 20 },
  barBg: { height: 10, backgroundColor: C.ln, borderRadius: 6, overflow: 'hidden', marginBottom: 8 },
  barFill: { height: 10, backgroundColor: C.ac },
  pm: { width: 36, height: 36, borderRadius: 18, borderColor: C.gold, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pmT: { color: C.gold, fontSize: 20 },
  dial: { width: 260, height: 260, borderRadius: 130, borderWidth: 3, borderColor: C.ln, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  arrow: { fontSize: 44, lineHeight: 46 },
  shaft: { width: 8, height: 80, borderRadius: 4 },
  ar: { fontFamily: 'Amiri', color: C.text, fontSize: 26, lineHeight: 46, textAlign: 'right', writingDirection: 'rtl' },
  meal: { color: C.mute, fontSize: 16, lineHeight: 24, marginTop: 8 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 },
  chip: { borderColor: C.ln, borderWidth: 1, backgroundColor: C.card, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.ac, borderColor: C.ac },
  chipT: { color: C.text },
  zikir: { width: 230, height: 230, borderRadius: 115, borderWidth: 3, borderColor: C.gold, backgroundColor: C.hero, alignItems: 'center', justifyContent: 'center' },
  zikirN: { color: C.gold, fontSize: 56, fontFamily: 'Cinzel' },
  foot: { backgroundColor: C.card, borderTopColor: C.gold, borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  arSmall: { fontFamily: 'Amiri', color: C.text, fontSize: 18, lineHeight: 30, textAlign: 'right', writingDirection: 'rtl' },
  mealSmall: { color: C.mute, fontSize: 13, lineHeight: 18 },
  mBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 22 },
  mCard: { backgroundColor: C.mcard, borderColor: C.gold, borderWidth: 1.5, borderRadius: 26, padding: 24, alignItems: 'center' },
  stars: { color: '#E8C96A', fontSize: 34, letterSpacing: 6 },
  mH: { color: '#E8C96A', fontSize: 24, marginVertical: 8, letterSpacing: 1, fontFamily: 'Marcellus' },
  mP: { color: C.text, fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 12 },
  heroImg: { height: 210, backgroundColor: C.hero, justifyContent: 'flex-start', overflow: 'hidden' },
  heroDots: { position: 'absolute', top: 62, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center' },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)', marginHorizontal: 3.5 },
  heroDotOn: { width: 22, backgroundColor: '#E3C063' },
  heroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6,18,31,0.38)' },
  heroTitle: { fontFamily: 'Cinzel', color: '#F6E7AE', fontSize: 28, textAlign: 'center', marginTop: 18, letterSpacing: 4, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 } },
  ayahCard: { marginTop: -70, marginBottom: 14, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: C.gold, backgroundColor: C.card, elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  place: { color: C.gold, fontSize: 16, fontWeight: '700' },
  warn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#5b3a12', borderColor: C.gold, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 },
  warnT: { color: '#FBE7B0', fontSize: 15, fontWeight: '600', flex: 1, marginRight: 10 },
  ram: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.hero, borderColor: C.gold, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 14 },
  ramS: { color: C.text, fontSize: 13 },
  ramN: { color: C.gold, fontSize: 22, fontFamily: 'Cinzel' },
  tbl: { borderColor: C.ln, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderBottomColor: C.ln, borderBottomWidth: 1, paddingVertical: 7, paddingHorizontal: 2 },
  td: { flex: 1, color: C.text, fontSize: 11, textAlign: 'center' },
  th: { color: C.gold, fontWeight: '700' },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 110, marginTop: 12 },
  barCol: { alignItems: 'center', flex: 1, justifyContent: 'flex-end' },
  bar2: { width: 18, borderRadius: 5, backgroundColor: C.ac, marginVertical: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  stat: { width: '48%', backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10, alignItems: 'center' },
  statN: { color: C.gold, fontSize: 22, fontFamily: 'Cinzel' },
  badge: { width: '48%', backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10, alignItems: 'center' },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopColor: C.ln, borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  glass: { backgroundColor: C.card, borderColor: C.ln, borderWidth: 1, borderRadius: 18, padding: 14, marginBottom: 12 },
  glassHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  glassT: { color: C.gold, fontSize: 13, letterSpacing: 2.5 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '31.5%', alignItems: 'center', paddingVertical: 10, marginBottom: 8, borderRadius: 14, borderWidth: 1, borderColor: C.ln },
  tileN: { color: C.text, fontSize: 13, marginTop: 2 },
  tileT: { color: C.gold, fontSize: 18, fontFamily: 'Marcellus', marginTop: 2 },
  duaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  duaBtn: { width: '48.5%', alignItems: 'center', paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: C.gold, backgroundColor: C.card },
  duaT: { color: C.gold, fontSize: 14 },
  tabT: { color: C.mute, fontSize: 12 },
});
