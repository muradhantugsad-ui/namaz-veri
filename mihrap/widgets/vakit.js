import React from 'react';
import { FlexWidget, TextWidget, OverlapWidget, ImageWidget } from 'react-native-android-widget';

// Salât widget: namaz vakitleri + günün ayeti. Renkler uygulamanın seçili temasından gelir.
const BG = [require('../assets/wbg1.jpg'), require('../assets/wbg2.jpg'), require('../assets/wbg3.jpg'), require('../assets/wbg4.jpg')];
const SERIF = 'Marcellus_400Regular', DIGIT = 'CinzelDecorative_700Bold';
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const dayIdx = () => Math.floor(Date.now() / 864e5) % BG.length;
const FILL = { width: 'match_parent', height: 'match_parent' };
const HEX = /^#[0-9a-f]{6}$/i;
const rgba = (h, a) => 'rgba(' + parseInt(h.slice(1, 3), 16) + ', ' + parseInt(h.slice(3, 5), 16) + ', ' + parseInt(h.slice(5, 7), 16) + ', ' + a + ')';

// Tema: uygulamadan gelen renkler, yoksa zümrüt-altın
export function palette(data) {
  const t = (data && data.theme) || {};
  const g = (k, d) => (HEX.test(t[k] || '') ? t[k] : d);
  const bg = g('bg', '#05100B'), gd = g('gd', '#D4AF37'), ac = g('ac', '#2FBF71');
  return { bg, tx: g('tx', '#F1EBD3'), mu: g('mu', '#8FA89A'), gd, ac, onac: g('onac', '#1A0F00'), tint: rgba(bg, 0.74), line: rgba(gd, 0.45), on: rgba(ac, 0.32) };
}

function parse(data, now) {
  const t = ((data && data.times) || []).slice().sort((a, b) => a[2] - b[2]);
  const next = t.find((x) => x[2] > now);
  if (!next) return null;
  const day = new Date(next[2]); day.setHours(0, 0, 0, 0);
  const todays = t.filter((x) => { const d = new Date(x[2]); d.setHours(0, 0, 0, 0); return d.getTime() === day.getTime(); });
  const mins = Math.max(0, Math.round((next[2] - now) / 60000));
  const left = mins >= 60 ? Math.floor(mins / 60) + ' sa ' + (mins % 60) + ' dk' : mins + ' dk';
  return { next, todays, left };
}

function Frame({ P, children }) {
  return (
    <OverlapWidget clickAction="OPEN_APP" style={{ ...FILL, borderRadius: 22, borderWidth: 1, borderColor: P.line }}>
      <ImageWidget image={BG[dayIdx()]} imageWidth={640} imageHeight={480} resizeMode="cover" radius={22} style={FILL} />
      <FlexWidget style={{ ...FILL, backgroundColor: P.tint, borderRadius: 22 }} />
      <FlexWidget style={{ ...FILL, padding: 14 }}>{children}</FlexWidget>
    </OverlapWidget>
  );
}

const Brand = ({ P, label }) => (
  <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
    <TextWidget text="Salât" style={{ fontFamily: SERIF, fontSize: 15, color: P.gd }} />
    <FlexWidget style={{ width: 18, height: 1, backgroundColor: P.line, marginHorizontal: 6 }} />
    <TextWidget text={label} style={{ fontFamily: SERIF, fontSize: 11, color: P.mu, letterSpacing: 1.5 }} />
  </FlexWidget>
);

export function VakitWidget({ data }) {
  const P = palette(data);
  const v = parse(data, Date.now());
  const a = data && data.ayet;
  if (!v) {
    return (
      <Frame P={P}>
        <FlexWidget style={{ ...FILL, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="Salât" style={{ fontFamily: SERIF, fontSize: 26, color: P.gd }} />
          <TextWidget text="Vakitler için uygulamayı bir kez aç" style={{ fontFamily: SERIF, fontSize: 12, color: P.mu }} />
        </FlexWidget>
      </Frame>
    );
  }
  const name = v.next[0] === 'Sabah' ? 'İmsak' : v.next[0];
  return (
    <Frame P={P}>
      <FlexWidget style={{ ...FILL, flexDirection: 'column', justifyContent: 'space-between' }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <FlexWidget style={{ flexDirection: 'column' }}>
            <Brand P={P} label={name.toUpperCase() + ' VAKTİNE'} />
            <TextWidget text={hm(v.next[2])} style={{ fontFamily: DIGIT, fontSize: 34, color: P.gd }} />
          </FlexWidget>
          <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
            <TextWidget text={v.left} style={{ fontFamily: SERIF, fontSize: 21, color: P.tx }} />
            <TextWidget text={'kaldı · ' + ((data && data.place) || '')} maxLines={1} truncate="END" style={{ fontFamily: SERIF, fontSize: 12, color: P.mu }} />
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
          {v.todays.map((x) => {
            const on = x[2] === v.next[2];
            return (
              <FlexWidget key={x[1]} style={{ flexDirection: 'column', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 6, borderRadius: 10,
                backgroundColor: on ? P.on : 'rgba(0, 0, 0, 0)', borderWidth: on ? 1 : 0, borderColor: P.gd }}>
                <TextWidget text={x[0] === 'Sabah' ? 'İmsak' : x[0]} style={{ fontFamily: SERIF, fontSize: 11, color: on ? P.gd : P.mu }} />
                <TextWidget text={hm(x[2])} style={{ fontFamily: SERIF, fontSize: 13, color: P.tx }} />
              </FlexWidget>
            );
          })}
        </FlexWidget>
        {a ? (
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', borderTopWidth: 1, borderColor: P.line, paddingTop: 6 }}>
            <TextWidget text={'“' + a.tr + '”'} maxLines={3} truncate="END" style={{ fontFamily: SERIF, fontSize: 13, color: P.tx }} />
            <TextWidget text={a.ref} maxLines={1} style={{ fontFamily: SERIF, fontSize: 11, color: P.gd }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </Frame>
  );
}
