/**
 * AR sun viewfinder (sensor AR, works on iPhone and Android). Camera + compass + gyro project
 * today's sun path, golden/blue segments and the current sun onto the live view.
 * Fallbacks: no camera → dark background; no compass → message + flat sun-path chart.
 */
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Icon } from '../components/Icon';
import { openViewfinder } from '../services/camera';
import * as compass from '../services/compass';
import { rotation, project, enu, smoothAngle } from '../lib/ar';
import { sunPos, phaseOf } from '../lib/sun';
import { C } from '../lib/tokens';
import { bearing, distance, fmtKm, fmtTime } from '../lib/geo';

type Status = 'ask' | 'running' | 'nocompass' | 'denied';

export function ARScreen({ spotId }: { spotId?: string }) {
  const { close, here, center, spots, settings, setSettings } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>('ask');
  const [camOk, setCamOk] = useState(true);
  const [acc, setAcc] = useState<number | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const pos = here ?? center;
  const spot = spots.find((s) => s.id === spotId);
  const ori = useRef({ a: null as number | null, b: 0, g: 0 });

  const begin = async () => {
    const perm = await compass.requestPermission();
    if (perm !== 'granted') { setStatus(perm === 'denied' ? 'denied' : 'nocompass'); return; }
    try { stopCam.current = await openViewfinder(video.current!); } catch { setCamOk(false); }
    setStatus('running');
  };
  const stopCam = useRef<(() => void) | null>(null);
  useEffect(() => () => stopCam.current?.(), []);

  useEffect(() => {
    if (status !== 'running') return;
    let got = false;
    const off = compass.listen((o) => {
      got = true;
      const r = ori.current;
      r.a = smoothAngle(r.a, o.alpha, 0.2); r.b = r.b + (o.beta - r.b) * 0.2; r.g = r.g + (o.gamma - r.g) * 0.2;
      setAcc(o.accuracy); setHeading(o.heading);
    });
    const t = setTimeout(() => { if (!got) setStatus('nocompass'); }, 2500);
    // path samples for today, every 10 min
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const path = Array.from({ length: 145 }, (_, i) => { const d = new Date(start.getTime() + i * 600000); const sp = sunPos(d, pos[1], pos[0]); return { d, ...sp, ph: phaseOf(sp.altitude) }; });
    let raf = 0;
    const draw = () => {
      const cv = canvas.current!; const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio);
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const r = ori.current;
      if (r.a != null) {
        const R = rotation((r.a + useApp.getState().settings.arOffset + 360) % 360, r.b, r.g);
        const sa = compass.screenAngle();
        const vfov = h > w ? 63 : 48;
        const P = (az: number, alt: number) => project(R, enu(az, alt), w, h, vfov, sa);
        // horizon + compass ticks
        g.strokeStyle = 'rgba(243,241,236,.5)'; g.lineWidth = 1; g.beginPath(); let pen = false;
        for (let az = 0; az <= 360; az += 2) { const q = P(az, 0); if (q) { pen ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); pen = true; } else pen = false; }
        g.stroke();
        g.fillStyle = C.paper; g.font = '11px "Space Mono", monospace'; g.textAlign = 'center';
        ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((l, i) => { const q = P(i * 45, 0); if (q) g.fillText(l, q[0], q[1] + 16); });
        // sun path, coloured by phase
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i]; if (b.altitude < -8) continue;
          const qa = P(a.azimuth, a.altitude), qb = P(b.azimuth, b.altitude); if (!qa || !qb) continue;
          g.strokeStyle = b.ph === 'golden' ? C.amber : b.ph === 'blue' ? C.cyan300 : b.ph === 'day' ? 'rgba(243,241,236,.7)' : 'rgba(185,166,232,.4)';
          g.lineWidth = b.ph === 'golden' ? 5 : 2.5; g.beginPath(); g.moveTo(qa[0], qa[1]); g.lineTo(qb[0], qb[1]); g.stroke();
          if (b.d.getMinutes() === 0 && b.altitude > -6) { g.fillStyle = C.paper; g.beginPath(); g.arc(qb[0], qb[1], 2.5, 0, 7); g.fill(); g.fillText(fmtTime(b.d), qb[0], qb[1] - 8); }
        }
        // sun now
        const s = sunPos(new Date(), pos[1], pos[0]);
        const q = P(s.azimuth, s.altitude);
        if (q) { const gr = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], 40); gr.addColorStop(0, 'rgba(255,230,160,1)'); gr.addColorStop(1, 'rgba(242,179,61,0)'); g.fillStyle = gr; g.beginPath(); g.arc(q[0], q[1], 40, 0, 7); g.fill(); }
        // target spot direction
        if (spot) { const brg = bearing(pos, [spot.lng, spot.lat]); const t = P(brg, 0); if (t) { g.fillStyle = C.lime; g.beginPath(); g.moveTo(t[0], t[1] - 22); g.lineTo(t[0] - 9, t[1] - 38); g.lineTo(t[0] + 9, t[1] - 38); g.fill(); g.fillText(`${spot.name.slice(0, 26)} · ${fmtKm(distance(pos, [spot.lng, spot.lat]))}`, t[0], t[1] - 44); } }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { off(); clearTimeout(t); cancelAnimationFrame(raf); };
  }, [status]);

  const poorCal = acc != null && (acc < 0 || acc > 15);
  return (
    <div className="ar">
      <video ref={video} playsInline muted style={{ display: camOk ? 'block' : 'none' }} />
      <canvas ref={canvas} />
      <div className="top-bar" style={{ zIndex: 2 }}>
        <button className="icon-btn glass" onClick={close} aria-label="Close AR"><Icon name="close" /></button>
        <div className="glass pad-s grow" style={{ borderRadius: 16 }}>
          <div className="t-label">Sun path · today</div>
          <div className="t-meta">{heading != null ? `Heading ${Math.round(heading)}°` : 'Point the phone at the sky'}{poorCal ? ' · calibrate: move in a figure 8' : ''}</div>
        </div>
      </div>
      {status === 'ask' && (
        <div className="sheet glass" style={{ zIndex: 2 }}>
          <div className="t-title">AR viewfinder</div>
          <p className="muted" style={{ fontSize: 14 }}>Shows where the sun will be today, with golden hour in amber and blue hour in blue. Needs the camera and motion sensors.</p>
          <button className="btn btn-primary btn-block" onClick={begin}>Allow camera and compass</button>
        </div>
      )}
      {(status === 'nocompass' || status === 'denied') && (
        <div className="sheet glass" style={{ zIndex: 2 }}>
          <div className="t-title">AR is off on this device</div>
          <p className="muted" style={{ fontSize: 14 }}>{status === 'denied' ? 'Motion access was declined.' : 'No compass found (common on laptops and some browsers).'} Here is today’s sun path instead.</p>
          <SunDial lat={pos[1]} lng={pos[0]} />
        </div>
      )}
      {status === 'running' && (
        <div className="sheet glass" style={{ zIndex: 2, padding: 12 }}>
          <div className="t-meta">Align offset {settings.arOffset}° · use if the sun is off</div>
          <input className="scrub" type="range" min={-30} max={30} value={settings.arOffset} onChange={(e) => setSettings({ arOffset: +e.target.value })} />
          {!camOk && <div className="t-meta" style={{ color: 'var(--amber)' }}>Camera unavailable · overlay only</div>}
        </div>
      )}
    </div>
  );
}

