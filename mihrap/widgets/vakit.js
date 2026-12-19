import React from 'react';
import { FlexWidget, TextWidget, OverlapWidget, ImageWidget } from 'react-native-android-widget';

// Salât widget tasarımı: bulanık mescit fotoğrafı, altın başlık, süslü rakamlar
const GOLD = '#E7C766', TXT = '#F6F0DA', MUTE = '#B7CCBF', LINE = '#8A7A3A';
const BG = [require('../assets/wbg1.jpg'), require('../assets/wbg2.jpg'), require('../assets/wbg3.jpg'), require('../assets/wbg4.jpg')];
const SERIF = 'Marcellus_400Regular', DIGIT = 'CinzelDecorative_700Bold';
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const dayIdx = () => Math.floor(Date.now() / 864e5) % BG.length;
const FILL = { width: 'match_parent', height: 'match_parent' };

function parse(data, now) {
  const t = ((data && data.times) || []).slice().sort((a, b) => a[2] - b[2]);
  const next = t.find((x) => x[2] > now);
  if (!next) return null;
  const i = t.indexOf(next);
  const day = new Date(next[2]); day.setHours(0, 0, 0, 0);
  const todays = t.filter((x) => { const d = new Date(x[2]); d.setHours(0, 0, 0, 0); return d.getTime() === day.getTime(); });
  const mins = Math.max(0, Math.round((next[2] - now) / 60000));
  const left = mins >= 60 ? Math.floor(mins / 60) + ' sa ' + (mins % 60) + ' dk' : mins + ' dk';
  return { next, todays, left, prev: i > 0 ? t[i - 1] : null };
}

function Frame({ children }) {
  return (
    <OverlapWidget clickAction="OPEN_APP" style={{ ...FILL, borderRadius: 22, borderWidth: 1, borderColor: LINE }}>
      <ImageWidget image={BG[dayIdx()]} imageWidth={640} imageHeight={320} resizeMode="cover" radius={22} style={FILL} />
      <FlexWidget style={{ ...FILL, padding: 14 }}>{children}</FlexWidget>
    </OverlapWidget>
  );
}

const Brand = ({ label }) => (
  <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
    <TextWidget text="Salât" style={{ fontFamily: SERIF, fontSize: 15, color: GOLD }} />
    <FlexWidget style={{ width: 18, height: 1, backgroundColor: LINE, marginHorizontal: 6 }} />
    <TextWidget text={label} style={{ fontFamily: SERIF, fontSize: 11, color: MUTE, letterSpacing: 1.5 }} />
  </FlexWidget>
);

export function VakitWidget({ data }) {
  const v = parse(data, Date.now());
  if (!v) {
    return (
      <Frame>
        <FlexWidget style={{ ...FILL, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="Salât" style={{ fontFamily: SERIF, fontSize: 26, color: GOLD }} />
          <TextWidget text="Vakitler için uygulamayı bir kez aç" style={{ fontFamily: SERIF, fontSize: 12, color: MUTE }} />
        </FlexWidget>
      </Frame>
    );
  }
  const name = v.next[0] === 'Sabah' ? 'İmsak' : v.next[0];
  return (
    <Frame>
      <FlexWidget style={{ ...FILL, flexDirection: 'column', justifyContent: 'space-between' }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <FlexWidget style={{ flexDirection: 'column' }}>
            <Brand label={name.toUpperCase() + ' VAKTİNE'} />
            <TextWidget text={hm(v.next[2])} style={{ fontFamily: DIGIT, fontSize: 36, color: GOLD }} />
          </FlexWidget>
          <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
            <TextWidget text={v.left} style={{ fontFamily: SERIF, fontSize: 22, color: TXT }} />
            <TextWidget text={'kaldı · ' + ((data && data.place) || '')} maxLines={1} truncate="END" style={{ fontFamily: SERIF, fontSize: 12, color: MUTE }} />
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
          {v.todays.map((x) => {
            const on = x[2] === v.next[2];
            return (
              <FlexWidget key={x[1]} style={{ flexDirection: 'column', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 6, borderRadius: 10,
                backgroundColor: on ? '#33523F' : '#00000000', borderWidth: on ? 1 : 0, borderColor: GOLD }}>
                <TextWidget text={x[0] === 'Sabah' ? 'İmsak' : x[0]} style={{ fontFamily: SERIF, fontSize: 11, color: on ? GOLD : MUTE }} />
                <TextWidget text={hm(x[2])} style={{ fontFamily: SERIF, fontSize: 13, color: TXT }} />
              </FlexWidget>
            );
          })}
        </FlexWidget>
      </FlexWidget>
    </Frame>
  );
}

export function AyetWidget({ data }) {
  const a = data && data.ayet;
  if (!a) {
    return (
      <Frame>
        <FlexWidget style={{ ...FILL, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="Salât" style={{ fontFamily: SERIF, fontSize: 24, color: GOLD }} />
          <TextWidget text="Günün ayeti için uygulamayı bir kez aç" style={{ fontFamily: SERIF, fontSize: 12, color: MUTE }} />
        </FlexWidget>
      </Frame>
    );
  }
  return (
    <Frame>
      <FlexWidget style={{ ...FILL, flexDirection: 'column', justifyContent: 'space-between' }}>
        <Brand label="GÜNÜN AYETİ" />
        <TextWidget text={'“' + a.tr + '”'} maxLines={5} truncate="END" style={{ fontFamily: SERIF, fontSize: 15, color: TXT }} />
        <TextWidget text={a.ref} maxLines={1} style={{ fontFamily: SERIF, fontSize: 12, color: GOLD }} />
      </FlexWidget>
    </Frame>
  );
}
