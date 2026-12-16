/** Walks tab: your walks as film-strip cards, plus the demo walk. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../store';
import { db } from '../lib/db';
import { WalkCard } from '../components/ui';
import { Icon } from '../components/Icon';
import { createDemoWalk } from '../lib/demo';
import { fmtKm } from '../lib/geo';

export function WalksScreen() {
  const walks = useLiveQuery(() => db.walks.orderBy('startedAt').reverse().toArray(), []);
  const { open, toast } = useApp();
  const [step, setStep] = useState<string | null>(null);
  const hasDemo = walks?.some((w) => w.demo);
  const total = walks?.reduce((s, w) => s + w.distance, 0) ?? 0;
  const demo = async () => {
    setStep('Starting');
    try {
      const res = await createDemoWalk(setStep);
      open({ kind: 'develop', result: res });
    } catch (e) { console.error(e); toast({ title: 'Demo failed', body: String(e) }); }
    setStep(null);
  };
  return (
    <div className="screen">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div><div className="t-meta">Your walks · private</div><div className="t-display">Walks</div></div>
        <div style={{ textAlign: 'right' }}><div className="stat-l">{walks?.length ?? 0}</div><div className="t-meta">{fmtKm(total)}</div></div>
      </div>
      <div className="spacer" />
      {!hasDemo && (
        <button className="card row" style={{ width: '100%', textAlign: 'left', marginBottom: 12, borderColor: 'var(--amber)' }} onClick={demo} disabled={!!step}>
          <span className="light-dot" />
          <span className="grow"><span className="t-label" style={{ display: 'block' }}>{step ? `${step}…` : 'Load the demo walk'}</span><span className="t-meta">Alfama at last light · Lisbon · 5 spots · golden hour</span></span>
          <Icon name="plus" />
        </button>
      )}
      {walks && walks.length === 0 && <div className="empty">No walks yet. Record one from the centre button, or load the demo.</div>}
      <div className="col" style={{ gap: 12 }}>
        {walks?.map((w) => <WalkCard key={w.id} walk={w} onClick={() => open({ kind: 'walk', walkId: w.id })} />)}
      </div>
    </div>
  );
}
