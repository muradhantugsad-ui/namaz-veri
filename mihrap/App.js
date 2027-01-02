// Muslim Plus: Namaz, Kur'an, Kıble
// Arayüz: assets/salat-web.js (son Mihrap/Muslim Plus sayfası). Telefon tarafı: bildirim, konum, paylaşma, geri tuşu.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View, BackHandler, Linking, Platform, StatusBar, Vibration, Share, AppState, Animated, Image, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { saveAndRefresh } from './widgets/handler';
import { requestPinWidget } from 'react-native-android-widget';
import { T, dilOku, dilYaz, dipnot, kaynak } from './dil';

const BASE = 'https://salat.local/';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

// Sayfaya verilen kodlar: titreşim ve paylaşma telefonun kendi araçlarına gider
const INJECT = `(function(){
  window.__APP=1;window.__EZ=${Platform.OS === 'android' ? 1 : 0};
  var RN=window.ReactNativeWebView;
  function post(m){RN.postMessage(JSON.stringify(m))}
  navigator.vibrate=function(p){post({type:'vib',p:p});return true};
  navigator.canShare=function(d){return !!d};
  navigator.share=function(d){
    d=d||{};
    if(d.files&&d.files.length){
      var f=d.files[0];
      return new Promise(function(res,rej){
        var r=new FileReader();
        r.onload=function(){post({type:'shareFile',data:String(r.result).split(',')[1],name:f.name||'ayet.png',text:d.text||d.title||''});res()};
        r.onerror=rej;r.readAsDataURL(f);
      });
    }
    post({type:'shareText',text:[d.text,d.url].filter(Boolean).join(' ')||d.title||''});
    return Promise.resolve();
  };
})();true;`;

// Ezan sesi seçilen vakitler: bildirimin sesi ezanın kendisi. Ses tuşu, bildirimi kaydırmak ya da dokunmak susturur.
// Android'de kanalın sesi sonradan değişmez: kayıt değişirse kanal adı da değişmeli. iPhone 30 saniyeden uzun sesi çalmaz, orada seçenek gizlidir.
const EZAN = { fajr: { kanal: 'ezansabah1', ses: 'ezan_sabah.mp3', ad: () => T('Sabah ezanı (sessizde de çalar)') } };
const ezanOf = (j) => (Platform.OS === 'android' && j.snd === 1 && EZAN[j.ez]) || null;

// Bildirimleri sırayla kur (üst üste binmesin)
const TEST_ID = 'test';
let chain = Promise.resolve();
const schedule = (jobs) => { chain = chain.then(() => doSchedule(jobs)).then(() => setupTiming(jobs)).catch(() => {}); return chain; };
async function ensureChannel(jobs) {
  if (Platform.OS !== 'android') return;
  // Beş vakit: alarm sesi olarak çalar, telefon sessizde ya da titreşimdeyken de duyulur
  await Notifications.setNotificationChannelAsync('vakitalarm1', {
    name: T('Namaz vakitleri (sessizde de çalar)'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'vakit.wav',
    vibrationPattern: [0, 400, 200, 400],
    audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    enableVibrate: true,
  });
  // Diğerleri: telefonun ses moduna uyar, titreşim modunda titrer
  await Notifications.setNotificationChannelAsync('vakit3', {
    name: T('Diğer bildirimler'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'vakit.wav',
    vibrationPattern: [0, 400, 200, 400],
    audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    enableVibrate: true,
  });
  await Notifications.setNotificationChannelAsync('sessiz1', {
    name: T('Sessiz vakitler'),
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  // Ezan kanalı yalnız ezan seçilince açılır
  for (const e of new Set((jobs || []).map(ezanOf).filter(Boolean))) {
    await Notifications.setNotificationChannelAsync(e.kanal, {
      name: e.ad(),
      importance: Notifications.AndroidImportance.MAX,
      sound: e.ses,
      vibrationPattern: [0, 400, 200, 400],
      audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableVibrate: true,
    });
  }
}

// İzinler sırayla istenir: Android aynı anda iki izin penceresi açamaz, ikincisi reddedilmiş sayılır
let locP = Promise.resolve();
// Konumu telefondan al. sor=false iken hiçbir pencere açılmaz. Yaklaşık konum izni de yeter.
const withTimeout = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);
async function readLocation(sor) {
  let p = await Location.getForegroundPermissionsAsync();
  if (p.status !== 'granted' && sor) {
    const once = p.canAskAgain;
    p = await Location.requestForegroundPermissionsAsync();
    if (p.status !== 'granted' && !once && !p.canAskAgain) {
      // Telefon artık pencere göstermiyor: izin yalnız ayarlardan açılır
      Alert.alert(T('Konum izni kapalı'), T('Konumunu kullanmak için açılan sayfada İzinler > Konum’u aç. İstersen şehrini listeden de seçebilirsin.'),
        [{ text: T('Şehir seçeceğim') }, { text: T('Ayarları aç'), onPress: () => Linking.openSettings().catch(() => {}) }]);
    }
  }
  if (p.status !== 'granted') return { ok: 0, why: 'izin' };
  const services = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!services && !sor) return { ok: 0, why: 'kapali' };
  const pack = (q) => ({ ok: 1, lat: q.coords.latitude, lon: q.coords.longitude, t: q.timestamp });
  let q = services ? await Location.getLastKnownPositionAsync({ maxAge: 5 * 60000, requiredAccuracy: 3000 }).catch(() => null) : null;
  if (!q) q = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: !!sor }).catch(() => null), sor ? 30000 : 15000);
  if (!q) q = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60000, requiredAccuracy: 5000 }).catch(() => null);
  if (q) return pack(q);
  // Konum bu sırada pencereden açılmış olabilir, yeniden bak
  const on = services || (await Location.hasServicesEnabledAsync().catch(() => false));
  return { ok: 0, why: on ? 'yok' : 'kapali', tam: p.android && p.android.accuracy === 'fine' ? 1 : 0 };
}
const getLocation = (sor) => {
  const r = locP.then(() => readLocation(sor)).catch(() => ({ ok: 0, why: 'yok' }));
  locP = r.then(() => {});
  return r;
};
let asked = false;
async function canNotify() {
  await locP; // konum penceresi açıksa kapanmasını bekle
  if ((await Notifications.getPermissionsAsync()).status === 'granted') return true;
  if (asked) return false; // aynı açılışta tekrar tekrar sorma
  asked = true;
  return (await Notifications.requestPermissionsAsync()).status === 'granted';
}

