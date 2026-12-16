/** One walk: stats, photos, replay, poster, GPX export, delete. */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../store';
import { db, type Photo } from '../lib/db';
import { Header, Stat, PhotoImg, Modal } from '../components/ui';
import { Icon } from '../components/Icon';
import { fmtDate, fmtDur, fmtKm, fmtTime } from '../lib/geo';
import { badgeName, toggleChallengePhoto, trimPrivacy } from '../lib/walks';
import { toGpx } from '../lib/gpx';
import { shareOrDownload } from '../lib/poster';
import { stripMetadata } from '../services/camera';
import { currentChallenge } from '../lib/game';
import { wxLabel } from '../lib/weather';
import { CURATED } from '../lib/spots';

export function WalkDetail({ walkId }: { walkId: string }) {
  const { close, open, settings, toast } = useApp();
  const walk = useLiveQuery(() => db.walks.get(walkId), [walkId]);
  const photos = useLiveQuery(() => db.photos.where('walkId').equals(walkId).sortBy('t'), [walkId]) ?? [];
  const [view, setView] = useState<Photo | null>(null);
  const ch = currentChallenge();
  const [chal, setChal] = useState<string[]>([]);
  useEffect(() => { db.kv.get(`challenge-${ch.week}`).then((r) => setChal(r?.value?.photos ?? [])); }, [view]);
  if (!walk) return <div className="screen no-tabs" />;
  const spotName = (id?: string | null) => (id ? CURATED.find((s) => s.id === id)?.name ?? 'Spot' : null);

  const gpx = async () => {
    const tr = trimPrivacy(walk.track, settings.zones);
    await shareOrDownload(toGpx(walk.title, tr, photos), `${walk.title.replace(/\W+/g, '-')}.gpx`);
  };
  const del = async () => {
    if (!confirm('Delete this walk and its photos? XP already earned stays.')) return;
    await db.photos.where('walkId').equals(walk.id).delete();
    await db.walks.delete(walk.id);
    close();
  };
  const sharePhoto = async (p: Photo) => {
    const blob = settings.stripGps ? await stripMetadata(p.blob) : p.blob;
    await shareOrDownload(blob, `lightwalk-${p.id}.jpg`);
  };

  return (
    <div className="screen no-tabs">
      <Header title="" onBack={close} right={<span className="t-meta"><Icon name="lock" size={12} /> Private</span>} />
      <div className="t-meta">{fmtDate(walk.startedAt)} · {fmtTime(walk.startedAt)}–{fmtTime(walk.endedAt)}{walk.weather ? ` · ${wxLabel(walk.weather.code)} ${Math.round(walk.weather.temp)}°` : ''}</div>
      <div className="t-display" style={{ fontSize: 34, lineHeight: '38px', margin: '4px 0 16px' }}>{walk.title}</div>
      <div className="grid-2">
        <Stat k="Distance" v={fmtKm(walk.distance)} />
        <Stat k="Time" v={fmtDur(walk.endedAt - walk.startedAt)} />
        <Stat k="Spots" v={`${walk.visitedSpotIds.length}${walk.plannedSpotIds.length ? '/' + walk.plannedSpotIds.length : ''}`} />
        <Stat k="Golden / blue" v={`${Math.round(walk.goldenMs / 60000)}/${Math.round(walk.blueMs / 60000)}m`} />
      </div>
      <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
        <span className="chip" style={{ color: 'var(--lime)' }}>+{walk.xp} XP</span>
        {walk.badges.map((b) => <span key={b} className="chip">{badgeName(b)}</span>)}
        {walk.drawn && <span className="chip">Drawn route</span>}
      </div>
      <div className="col" style={{ marginTop: 16 }}>
        <button className="btn btn-primary btn-block" onClick={() => open({ kind: 'replay', walkId })}><Icon name="play" size={18} fill /> Replay in 3D</button>
        <div className="row">
          <button className="btn btn-ghost grow" onClick={() => open({ kind: 'poster', walkId })}><Icon name="poster" size={18} /> Poster</button>
          <button className="btn btn-ghost grow" onClick={gpx}><Icon name="download" size={18} /> GPX</button>
          <button className="icon-btn" style={{ background: 'var(--paper-08)' }} onClick={del} aria-label="Delete walk"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="section-h"><span className="t-label">Photos · {photos.length}</span><span className="t-meta">Tap for details</span></div>
      {photos.length === 0 && <div className="t-meta">No photos on this walk.</div>}
      <div className="grid-3">
        {photos.map((p) => (
          <button key={p.id} className="photo-frame" style={{ aspectRatio: '1', position: 'relative' }} onClick={() => setView(p)}>
            <PhotoImg p={p} />
            {chal.includes(p.id) && <span className="chip on" style={{ position: 'absolute', left: 4, bottom: 4, height: 20, fontSize: 9, padding: '0 6px' }}>Challenge</span>}
          </button>
        ))}
      </div>
      {view && (
        <Modal onClose={() => setView(null)}>
          <div className="photo-frame" style={{ maxHeight: '55vh' }}><PhotoImg p={view} style={{ width: '100%', height: 'auto', maxHeight: '55vh', objectFit: 'contain' }} /></div>
          <div className="t-label" style={{ marginTop: 12 }}>{spotName(view.spotId) ?? 'Along the way'} · {fmtTime(view.t)}</div>
          {view.credit && <div className="t-meta" style={{ marginTop: 4, textTransform: 'none' }}>{view.credit}</div>}
          {view.camera && <div className="t-meta">{view.camera}</div>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn btn-ghost grow" onClick={async () => { const r = await toggleChallengePhoto(view.id); toast({ title: r.done ? `Challenge complete: ${ch.title}` : `${ch.title}: ${r.count}/${r.need}`, xp: r.done && r.count === r.need ? 100 : undefined }); setView({ ...view }); }}>
              {chal.includes(view.id) ? 'Remove from challenge' : `Use for “${ch.title}”`}
            </button>
            <button className="btn btn-primary" onClick={() => sharePhoto(view)}><Icon name="share" size={18} /> Share</button>
          </div>
          <div className="t-meta" style={{ marginTop: 8, fontSize: 9 }}>{settings.stripGps ? 'Location is removed from shared photos (change in Me › Privacy).' : 'Shared photos keep their location.'}</div>
        </Modal>
      )}
    </div>
  );
}
