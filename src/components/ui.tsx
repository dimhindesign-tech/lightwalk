/** Small shared components that follow the design system. */
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { useApp } from '../store';
import { db, type Walk, type Photo } from '../lib/db';
import { fmtDate, fmtDur, fmtKm } from '../lib/geo';
import { scoreWord } from '../lib/lightScore';

export function Sheet({ children, onClose, aboveTabs, className = '' }: { children: ReactNode; onClose?: () => void; aboveTabs?: boolean; className?: string }) {
  return (
    <div className={`sheet glass grain ${aboveTabs ? 'above-tabs' : ''} ${className}`} role="dialog">
      <div className="sheet-grab" />
      {onClose && <button className="icon-btn" style={{ position: 'absolute', right: 8, top: 8 }} onClick={onClose} aria-label="Close"><Icon name="close" /></button>}
      {children}
    </div>
  );
}

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal glass" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function Stat({ k, v }: { k: string; v: ReactNode }) {
  return <div className="stat"><div className="v">{v}</div><div className="k">{k}</div></div>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return <div className="seg">{options.map((o) => <button key={o.v} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.l}</button>)}</div>;
}

/** Object URL for a stored photo blob, revoked on unmount. */
export function usePhotoUrl(p?: Photo | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!p?.blob) return;
    const u = URL.createObjectURL(p.blob); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [p?.id]);
  return url;
}

export function PhotoImg({ p, className, style, onClick }: { p: Photo; className?: string; style?: any; onClick?: () => void }) {
  const url = usePhotoUrl(p);
  return url ? <img src={url} className={className} style={style} onClick={onClick} alt="" draggable={false} /> : <div className={className} style={style} />;
}

/** Walk card: the only place the film-strip motif is used. */
export function WalkCard({ walk, onClick }: { walk: Walk; onClick?: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  useEffect(() => { db.photos.where('walkId').equals(walk.id).sortBy('t').then(setPhotos); }, [walk.id]);
  const frames = Array.from({ length: 4 }, (_, i) => photos[i]);
  return (
    <button className="walk-card" onClick={onClick} style={{ width: '100%', textAlign: 'left' }}>
      <div className="frames">{frames.map((p, i) => p ? <PhotoImg key={p.id} p={p} /> : <div key={i} />)}</div>
      <div className="body">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="edge-code">▸ {String(photos.length).padStart(2, '0')}A · {walk.drawn ? 'DRAWN' : walk.demo ? 'DEMO' : 'LW 400'}</span>
          <span className="t-meta"><Icon name="lock" size={11} /> private</span>
        </div>
        <div className="t-title" style={{ fontSize: 19, marginTop: 4 }}>{walk.title}</div>
        <div className="t-meta" style={{ marginTop: 4 }}>{fmtDate(walk.startedAt)} · {fmtKm(walk.distance)} · {fmtDur(walk.endedAt - walk.startedAt)} · {walk.visitedSpotIds.length} spots · {Math.round(walk.goldenMs / 60000)} min golden</div>
      </div>
    </button>
  );
}

export function LightBanner({ score, phase, sub, onClick }: { score: number | null; phase: string; sub: string; onClick?: () => void }) {
  return (
    <button className="light-banner glass grow" onClick={onClick} style={{ textAlign: 'left' }}>
      <span className="light-dot" />
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="t-label" style={{ display: 'block' }}>{phase}</span>
        <span className="t-meta" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
      </span>
      {score != null && <span style={{ textAlign: 'right' }}><span className="score-ring">{score}</span><span className="t-meta" style={{ display: 'block', fontSize: 9 }}>{scoreWord(score)}</span></span>}
    </button>
  );
}

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast glass">
          <div><b>{t.title}</b>{t.body && <div className="muted" style={{ fontSize: 13 }}>{t.body}</div>}</div>
          {t.xp ? <span className="xp">+{t.xp}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="row" style={{ marginBottom: 16, minHeight: 44 }}>
      {onBack && <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>}
      <div className="t-title grow">{title}</div>
      {right}
    </div>
  );
}