const known = new Map(); // bu açılışta kurulan bildirimler: id -> içerik
async function doSchedule(jobs) {
  // Yer seçilmediyse liste boş gelir: izin sorma, varsa eski yerin bildirimlerini kaldır
  if (jobs && jobs.length && !(await canNotify())) return;
  await ensureChannel(jobs);
  // Hepsini silip baştan kurma: uygulama o sırada kapanırsa bildirimler kaybolur. Sadece değişeni güncelle.
  const now = Date.now();
  // Android bir uygulamaya en çok 500 alarm verir, sayfa 400'ü aşmaz. iPhone 64 bildirim tutar.
  const all = (jobs || []).filter((x) => x.at > now);
  const list = all.slice(0, Platform.OS === 'ios' ? 60 : 420);
  if (Platform.OS === 'ios' && all.length > list.length) {
    const last = list[list.length - 1];
    list[list.length - 1] = { id: 'son3', at: last.at, title: T('Vakit bildirimleri durdu'), body: T('Yeniden başlaması için uygulamayı aç.') };
  }
  const want = new Set(list.map((j) => j.id));
  const cur = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  for (const n of cur) {
    if (n.identifier === TEST_ID || want.has(n.identifier)) continue;
    known.delete(n.identifier);
    await Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {});
  }
  for (const j of list) {
    const ez = ezanOf(j);
    const sig = j.at + '|' + j.snd + '|' + (ez ? j.ez : '') + '|' + j.title + '|' + j.body;
    if (known.get(j.id) === sig) continue;
    const quiet = j.snd === 0;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: j.id,
        content: { title: j.title, body: j.body, sound: quiet ? false : ez ? ez.ses : 'vakit.wav' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(j.at), channelId: ez ? ez.kanal : quiet ? 'sessiz1' : j.snd === 1 ? 'vakitalarm1' : 'vakit3' },
      });
      known.set(j.id, sig);
    } catch (x) {}
  }
}

// Kurulumdan sonra bir kez: bildirimin tam vaktinde gelmesi için gereken ayarlar
const once = async (name) => {
  const f = FileSystem.documentDirectory + name;
  if ((await FileSystem.getInfoAsync(f)).exists) return false;
  await FileSystem.writeAsStringAsync(f, '1');
  return true;
};
const ask = (title, body) => new Promise((res) => Alert.alert(title, body,
  [{ text: T('Sonra'), onPress: () => res(false) }, { text: T('Ayarla'), onPress: () => res(true) }],
  { cancelable: true, onDismiss: () => res(false) }));
