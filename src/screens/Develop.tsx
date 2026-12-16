/** Signature "Develop" moment after a walk: the best frame develops in a cyanotype tray, then XP. */
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { db, type Photo } from '../lib/db';
import { PhotoImg } from '../components/ui';
import { badgeName } from '../lib/walks';
import { fmtKm, fmtDur } from '../lib/geo';
import { totalXp, levelOf } from '../lib/game';
import type { WalkResult } from '../lib/walks';
import * as haptics from '../services/haptics';

export function Develop({ result }: { result: WalkResult }) {
  const { open, close, setTab } = useApp();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [stage, setStage] = useState(0);
  const [lvl, setLvl] = useState<ReturnType<typeof levelOf> | null>(null);
  const w = result.walk;
  useEffect(() => {
    db.photos.where('walkId').equals(w.id).sortBy('t').then((ps) => setPhoto(ps[ps.length - 1] ?? null));
    totalXp().then((x) => setLvl(levelOf(x)));
    const t1 = setTimeout(() => { setStage(1); haptics.success(); }, 2700);
    return () => clearTimeout(t1);
  }, []);
  return (
    <div className="develop grain" style={{ ['--grain' as any]: 0.09, overflowY: 'auto', justifyContent: stage ? 'flex-start' : 'center', paddingTop: 'calc(var(--sat) + 32px)' }}>
      <div className="t-meta">{stage ? 'Developed' : 'Developing…'}</div>
      <div className="tray">
        {photo ? <PhotoImg p={photo} /> : <div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg,#3a6ea5,#f2b33d)', animation: 'develop-in 2.6s forwards' }} />}
        {!stage && <div className="wash" />}
      </div>
      <div className="t-title" style={{ textAlign: 'center' }}>{w.title}</div>
      <div className="t-meta">{fmtKm(w.distance)} · {fmtDur(w.endedAt - w.startedAt)} · {w.visitedSpotIds.length} spots · {Math.round(w.goldenMs / 60000)} min golden</div>
      {stage > 0 && (
        <div className="fade-in" style={{ width: 'min(100%, 420px)' }}>
          <div className="card col" style={{ gap: 6 }}>
            {result.xpLines.map((l, i) => (
              <div key={i} className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontSize: 14 }}>{l.label}</span><span className="t-dot" style={{ color: 'var(--lime)' }}>{l.xp ? `+${l.xp}` : '—'}</span></div>
            ))}
            <div className="hr" style={{ margin: '6px 0' }} />
            <div className="row" style={{ justifyContent: 'space-between' }}><span className="t-label">Total</span><span className="stat-l" style={{ color: 'var(--lime)' }}>+{w.xp}</span></div>
            {lvl && <><div className="t-meta">Level {lvl.level} · {lvl.into}/{lvl.span} XP</div><div className="progress"><i style={{ width: `${(lvl.into / lvl.span) * 100}%` }} /></div></>}
          </div>
          {result.badges.length > 0 && (
            <div className="card" style={{ marginTop: 8 }}>
              <div className="t-meta">New badge{result.badges.length > 1 ? 's' : ''}</div>
              <div className="row" style={{ flexWrap: 'wrap', marginTop: 6 }}>{result.badges.map((b) => <span key={b} className="chip on">{badgeName(b)}</span>)}</div>
            </div>
          )}
          <div className="col" style={{ marginTop: 12 }}>
            <button className="btn btn-primary btn-block" onClick={() => open({ kind: 'replay', walkId: w.id })}>Replay in 3D</button>
            <div className="row">
              <button className="btn btn-ghost grow" onClick={() => open({ kind: 'poster', walkId: w.id })}>Make poster</button>
              <button className="btn btn-ghost grow" onClick={() => { close(); setTab('walks'); }}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
