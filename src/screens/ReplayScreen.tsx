/**
 * 3D replay: the avatar walks the track while sky, light and theme follow the real sun at the
 * walk's own time (plus its weather). Pauses at each photo with a glass photo card.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store';
import { db, type Photo, type Walk } from '../lib/db';
import { Icon } from '../components/Icon';
import { PhotoImg, Seg } from '../components/ui';
import { getMap, setGeo, fc, line, point, avatar, applySun, applyTheme, clearOverlays, fitTo, measureFps } from '../map/controller';
import { bearing, distance, lerp, fmtTime, type LngLat } from '../lib/geo';
import { sunPos, phaseOf } from '../lib/sun';
import { lightScore } from '../lib/lightScore';
import { PHASE_LABEL } from '../hooks';
import { CURATED } from '../lib/spots';
import { historical } from '../lib/weather';

type Cam = 'follow' | 'orbit' | 'top';
const HOLD_MS = 3200;

export function ReplayScreen({ walkId }: { walkId: string }) {
  const { close, settings, setSettings, toast } = useApp();
  const [walk, setWalk] = useState<Walk | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState('60');
  const [cam, setCam] = useState<Cam>('follow');
  const [rt, setRt] = useState(0);               // replay time (epoch ms), UI copy
  const [card, setCard] = useState<Photo | null>(null);
  const S = useRef({ rt: 0, last: 0, hold: 0, heading: 0, nextPhoto: 0, lastUi: 0, lastSun: 0, orbit: 0, cam: 'follow' as Cam, speed: 60, playing: true });
  S.current.cam = cam; S.current.speed = Number(speed); S.current.playing = playing;

  useEffect(() => {
    (async () => {
      const w = await db.walks.get(walkId); if (!w) return;
      const ps = await db.photos.where('walkId').equals(walkId).sortBy('t');
      if (!w.weather) { const m = w.track[Math.floor(w.track.length / 2)]; w.weather = await historical(m.lat, m.lng, new Date(m.t)).catch(() => null); }
      setWalk(w); setPhotos(ps);
      S.current.rt = w.startedAt; S.current.nextPhoto = 0;
    })();
    useApp.setState({ sunOverride: true });
    return () => { clearOverlays(); useApp.setState({ sunOverride: false }); };
  }, [walkId]);

  const coords = useMemo(() => walk?.track.map((p) => [p.lng, p.lat] as LngLat) ?? [], [walk]);

  useEffect(() => {
    if (!walk) return;
    setGeo('track', fc([line(coords)]));
    setGeo('photos', fc(photos.map((p) => point([p.lng, p.lat], { id: p.id }))));
    setGeo('plan', fc([])); setGeo('sun', fc([]));
    avatar.visible = true; avatar.lngLat = coords[0];
    fitTo(coords, 40, { duration: 800 });
    let raf = 0, fpsLow = 0;
    const tr = walk.track;
    const posAt = (t: number) => {
      let lo = 0, hi = tr.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m].t <= t) lo = m; else hi = m; }
      const a = tr[lo], b = tr[hi], k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
      const spd = b.t > a.t ? distance([a.lng, a.lat], [b.lng, b.lat]) / ((b.t - a.t) / 1000) : 0;
      return { p: [lerp(a.lng, b.lng, k), lerp(a.lat, b.lat, k)] as LngLat, i: lo, spd };
    };
    const frame = (now: number) => {
      const s = S.current;
      const dt = s.last ? Math.min(100, now - s.last) : 16; s.last = now;
      if (s.hold > 0) { s.hold -= dt; if (s.hold <= 0) setCard(null); }
      else if (s.playing) s.rt = Math.min(walk.endedAt, s.rt + dt * s.speed);
      // photo moments
      const ph = photos[s.nextPhoto];
      if (ph && s.rt >= ph.t && s.hold <= 0 && s.playing) { s.hold = HOLD_MS; s.nextPhoto++; setCard(ph); avatar.setPose('photo'); }
      const { p, i, spd } = posAt(s.rt);
      // heading: look ~12 points ahead, smoothed
      const ahead = coords[Math.min(coords.length - 1, i + 12)];
      if (distance(p, ahead) > 3) { const target = bearing(p, ahead); const d = ((target - s.heading + 540) % 360) - 180; s.heading = (s.heading + d * 0.08 + 360) % 360; }
      avatar.lngLat = p; avatar.heading = s.heading;
      if (s.hold <= 0) avatar.setPose(s.playing && spd > 0.4 && s.rt < walk.endedAt ? 'walk' : 'idle');
      // camera
      const m = getMap();
      if (m) {
        if (s.cam === 'follow') m.jumpTo({ center: p, bearing: s.heading, pitch: 66, zoom: 17.9 });
        else if (s.cam === 'orbit') { s.orbit = (s.orbit + dt * 0.008) % 360; m.jumpTo({ center: p, bearing: s.orbit, pitch: 60, zoom: 17.5 }); }
        else m.jumpTo({ center: p, bearing: 0, pitch: 0, zoom: 16.2 });
        m.triggerRepaint();
      }
      // sun / theme (every 400 ms)
      if (now - s.lastSun > 400) {
        s.lastSun = now;
        const sp = sunPos(new Date(s.rt), p[1], p[0]);
        const th = phaseOf(sp.altitude);
        if (document.documentElement.dataset.theme !== th) { document.documentElement.dataset.theme = th; useApp.setState({ theme: th }); applyTheme(th); }
        applySun(sp.altitude, sp.azimuth, walk.weather ?? null);
      }
      // progress line + UI (every 150 ms)
      if (now - s.lastUi > 150) { s.lastUi = now; setGeo('progress', fc([line([...coords.slice(0, i + 1), p])])); setRt(s.rt); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // performance guard: suggest low quality if the replay drops below ~24 fps
    const fpsT = setInterval(async () => {
      const fps = await measureFps(2000);
      if (fps < 24 && !useApp.getState().settings.lowQuality) { fpsLow++; if (fpsLow >= 2) { setSettings({ lowQuality: true }); toast({ title: 'Low-quality mode on', body: `Replay was at ${Math.round(fps)} fps. Change it in Me › Settings.` }); } }
    }, 5000);
    return () => { cancelAnimationFrame(raf); clearInterval(fpsT); };
  }, [walk, photos]);

  if (!walk) return <div className="layer"><div className="top-bar"><div className="glass pad-s">Loading replay…</div></div></div>;
  const pos = (rt - walk.startedAt) / Math.max(1, walk.endedAt - walk.startedAt);
  const here = coords[0];
  const sp = sunPos(new Date(rt || walk.startedAt), here[1], here[0]);
  const ls = lightScore(sp.altitude, sp.azimuth, walk.weather ?? null);
  const seek = (v: number) => {
    const t = walk.startedAt + v * (walk.endedAt - walk.startedAt);
    S.current.rt = t; S.current.hold = 0; setCard(null);
    S.current.nextPhoto = photos.findIndex((p) => p.t > t); if (S.current.nextPhoto < 0) S.current.nextPhoto = photos.length;
    setRt(t);
  };
  const spotName = (id?: string | null) => (id ? CURATED.find((s) => s.id === id)?.name ?? 'Spot' : 'Along the way');

  return (
    <div className="layer" style={{ zIndex: 20 }}>
      <div className="top-bar">
        <button className="icon-btn glass" onClick={() => { close(); }} aria-label="Close replay"><Icon name="close" /></button>
        <div className="glass pad-s grow" style={{ borderRadius: 16 }}>
          <div className="t-label" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{walk.title}</div>
          <div className="t-meta">{fmtTime(rt || walk.startedAt)} · {PHASE_LABEL[phaseOf(sp.altitude)]} · sun {sp.altitude.toFixed(1)}°</div>
        </div>
        <div className="glass pad-s" style={{ borderRadius: 16, textAlign: 'center' }}><div className="score-ring">{ls.score}</div><div className="t-meta" style={{ fontSize: 8 }}>Light</div></div>
      </div>
      {card && (
        <div className="glass fade-in" style={{ position: 'absolute', left: 16, right: 16, top: 'calc(var(--sat) + 84px)', padding: 10, borderRadius: 20, maxWidth: 420, margin: '0 auto' }}>
          <div className="photo-frame" style={{ aspectRatio: '4/3' }}><PhotoImg p={card} /></div>
          <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
            <span className="t-label">{spotName(card.spotId)}</span><span className="t-meta">{fmtTime(card.t)}</span>
          </div>
          {card.credit && <div className="t-meta" style={{ fontSize: 9, textTransform: 'none', marginTop: 2 }}>{card.credit}</div>}
        </div>
      )}
      <div className="sheet glass" style={{ padding: 14 }}>
        <div style={{ position: 'relative', height: 30, marginBottom: 4 }}>
          {photos.map((p) => (
            <button key={p.id} onClick={() => seek((p.t - walk.startedAt) / (walk.endedAt - walk.startedAt) - 0.002)}
              style={{ position: 'absolute', left: `calc(${((p.t - walk.startedAt) / (walk.endedAt - walk.startedAt)) * 100}% - 13px)`, top: 0, width: 26, height: 26, borderRadius: 4, overflow: 'hidden', border: '2px solid var(--paper)' }}>
              <PhotoImg p={p} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </button>
          ))}
        </div>
        <input type="range" className="scrub" min={0} max={1} step={0.0005} value={pos} onChange={(e) => seek(+e.target.value)} aria-label="Replay position" />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="icon-btn" style={{ background: 'var(--lime)', color: 'var(--ink)' }} onClick={() => { if (rt >= walk.endedAt) seek(0); setPlaying(!playing); }} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing && rt < walk.endedAt ? 'pause' : 'play'} fill={!playing} /></button>
          <div className="grow"><Seg value={cam} onChange={setCam} options={[{ v: 'follow', l: 'Follow' }, { v: 'orbit', l: 'Orbit' }, { v: 'top', l: 'Top' }]} /></div>
          <button className="chip" onClick={() => setSpeed(speed === '30' ? '60' : speed === '60' ? '120' : '30')}>{speed}×</button>
        </div>
        <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
          <span className="t-meta">{settings.lowQuality ? 'Low quality' : '3D terrain + buildings'}{walk.weather ? '' : ' · no weather, neutral light'}</span>
          <button className="t-meta" style={{ color: 'var(--accent)' }} onClick={() => useApp.getState().open({ kind: 'poster', walkId })}>Poster ›</button>
        </div>
      </div>
    </div>
  );
}
