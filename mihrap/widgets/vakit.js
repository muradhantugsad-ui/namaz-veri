import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

const GOLD = '#E7C766', TXT = '#F1EBD3', MUTE = '#9DB8AA', BG1 = '#06201A', BG2 = '#0B3B2E';
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };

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

const shell = { width: 'match_parent', height: 'match_parent', borderRadius: 22, padding: 12,
  backgroundGradient: { from: BG1, to: BG2, orientation: 'TOP_BOTTOM' }, borderWidth: 1, borderColor: '#7A6A2E' };

export function VakitWidget({ data }) {
  const now = Date.now(), v = parse(data, now);
  if (!v) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ ...shell, justifyContent: 'center', alignItems: 'center' }}>
        <TextWidget text="Salât" style={{ fontSize: 20, color: GOLD, fontWeight: 'bold' }} />
        <TextWidget text="Vakitler için uygulamayı bir kez aç" style={{ fontSize: 12, color: MUTE }} />
      </FlexWidget>
    );
  }
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={(v.next[0] + ' vaktine').toUpperCase()} style={{ fontSize: 11, color: MUTE, letterSpacing: 1.5 }} />
          <TextWidget text={hm(v.next[2])} style={{ fontSize: 34, color: GOLD, fontWeight: 'bold' }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
          <TextWidget text={v.left} style={{ fontSize: 20, color: TXT, fontWeight: 'bold' }} />
          <TextWidget text={'kaldı · ' + ((data && data.place) || '')} maxLines={1} truncate="END" style={{ fontSize: 11, color: MUTE }} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
        {v.todays.map((x) => {
          const on = x[2] === v.next[2];
          return (
            <FlexWidget key={x[1]} style={{ flexDirection: 'column', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 5, borderRadius: 10,
              backgroundColor: on ? '#2A4A3A' : '#00000000', borderWidth: on ? 1 : 0, borderColor: GOLD }}>
              <TextWidget text={x[0] === 'Sabah' ? 'İmsak' : x[0]} style={{ fontSize: 10, color: on ? GOLD : MUTE }} />
              <TextWidget text={hm(x[2])} style={{ fontSize: 12, color: TXT, fontWeight: on ? 'bold' : 'normal' }} />
            </FlexWidget>
          );
        })}
      </FlexWidget>
    </FlexWidget>
  );
}

export function AyetWidget({ data }) {
  const a = data && data.ayet;
  if (!a) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ ...shell, justifyContent: 'center', alignItems: 'center' }}>
        <TextWidget text="Günün ayeti için uygulamayı bir kez aç" style={{ fontSize: 13, color: MUTE }} />
      </FlexWidget>
    );
  }
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}>
      <TextWidget text="GÜNÜN AYETİ" style={{ fontSize: 11, color: GOLD, letterSpacing: 2 }} />
      <TextWidget text={'“' + a.tr + '”'} maxLines={5} truncate="END" style={{ fontSize: 14, color: TXT }} />
      <TextWidget text={a.ref} maxLines={1} style={{ fontSize: 11, color: MUTE }} />
    </FlexWidget>
  );
}