async function setupTiming(jobs) {
  if (!jobs || !jobs.length) return;
  if (Platform.OS !== 'android') return;
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
  try {
    // Android 14+: tam zamanlı alarm izni kapalı gelir, kapalıyken bildirim gecikir
    if (!(await Notifications.getExactAlarmPermissionsAsync()).granted && (await once('exact1'))) {
      if (await ask(T('Vakit bildirimi tam zamanında gelsin'), T('Açılan sayfada Muslim Plus için izni aç, sonra geri dön.'))) {
        const r = await Notifications.requestExactAlarmPermissionsAsync();
        if (r.granted) { known.clear(); await doSchedule(jobs); }
      }
    }
  } catch (x) {}
  try {
    // Pil uyarısı sadece bildirimi sık engelleyen markalarda
    const brand = String((Platform.constants && Platform.constants.Manufacturer) || '');
    if (/xiaomi|redmi|poco|huawei|honor|oppo|realme|vivo|oneplus|samsung|tecno|infinix/i.test(brand) && (await once('onb1'))) {
      if (await ask(T('Telefon bildirimi engellemesin'), T('Açılan sayfada Pil bölümüne gir ve “Kısıtlama yok” seç.'))) await Linking.openSettings();
    }
  } catch (x) {}
}

const lum = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec((c || '').trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

function Shell() {
  const insets = useSafeAreaInsets();
  const web = useRef(null);
  const [wk, setWk] = useState(0);
  const [bg, setBg] = useState('#04140E');
  // Dil okunmadan sayfa açılmaz; kaynak aynı nesne kalmalı, yeni nesne sayfayı yeniden yükler ve anasayfaya atar
  const [dil, setDil] = useState(null);
  const source = useMemo(() => (dil ? kaynak(dil) : null), [dil]);
  useEffect(() => { dilOku().then(setDil, () => setDil('tr')); }, []);
  // Açılış ekranı: sayfa hazır olana kadar logo gösterilir, sonra yumuşakça kaybolur
  const [gone, setGone] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const hid = useRef(false);
  const hideSplash = () => {
    if (hid.current) return; hid.current = true;
    Animated.timing(fade, { toValue: 0, duration: 450, useNativeDriver: true }).start(() => setGone(true));
  };
  useEffect(() => { const t = setTimeout(hideSplash, 9000); return () => clearTimeout(t); }, []);
  const insRef = useRef({ t: 0, b: 0 });
  const setIns = () => {
    const { t, b } = insRef.current;
    if (web.current) web.current.injectJavaScript("(function(){var s=document.documentElement.style;s.setProperty('--sat','" + Math.round(t) + "px');s.setProperty('--sab','" + Math.round(b) + "px')})();true;");
  };
  insRef.current = { t: insets.top, b: insets.bottom };
  useEffect(() => { setIns(); }, [insets.top, insets.bottom]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Gezinmeyi sayfa yönetir: geri yığını boşsa sayfa 'exit' mesajı yollar
      if (web.current) { web.current.injectJavaScript('window.__back&&window.__back();true;'); return true; }
      return false;
    });
    const st = AppState.addEventListener('change', (s) => {
      if (s === 'active' && web.current) web.current.injectJavaScript('window.__sync&&window.__sync();window.__yer&&window.__yer();true;');
    });
    return () => { sub.remove(); st.remove(); };
  }, []);

  const onMessage = async (e) => {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch (x) { return; }
    if (m.type === 'ready') hideSplash();
    else if (m.type === 'konum') {
      // Konum yalnız sayfa isteyince alınır: düğmeye basınca sorarak, sonraki açılışlarda sessizce
      const q = await getLocation(!!m.sor);
      if (web.current) web.current.injectJavaScript('window.__konum&&window.__konum(' + JSON.stringify(String(m.id)) + ',' + JSON.stringify(q) + ');true;');
    }
    else if (m.type === 'jobs') schedule(m.jobs);
    else if (m.type === 'wd') saveAndRefresh(m);
    else if (m.type === 'testnotif') {
      let msg = '';
      try {
        let st = (await Notifications.getPermissionsAsync()).status;
        if (st !== 'granted') st = (await Notifications.requestPermissionsAsync()).status;
        if (st !== 'granted') {
          msg = T('Bildirim izni kapalı. Ayarlardan Bildirimler’i aç.');
          Alert.alert(T('Bildirim izni kapalı'), T('Açılan sayfada Bildirimler’i aç.'), [{ text: T('Sonra') }, { text: T('Ayarları aç'), onPress: () => Linking.openSettings().catch(() => {}) }]);
        }
        else {
          await ensureChannel();
          await Notifications.scheduleNotificationAsync({
            identifier: TEST_ID,
            content: { title: T('Muslim Plus test'), body: T('Bildirim ve ses çalışıyor.'), sound: 'vakit.wav' },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 5000), channelId: 'vakitalarm1' },
          });
          const n = (await Notifications.getAllScheduledNotificationsAsync()).length;
          msg = T('İzin tamam. Test 5 sn sonra gelecek. Planlı bildirim: {0}. Ses çıkmazsa telefonun alarm sesini aç. Bildirim gelmezse pil için “Kısıtlama yok” seç.', n);
        }
      } catch (x) { msg = T('Hata: {0}', String((x && x.message) || x).slice(0, 120)); }
      if (web.current) web.current.injectJavaScript('window.__testres&&window.__testres(' + JSON.stringify(msg) + ');true;');
    }
    else if (m.type === 'opensettings') { try { await Linking.openSettings(); } catch (x) {} }
    else if (m.type === 'exit') { BackHandler.exitApp(); }
    else if (m.type === 'pinwidget') {
      let ok = false;
      try { if (Platform.OS === 'android') ok = await requestPinWidget({ widgetName: m.name }); } catch (x) {}
      if (web.current) web.current.injectJavaScript('window.__pinres&&window.__pinres(' + JSON.stringify(m.name) + ',' + (ok ? 'true' : 'false') + ');true;');
    }
    else if (m.type === 'lang') { setDil(await dilYaz(m.k)); setWk((n) => n + 1); }
    else if (m.type === 'not') {
      if (web.current) web.current.injectJavaScript('window.__not&&window.__not(' + Number(m.no) + ',' + JSON.stringify(dipnot(Number(m.no))).replace(/\u2028|\u2029/g, ' ') + ');true;');
    }
    else if (m.type === 'ezan') {
      // Ayarlardaki "Dinle": dosya uygulamanın içinden okunur, yalnız istenince
      let b = '';
      try { if (EZAN[m.k]) b = await FileSystem.readAsStringAsync(EZAN[m.k].ses.replace(/\.\w+$/, ''), { encoding: 'base64' }); } catch (x) {}
      if (web.current) web.current.injectJavaScript('window.__ezan&&window.__ezan(' + JSON.stringify(String(m.k)) + ',"' + b + '");true;');
    }
    else if (m.type === 'bg') { if (m.bg) setBg(m.bg); }
    else if (m.type === 'vib') { try { Vibration.vibrate(m.p || 15); } catch (x) {} }
    else if (m.type === 'shareText') { try { await Share.share({ message: m.text }); } catch (x) {} }
    else if (m.type === 'shareFile') {
      try {
        const uri = FileSystem.cacheDirectory + (m.name || 'ayet.png');
        await FileSystem.writeAsStringAsync(uri, m.data, { encoding: 'base64' });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: T('Günün ayeti') });
        else await Share.share({ message: m.text || '' });
      } catch (x) { try { await Share.share({ message: m.text || '' }); } catch (y) {} }
    }
  };

  const light = lum(bg) > 0.6;
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle={light ? 'dark-content' : 'light-content'} backgroundColor="transparent" translucent />
      {source && <WebView
        key={wk}
        ref={web}
        onRenderProcessGone={() => setWk((n) => n + 1)}
        onContentProcessDidTerminate={() => setWk((n) => n + 1)}
        style={{ flex: 1, backgroundColor: bg }}
        source={source}
        originWhitelist={['*']}
        javaScriptEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        domStorageEnabled
        geolocationEnabled
        setSupportMultipleWindows
        mixedContentMode="always"
        overScrollMode="never"
        pullToRefreshEnabled={false}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        allowsBackForwardNavigationGestures={false}
        textZoom={100}
        injectedJavaScriptBeforeContentLoaded={INJECT}
        onLoadEnd={setIns}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={(r) => {
          const u = (r.url || '').split('#')[0];
          if (u === 'about:blank' || u === '' || r.url.startsWith(BASE) || u.startsWith('data:')) return true;
          Linking.openURL(r.url).catch(() => {});
          return false;
        }}
        onOpenWindow={(e) => Linking.openURL(e.nativeEvent.targetUrl).catch(() => {})}
      />}
      {!gone && (
        <Animated.View pointerEvents={gone ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { backgroundColor: '#04180F', opacity: fade, alignItems: 'center', justifyContent: 'center' }]}>
          <Image source={require('./assets/icon.png')} style={{ width: 120, height: 120, borderRadius: 28 }} />
          <Text style={{ marginTop: 18, fontSize: 30, color: '#E7C36A', letterSpacing: 1 }}>Muslim Plus</Text>
          <Text style={{ marginTop: 4, fontSize: 12, color: '#9FB5A8', letterSpacing: /^(ur|bn|ar|fa)$/.test(dil || '') ? 0 : 3 }}>{dil ? T("NAMAZ · KUR'AN · KIBLE") : ' '}</Text>
          <ActivityIndicator color="#E7C36A" style={{ marginTop: 28 }} />
        </Animated.View>
      )}
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><Shell /></SafeAreaProvider>;
}