/** Flat polar chart of today's sun path (AR fallback). */
function SunDial({ lat, lng }: { lat: number; lng: number }) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const pts = Array.from({ length: 145 }, (_, i) => { const d = new Date(start.getTime() + i * 600000); return { d, ...sunPos(d, lat, lng) }; }).filter((p) => p.altitude > -6);
  const xy = (az: number, alt: number) => { const r = 90 * (1 - Math.max(0, alt) / 90); const a = (az * Math.PI) / 180; return [100 + r * Math.sin(a), 100 - r * Math.cos(a)]; };
  return (
    <svg viewBox="0 0 200 200" width="100%" style={{ maxWidth: 280, display: 'block', margin: '8px auto' }}>
      {[90, 60, 30].map((r) => <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="rgba(243,241,236,.15)" />)}
      {['N', 'E', 'S', 'W'].map((l, i) => { const [x, y] = xy(i * 90, -2); return <text key={l} x={x} y={y} fill="rgba(243,241,236,.6)" fontSize="9" textAnchor="middle" dominantBaseline="middle" fontFamily="Space Mono">{l}</text>; })}
      {pts.slice(1).map((p, i) => { const a = pts[i]; const [x1, y1] = xy(a.azimuth, a.altitude), [x2, y2] = xy(p.azimuth, p.altitude); const c = p.altitude >= 6 ? '#f3f1ec' : p.altitude >= -4 ? C.amber : C.cyan300; return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={p.altitude < 6 ? 3 : 1.5} />; })}
    </svg>
  );
}
