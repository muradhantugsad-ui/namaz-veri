import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

// Muslim Plus widget: namaz vakitleri + günün ayeti. Renkler uygulamanın seçili temasından gelir.
const SERIF = 'Marcellus_400Regular', DIGIT = 'CinzelDecorative_700Bold';
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
// Yurt dışında o yerin saati (x[3]) ve günü (x[4]) sayfadan hazır gelir
const saat = (x) => x[3] || hm(x[2]);
const FILL = { width: 'match_parent', height: 'match_parent' };
const HEX = /^#[0-9a-f]{6}$/i;
const rgba = (h, a) => 'rgba(' + parseInt(h.slice(1, 3), 16) + ', ' + parseInt(h.slice(3, 5), 16) + ', ' + parseInt(h.slice(5, 7), 16) + ', ' + a + ')';

// Tema: uygulamadan gelen renkler, yoksa zümrüt-altın
export function palette(data) {
  const t = (data && data.theme) || {};
  const g = (k, d) => (HEX.test(t[k] || '') ? t[k] : d);
  const bg = g('bg', '#05100B'), gd = g('gd', '#D4AF37'), ac = g('ac', '#2FBF71');
  return { bg, tx: g('tx', '#F1EBD3'), mu: g('mu', '#8FA89A'), gd, ac, onac: g('onac', '#1A0F00'), tint: rgba(bg, 0.97), line: rgba(gd, 0.45), on: rgba(ac, 0.32) };
}

// Dil: uygulamadan gelen yazılar (data.l), yoksa Türkçe. rk: o dilin rakamları, rtl: sağdan sola
const yaz = (s, ...a) => s.replace(/\{(\d)\}/g, (m, i) => String(a[i]));
const rakam = (l, s) => (l && l.rk ? String(s).replace(/\d/g, (c) => l.rk[c]) : s);
const sira = (l, x) => (l && l.rtl ? x.slice().reverse() : x);

function parse(data, now) {
  const t = ((data && data.times) || []).slice().sort((a, b) => a[2] - b[2]);
  const next = t.find((x) => x[2] > now);
  if (!next) return null;
  const day = new Date(next[2]); day.setHours(0, 0, 0, 0);
  const todays = next[3] ? t.filter((x) => x[4] === next[4]) : t.filter((x) => { const d = new Date(x[2]); d.setHours(0, 0, 0, 0); return d.getTime() === day.getTime(); });
  const mins = Math.max(0, Math.round((next[2] - now) / 60000));
  const l = data && data.l, h = Math.floor(mins / 60);
  const left = l ? rakam(l, mins >= 60 ? yaz((h === 1 && l.hm1) || l.hm, h, mins % 60) : yaz(l.m, mins)) : mins >= 60 ? Math.floor(mins / 60) + ' sa ' + (mins % 60) + ' dk' : mins + ' dk';
  return { next, todays, left };
}

const R = 26;
function Frame({ P, children }) {
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ ...FILL, backgroundColor: P.tint, borderRadius: R, borderWidth: 1, borderColor: P.line, paddingHorizontal: 16, paddingVertical: 12 }}>
      {children}
    </FlexWidget>
  );
}

export function VakitWidget({ data }) {
  const P = palette(data);
  const v = parse(data, Date.now());
  const a = data && data.ayet, l = data && data.l;
  if (!v) {
    return (
      <Frame P={P}>
        <FlexWidget style={{ ...FILL, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="Muslim Plus" style={{ fontFamily: SERIF, fontSize: 24, color: P.gd }} />
          <TextWidget text={l ? l.open : 'Vakitler için uygulamayı bir kez aç'} style={{ fontFamily: SERIF, fontSize: 12, color: P.mu }} />
        </FlexWidget>
      </Frame>
    );
  }
  // Sabah vaktinin girişi: Türkçede İmsak, öbür dillerde paketteki karşılığı
  const ad = (x) => (l ? (x[1] === 'fajr' ? l.imsak : x[0]) : x[0] === 'Sabah' ? 'İmsak' : x[0]);
  const name = ad(v.next);
  const sag = !!(l && l.rtl); // sağdan sola dillerde sütunlar yer değiştirir
  const vakit = (
    <FlexWidget key="vakit" style={sag ? { flexDirection: 'column', alignItems: 'flex-end' } : { flexDirection: 'column' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        {sira(l, [
          <TextWidget key="0" text="Muslim Plus" style={{ fontFamily: SERIF, fontSize: 13, color: P.gd }} />,
          <FlexWidget key="1" style={{ width: 10, height: 1, backgroundColor: P.line, marginHorizontal: 5 }} />,
          <TextWidget key="2" text={l ? yaz(l.until, name).toUpperCase() : name.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase() + ' VAKTİNE'} style={{ fontFamily: SERIF, fontSize: 10, color: P.mu, letterSpacing: 1.2 }} />,
        ])}
      </FlexWidget>
      <TextWidget text={rakam(l, saat(v.next))} style={{ fontFamily: DIGIT, fontSize: 30, color: P.gd }} />
    </FlexWidget>
  );
  const kalan = (
    <FlexWidget key="kalan" style={{ flexDirection: 'column', alignItems: sag ? 'flex-start' : 'flex-end' }}>
      <TextWidget text={v.left} style={{ fontFamily: SERIF, fontSize: 19, color: P.tx }} />
      <TextWidget text={l ? yaz(l.left, (data && data.place) || '') : 'kaldı · ' + ((data && data.place) || '')} maxLines={1} truncate="END" style={{ fontFamily: SERIF, fontSize: 11, color: P.mu }} />
    </FlexWidget>
  );
  return (
    <Frame P={P}>
      <FlexWidget style={{ ...FILL, flexDirection: 'column', justifyContent: 'space-between' }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {sira(l, [vakit, kalan])}
        </FlexWidget>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
          {sira(l, v.todays).map((x) => {
            const on = x[2] === v.next[2];
            return (
              <FlexWidget key={x[1]} style={{ flexDirection: 'column', alignItems: 'center', paddingVertical: 3, paddingHorizontal: 6, borderRadius: 12,
                backgroundColor: on ? P.ac : 'rgba(0, 0, 0, 0)' }}>
                <TextWidget text={ad(x)} style={{ fontFamily: SERIF, fontSize: 10, color: on ? P.onac : P.mu }} />
                <TextWidget text={rakam(l, saat(x))} style={{ fontFamily: SERIF, fontSize: 12, color: on ? P.onac : P.tx }} />
              </FlexWidget>
            );
          })}
        </FlexWidget>
        {a ? (
          <TextWidget text={(l && l.q ? l.q[0] + a.tr + l.q[1] : '“' + a.tr + '”') + ' · ' + a.ref} maxLines={1} truncate="END" style={{ width: 'match_parent', fontFamily: SERIF, fontSize: 11, color: P.mu, ...(sag ? { textAlign: 'right' } : {}) }} />
        ) : null}
      </FlexWidget>
    </Frame>
  );
}
