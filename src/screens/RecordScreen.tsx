/**
 * Record tab. Idle: start with GPS, simulate (testing), or draw a route (no-GPS fallback).
 * Recording: HUD, next checkpoint, photo button, pocket mode; the avatar walks at your position.
 */
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Icon } from '../components/Icon';
import { useRec, start, pause, resume, finish, discard, addPhoto, setPocket, onTrackChange, onCheckpoint, saveDrawn, getTrack } from '../lib/recorder';
import { getMap, setGeo, fc, line, point, avatar, fitTo } from '../map/controller';
import { pickPhoto } from '../services/camera';
import { distance, bearing, fmtKm, compass, type LngLat } from '../lib/geo';
import { XP } from '../lib/game';
import { WAYPOINTS } from '../lib/demo';
import { useLightNow, PHASE_LABEL } from '../hooks';
import * as geo from '../services/geolocation';
import { supported as wakeSupported } from '../services/wakeLock';

const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/** Checkpoint toasts, mounted at app level so they show on any tab. */
export function RecEvents() {
  const toast = useApp((s) => s.toast);
  useEffect(() => onCheckpoint((e) => {
    if (e.type === 'arrive') toast({ title: `Arrived · ${e.spot.name}`, body: 'Stay 45 s or take a photo.' });
    if (e.type === 'visit') toast({ title: `Visited · ${e.spot.name}`, xp: XP.visit });
    if (e.type === 'linger') toast({ title: 'Lingering pays', body: 'Slow looking bonus', xp: XP.linger });
  }), []);
  // keep track line + avatar on the map
  useEffect(() => {
    onTrackChange((t) => {
      const coords = t.map((p) => [p.lng, p.lat] as LngLat);
      setGeo('progress', fc([line(coords)]));
      const last = coords[coords.length - 1], prev = coords[Math.max(0, coords.length - 4)];
      avatar.visible = true; avatar.lngLat = last;
      if (prev && distance(prev, last) > 2) avatar.heading = bearing(prev, last);
      const moving = (t[t.length - 1]?.spd ?? 1) > 0.4;
      avatar.setPose(moving ? 'walk' : 'idle');
      if (useApp.getState().tab === 'record') getMap()?.easeTo({ center: last, duration: 400 });
      getMap()?.triggerRepaint();
    });
    return () => onTrackChange(null);
  }, []);
  return null;
}

