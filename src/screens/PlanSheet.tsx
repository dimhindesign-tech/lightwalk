/** Plan a golden (or blue) hour walk from your location or the map centre. */
import { useState } from 'react';
import { useApp } from '../store';
import { Sheet, Seg } from '../components/ui';
import { Icon } from '../components/Icon';
import { planWalk } from '../lib/plan';
import { fmtTime, fmtKm, fmtDur } from '../lib/geo';
import { scoreWord } from '../lib/lightScore';
import { fitTo, getMap } from '../map/controller';

export function PlanSheet() {
  const { close, plan, spots, wx, here, set, setTab, toast } = useApp();
  const [minutes, setMinutes] = useState('60');
  const [phase, setPhase] = useState<'golden' | 'blue'>('golden');
  const [from, setFrom] = useState<'here' | 'map'>(here ? 'here' : 'map');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    const c = getMap()?.getCenter();
    const start: [number, number] = from === 'here' && here ? here : c ? [c.lng, c.lat] : useApp.getState().center;
    const p = await planWalk({ start, spots, minutes: Number(minutes), phase, wx });
    setBusy(false);
    if (!p) { toast({ title: 'No spots nearby', body: 'Move the map to a city, or use "Find spots here".' }); return; }
    set({ plan: p });
    fitTo(p.route.coords);
    if (p.route.approx) toast({ title: 'Route is approximate', body: 'Routing is offline. Straight lines shown.' });
  };

  return (
    <Sheet onClose={close} aboveTabs>
      <div className="t-title" style={{ marginBottom: 12 }}>Plan a walk</div>
      {!plan && (
        <div className="col" style={{ gap: 12 }}>
          <div><div className="t-meta" style={{ marginBottom: 6 }}>Light</div><Seg value={phase} onChange={setPhase} options={[{ v: 'golden', l: 'Golden hour' }, { v: 'blue', l: 'Blue hour' }]} /></div>
          <div><div className="t-meta" style={{ marginBottom: 6 }}>Time</div><Seg value={minutes} onChange={setMinutes} options={[{ v: '45', l: '45 min' }, { v: '60', l: '1 h' }, { v: '90', l: '1½ h' }, { v: '120', l: '2 h' }]} /></div>
          <div><div className="t-meta" style={{ marginBottom: 6 }}>Start</div><Seg value={from} onChange={setFrom} options={[{ v: 'here', l: here ? 'My location' : 'Location off' }, { v: 'map', l: 'Map centre' }]} /></div>
          <button className="btn btn-primary btn-block" onClick={run} disabled={busy || (from === 'here' && !here)}>{busy ? 'Planning…' : 'Plan it'}</button>
        </div>
      )}
      {plan && (
        <>
          <div className="t-meta">Leave {fmtTime(plan.startAt)} · {fmtKm(plan.route.distance)} · {fmtDur(plan.route.duration * 1000)} walking · {plan.phase} {fmtTime(plan.window.start)}–{fmtTime(plan.window.end)}</div>
          <div className="col" style={{ marginTop: 12 }}>
            {plan.stops.map((s, i) => (
              <button key={s.spot.id} className="list-item" onClick={() => useApp.getState().open({ kind: 'spot', id: s.spot.id })}>
                <span className="t-dot" style={{ width: 28, fontSize: 22, color: i === plan.stops.length - 1 ? 'var(--amber)' : 'var(--lime)' }}>{i + 1}</span>
                <span className="grow"><span className="t-label" style={{ display: 'block' }}>{s.spot.name}</span><span className="t-meta">{fmtTime(s.eta)} · {s.reason}</span></span>
                <span className="t-dot accent" style={{ fontSize: 18 }}>{s.score}<span className="t-meta" style={{ display: 'block', fontSize: 8 }}>{scoreWord(s.score)}</span></span>
              </button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-ghost" onClick={() => set({ plan: null })}><Icon name="trash" size={18} /> Clear</button>
            <button className="btn btn-primary grow" onClick={() => setTab('record')}><Icon name="rec" size={18} fill /> Start walk</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
