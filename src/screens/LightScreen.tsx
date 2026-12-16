/** Light tab: today's light timeline, next windows, hourly light score (thermal ramp), moon, alerts. */
import { useMemo } from 'react';
import { useApp } from '../store';
import { useLightNow, PHASE_LABEL, untilText } from '../hooks';
import { lightWindows, sunTimes, sunPos, moon } from '../lib/sun';
import { lightScore, scoreWord } from '../lib/lightScore';
import { wxLabel, pickHour } from '../lib/weather';
import { fmtTime, compass } from '../lib/geo';
import { Toggle } from '../components/ui';
import { Icon } from '../components/Icon';
import { C } from '../lib/tokens';
import * as notifications from '../services/notifications';

const ramp = (s: number) => C.thermal[Math.min(5, Math.floor((s / 100) * 6))];

export function LightScreen() {
  const L = useLightNow();
  const { wx, wxOk, settings, setSettings, open, toast } = useApp();
  const [lng, lat] = L.here;
  const day = useMemo(() => {
    const start = new Date(L.now); start.setHours(0, 0, 0, 0);
    const samples = Array.from({ length: 145 }, (_, i) => { const d = new Date(start.getTime() + i * 600000); return { d, alt: sunPos(d, lat, lng).altitude }; });
    return { start, samples, windows: lightWindows(L.now, lat, lng), times: sunTimes(L.now, lat, lng) };
  }, [L.now.getHours(), lat.toFixed(2), lng.toFixed(2)]);
  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => {
    const d = new Date(L.now); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + i);
    const sp = sunPos(d, lat, lng); const w = pickHour(wx, d);
    return { d, sp, w, ls: lightScore(sp.altitude, sp.azimuth, w) };
  }), [L.now.getHours(), wx, lat.toFixed(2)]);
  const m = moon(L.now, lat, lng);
  const nowX = ((L.now.getTime() - day.start.getTime()) / 86400000) * 100;

  return (
    <div className="screen">
      <div className="t-meta">{PHASE_LABEL[L.phase]} · sun {L.sun.altitude.toFixed(1)}° {compass(L.sun.azimuth)}</div>
      <div className="row" style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div className="t-display">Light</div>
        <div style={{ textAlign: 'right' }}><div className="stat-xl accent">{L.score}</div><div className="t-meta">{scoreWord(L.score)} now</div></div>
      </div>
      <div className="t-meta" style={{ marginTop: 4, textTransform: 'none' }}>{L.reason}{L.wxNow ? ` · ${wxLabel(L.wxNow.code)} ${Math.round(L.wxNow.temp)}°, cloud ${L.wxNow.cloud}%` : ''}</div>

      {/* day timeline: sun altitude curve coloured by phase */}
      <div className="card" style={{ marginTop: 16, padding: 12 }}>
        <svg viewBox="0 0 144 50" width="100%" height="90" preserveAspectRatio="none" aria-label="Sun altitude today">
          <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
            {day.samples.map((s, i) => <stop key={i} offset={`${(i / 144) * 100}%`} stopColor={s.alt >= 6 ? '#6b6a66' : s.alt >= -4 ? C.amber : s.alt >= -6 ? C.cyan300 : C.thermal[0]} />)}
          </linearGradient></defs>
          <line x1="0" x2="144" y1="30" y2="30" stroke="rgba(243,241,236,.2)" strokeWidth=".3" />
          <polyline fill="none" stroke="url(#g)" strokeWidth="1.6" points={day.samples.map((s, i) => `${i},${30 - Math.max(-25, Math.min(65, s.alt)) * 0.42}`).join(' ')} />
          <line x1={nowX * 1.44} x2={nowX * 1.44} y1="0" y2="50" stroke={C.lime} strokeWidth=".5" />
        </svg>
        <div className="row t-meta" style={{ justifyContent: 'space-between' }}><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      </div>

      <div className="grid-2" style={{ marginTop: 12 }}>
        {day.windows.map((w, i) => (
          <div key={i} className="stat" style={{ borderLeft: `3px solid ${w.phase === 'golden' ? C.amber : C.cyan300}` }}>
            <div className="k">{w.kind} {w.phase}</div>
            <div className="v" style={{ fontSize: 20 }}>{fmtTime(w.start)}–{fmtTime(w.end)}</div>
          </div>
        ))}
        <div className="stat"><div className="k">Sunrise</div><div className="v" style={{ fontSize: 20 }}>{day.times.sunrise ? fmtTime(day.times.sunrise) : '—'}</div></div>
        <div className="stat"><div className="k">Sunset</div><div className="v" style={{ fontSize: 20 }}>{day.times.sunset ? fmtTime(day.times.sunset) : '—'}</div></div>
      </div>

      <div className="card row" style={{ marginTop: 12 }}>
        <Icon name="bell" />
        <div className="grow"><div className="t-label">Golden hour alert</div><div className="t-meta">{L.nextGolden ? `Next ${untilText(L.nextGolden.start, L.now)} · ${fmtTime(L.nextGolden.start)}` : '—'} · 20 min before, while the app is open</div></div>
        <Toggle label="Golden hour alert" on={settings.alerts} onChange={async (v) => { if (v) await notifications.request(); setSettings({ alerts: v }); toast({ title: v ? 'Alert on' : 'Alert off' }); }} />
      </div>
      <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => open({ kind: 'ar' })}><Icon name="ar" size={18} /> See the sun's path in AR</button>

      <div className="section-h"><span className="t-label">Next 24 hours</span><span className="t-meta">{wxOk ? 'Open-Meteo' : 'No weather · sun only'}</span></div>
      <div className="col" style={{ gap: 4 }}>
        {hours.map(({ d, sp, w, ls }) => (
          <div key={d.getTime()} className="row" style={{ gap: 10 }}>
            <span className="t-readout" style={{ width: 44 }}>{fmtTime(d)}</span>
            <span className="grow progress" style={{ height: 10 }}><i style={{ width: `${Math.max(3, ls.score)}%`, background: ramp(ls.score) }} /></span>
            <span className="t-dot" style={{ width: 28, textAlign: 'right' }}>{ls.score}</span>
            <span className="t-meta" style={{ width: 82, textAlign: 'right' }}>{w ? `${wxLabel(w.code).slice(0, 10)}` : sp.altitude > 0 ? `${Math.round(sp.altitude)}°` : '—'}</span>
          </div>
        ))}
      </div>
      <div className="card row" style={{ marginTop: 16 }}>
        <span className="t-dot" style={{ fontSize: 28, color: C.lilac }}>{Math.round(m.fraction * 100)}%</span>
        <div><div className="t-label">Moon</div><div className="t-meta">{m.altitude > 0 ? `Up · ${Math.round(m.altitude)}° ${compass(m.azimuth)}` : 'Below the horizon'}</div></div>
      </div>
      <div className="t-meta" style={{ marginTop: 16, fontSize: 9, textTransform: 'none' }}>Weather: Open-Meteo (CC BY 4.0), non-commercial tier. Light score = sun height × clouds, haze, rain and direction.</div>
    </div>
  );
}