export function RecordScreen() {
  const R = useRec();
  const { plan, spots, wx, open, toast, here } = useApp();
  const L = useLightNow();
  const [drawing, setDrawing] = useState<LngLat[] | null>(null);
  const [gpsOk, setGpsOk] = useState<boolean | null>(null);
  const drawRef = useRef<LngLat[] | null>(null);
  drawRef.current = drawing;

  useEffect(() => { if (R.state === 'idle') geo.currentPosition(5000).then((f) => setGpsOk(!!f)); }, [R.state]);

  // manual drawing: tap the map to add points
  useEffect(() => {
    const m = getMap(); if (!m || !drawing) return;
    const onClick = (e: any) => setDrawing([...(drawRef.current ?? []), [e.lngLat.lng, e.lngLat.lat]]);
    m.on('click', onClick);
    return () => { m.off('click', onClick); };
  }, [!!drawing]);
  useEffect(() => { if (drawing) setGeo('draw', fc([line(drawing), ...drawing.map((p) => point(p))])); else setGeo('draw', fc([])); }, [drawing]);

  const candidates = () => {
    const c = here ?? useApp.getState().center;
    const near = spots.filter((s) => distance(c, [s.lng, s.lat]) < 4000);
    const planned = plan?.stops.map((s) => s.spot) ?? [];
    return [...new Map([...planned, ...near].map((s) => [s.id, s])).values()];
  };
  const begin = async (simulate: boolean) => {
    const path: LngLat[] | null = simulate ? (plan ? plan.route.coords : WAYPOINTS) : null;
    const list = simulate && !plan ? spots.filter((s) => distance(WAYPOINTS[0], [s.lng, s.lat]) < 2000) : candidates();
    setGeo('progress', fc([]));
    await start({ spots: list, planned: plan?.stops.map((s) => s.spot.id) ?? [], simulate: path });
    if (path) fitTo(path, 40, { pitch: 60, maxZoom: 16.5 });
    if (!wakeSupported()) toast({ title: 'Keep the screen on', body: 'This browser may stop GPS when the screen locks.' });
  };
  const end = async () => {
    const title = prompt('Name this walk', `Walk · ${new Date().toLocaleDateString([], { weekday: 'long' })} ${PHASE_LABEL[L.phase].toLowerCase()}`) ?? 'Photo walk';
    const res = await finish(title, wx);
    avatar.setPose('idle');
    if (!res) { toast({ title: 'Too short to save' }); return; }
    useApp.setState({ plan: null });
    open({ kind: 'develop', result: res });
  };
  const photo = async () => {
    const f = await pickPhoto(true);
    if (!f) return;
    const r = await addPhoto(f);
    if (!r) toast({ title: 'Photo not placed', body: 'Waiting for a GPS fix.' });
    else toast({ title: r.spot ? `Photo at ${r.spot.name}` : 'Photo pinned', xp: XP.photo });
  };

  // next planned checkpoint
  const last = R.last ? [R.last.lng, R.last.lat] as LngLat : null;
  const next = plan?.stops.find((s) => !R.visited.includes(s.spot.id));
  const nextD = next && last ? distance(last, [next.spot.lng, next.spot.lat]) : null;

  if (R.pocket) return (
    <div className="layer" style={{ background: '#000', zIndex: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }} onDoubleClick={() => setPocket(false)}>
      <span className="rec-dot" />
      <div className="stat-l" style={{ color: '#555' }}>{fmtKm(R.distance)}</div>
      <div className="t-meta" style={{ color: '#444' }}>Recording · double-tap to wake</div>
      <button className="btn btn-ghost btn-s" style={{ opacity: 0.4 }} onClick={() => setPocket(false)}>Wake</button>
    </div>
  );

  if (drawing) return (
    <div className="layer">
      <div className="top-bar"><div className="glass pad-s grow"><div className="t-label">Draw your route</div><div className="t-meta">Tap the map along the way you walked · {drawing.length} points</div></div></div>
      <div className="sheet glass above-tabs" style={{ padding: 14 }}>
        <div className="row">
          <button className="btn btn-ghost btn-s" onClick={() => setDrawing(null)}>Cancel</button>
          <button className="btn btn-ghost btn-s" onClick={() => setDrawing(drawing.slice(0, -1))} disabled={!drawing.length}>Undo</button>
          <button className="btn btn-primary btn-s grow" disabled={drawing.length < 2} onClick={async () => {
            const res = await saveDrawn(drawing, prompt('Name this walk', 'Drawn walk') ?? 'Drawn walk', new Date(Date.now() - 3600000));
            setDrawing(null);
            if (res) open({ kind: 'develop', result: res });
          }}>Save walk</button>
        </div>
        <div className="t-meta" style={{ marginTop: 8 }}>Drawn walks earn no XP.</div>
      </div>
    </div>
  );

  if (R.state === 'idle') return (
    <div className="layer">
      <div className="sheet glass grain above-tabs">
        <div className="t-title">Record a walk</div>
        <p className="muted" style={{ margin: '6px 0 14px', fontSize: 14 }}>
          {plan ? `Following your plan: ${plan.stops.length} spots, finale at ${plan.stops[plan.stops.length - 1].spot.name}.` : 'Free walk. Any spot you stop at counts.'}
          {' '}Keep the screen on; use pocket mode to save battery.
        </p>
        <div className="col">
          <button className="btn btn-primary btn-block" onClick={() => begin(false)} disabled={gpsOk === false}><Icon name="rec" size={18} fill /> Start recording</button>
          {gpsOk === false && <div className="t-meta" style={{ color: 'var(--amber)' }}>No GPS. Allow location, or draw your route instead.</div>}
          <div className="row">
            <button className="btn btn-ghost grow" onClick={() => setDrawing([])}><Icon name="draw" size={18} /> Draw route</button>
            <button className="btn btn-ghost grow" onClick={() => begin(true)}><Icon name="sim" size={18} /> Simulate</button>
          </div>
          <div className="t-meta" style={{ fontSize: 9 }}>Simulate replays {plan ? 'your plan' : 'the Alfama demo route'} at 8× speed, for trying the app indoors.</div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="layer">
      <div className="top-bar">
        <div className="hud glass grow">
          <div><div className="row"><span className="rec-dot" /><span className="hud v">{clock(R.elapsed)}</span></div><div className="k">{R.state === 'paused' ? 'Paused' : R.simulated ? 'Simulated' : 'Recording'}</div></div>
          <div><div className="v">{fmtKm(R.distance)}</div><div className="k">Distance</div></div>
          <div><div className="v">{R.visited.length}{R.planned.length ? `/${R.planned.length}` : ''}</div><div className="k">Spots</div></div>
          <div><div className="v accent">{L.score}</div><div className="k">{PHASE_LABEL[L.phase]}</div></div>
        </div>
      </div>
      {R.gpsMsg && <div className="glass pad-s t-label" style={{ position: 'absolute', top: 'calc(var(--sat) + 90px)', left: 16, right: 16, color: 'var(--amber)' }}>{R.gpsMsg}</div>}
      {next && nextD != null && (
        <div className="glass pad-s" style={{ position: 'absolute', left: 16, right: 16, top: 'calc(var(--sat) + 92px)', borderRadius: 16 }}>
          <div className="t-meta">Next · {fmtKm(nextD)} {compass(bearing(last!, [next.spot.lng, next.spot.lat]))}</div>
          <div className="t-label">{next.spot.name}</div>
        </div>
      )}
      <div className="sheet glass above-tabs" style={{ padding: 12 }}>
        <div className="row">
          <button className="icon-btn" style={{ background: 'var(--paper-08)' }} onClick={() => setPocket(true)} aria-label="Pocket mode"><Icon name="pocket" /></button>
          <button className="icon-btn" style={{ background: 'var(--paper-08)' }} onClick={() => (R.state === 'paused' ? resume() : pause())} aria-label={R.state === 'paused' ? 'Resume' : 'Pause'}><Icon name={R.state === 'paused' ? 'play' : 'pause'} /></button>
          <button className="btn btn-primary grow" onClick={photo}><Icon name="camera" size={18} /> Photo{R.photos ? ` · ${R.photos}` : ''}</button>
          <button className="btn btn-ghost" onClick={end}><Icon name="flag" size={18} /> Finish</button>
        </div>
        <button className="t-meta" style={{ marginTop: 8 }} onClick={() => { if (confirm('Discard this walk?')) { discard(); setGeo('progress', fc([])); avatar.visible = false; } }}>Discard</button>
        <span className="t-meta"> · {getTrack().length} points{R.acc ? ` · ±${Math.round(R.acc)} m` : ''}</span>
      </div>
    </div>
  );
}
