/** Map tab: live light banner, quick actions, plan summary. */
import { useState } from 'react';
import { useApp } from '../store';
import { useLightNow, PHASE_LABEL, untilText } from '../hooks';
import { Icon } from '../components/Icon';
import { LightBanner } from '../components/ui';
import { getMap, fitTo } from '../map/controller';
import { findSpotsOSM, allSpots } from '../lib/spots';
import { fmtTime, fmtKm, fmtDur } from '../lib/geo';
import * as geo from '../services/geolocation';
import { useRec } from '../lib/recorder';

export function MapScreen() {
  const L = useLightNow();
  const { open, plan, settings, setSettings, toast, setTab, overlay } = useApp();
  const rec = useRec((s) => s.state);
  const [busy, setBusy] = useState(false);
  const sub = L.phase === 'golden' ? `Now · ends ${L.nextGolden ? fmtTime(L.nextGolden.end) : ''}` :
    L.nextGolden ? `Golden ${untilText(L.nextGolden.start, L.now)} · ${fmtTime(L.nextGolden.start)}` : 'No golden hour soon';

  const findHere = async () => {
    const m = getMap(); if (!m) return;
    if (m.getZoom() < 13) { toast({ title: 'Zoom in to search', body: 'Pick a neighbourhood first.' }); return; }
    setBusy(true);
    try {
      const b = m.getBounds();
      const found = await findSpotsOSM([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      useApp.setState({ spots: await allSpots() });
      toast({ title: `${found.length} spots found`, body: 'From OpenStreetMap. Unsafe places are left out.' });
    } catch { toast({ title: 'Search failed', body: 'Offline or the map server is busy.' }); }
    setBusy(false);
  };

  const locate = async () => {
    const f = await geo.currentPosition();
    if (!f) { toast({ title: 'No location', body: 'Allow location, or plan from the map centre.' }); return; }
    useApp.setState({ here: [f.lng, f.lat], hereAcc: f.acc });
    getMap()?.flyTo({ center: [f.lng, f.lat], zoom: 16, pitch: 55 });
  };

  return (
    <div className="layer">
      <div className="top-bar">
        <LightBanner score={L.score} phase={PHASE_LABEL[L.phase]} sub={sub} onClick={() => setTab('light')} />
        <button className="icon-btn glass" onClick={() => open({ kind: 'ar' })} aria-label="AR sun viewfinder"><Icon name="ar" /></button>
      </div>
      <div className="chips" style={{ position: 'absolute', top: 'calc(var(--sat) + 76px)', left: 'calc(var(--sal) + 16px)', right: 16 }}>
        <button className="chip on" onClick={() => open({ kind: 'plan' })}><Icon name="route" size={16} /> Plan a golden walk</button>
        <button className="chip glass" onClick={findHere} disabled={busy}><Icon name="search" size={16} /> {busy ? 'Searching…' : 'Find spots here'}</button>
        <button className={`chip ${settings.fog ? 'on' : 'glass'}`} onClick={() => setSettings({ fog: !settings.fog })}><Icon name="layers" size={16} /> Explored</button>
        <button className="chip glass" onClick={() => open({ kind: 'offline' })}><Icon name="download" size={16} /> Offline</button>
      </div>
      <div style={{ position: 'absolute', right: 'calc(var(--sar) + 16px)', bottom: `calc(var(--tabbar-h) + var(--sab) + ${plan ? 150 : 40}px)`, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button className="icon-btn glass" onClick={locate} aria-label="My location"><Icon name="locate" /></button>
      </div>
      {plan && !overlay && (
        <div className="sheet glass above-tabs fade-in" style={{ padding: 14 }}>
          <div className="row">
            <div className="grow">
              <div className="t-meta">Planned · {plan.phase} hour</div>
              <div className="t-label" style={{ fontSize: 15 }}>{plan.stops.length} spots · {fmtKm(plan.route.distance)} · {fmtDur(plan.route.duration * 1000 + plan.stops.length * 6 * 60000)}</div>
              <div className="t-meta">Leave at {fmtTime(plan.startAt)} · finale {fmtTime(plan.stops[plan.stops.length - 1].eta)}</div>
            </div>
            <button className="btn btn-ghost btn-s" onClick={() => { open({ kind: 'plan' }); fitTo(plan.route.coords); }}>Details</button>
            {rec === 'idle' && <button className="btn btn-primary btn-s" onClick={() => setTab('record')}>Start</button>}
          </div>
        </div>
      )}
    </div>
  );
}
