/** Suggest a spot (long-press / right-click on the map). Stored on device, marked pending (sync in v2). */
import { useState } from 'react';
import { useApp } from '../store';
import { Sheet } from '../components/ui';
import { db, uid } from '../lib/db';
import { addXp, XP } from '../lib/game';
import { allSpots } from '../lib/spots';
import { compass } from '../lib/geo';

const CHECKS = ['Public place, open to everyone', 'Not on a roof, track, road or construction site', 'Safe to stand here at dusk'];

export function SubmitSpot({ lngLat }: { lngLat: [number, number] }) {
  const { close, toast } = useApp();
  const [name, setName] = useState('');
  const [facing, setFacing] = useState(240);
  const [anyDir, setAnyDir] = useState(false);
  const [note, setNote] = useState('');
  const [ok, setOk] = useState<boolean[]>(CHECKS.map(() => false));
  const valid = name.trim().length > 2 && ok.every(Boolean);
  const save = async () => {
    await db.spots.put({ id: 'u-' + uid(), name: name.trim(), lng: lngLat[0], lat: lngLat[1], facing: anyDir ? null : facing, kind: 'viewpoint', source: 'user', note: note.trim(), createdAt: Date.now(), status: 'pending' });
    await addXp(XP.submit, 'Spot suggested');
    useApp.setState({ spots: await allSpots() });
    toast({ title: 'Spot saved', body: 'Pending review when sharing arrives.', xp: XP.submit });
    close();
  };
  return (
    <Sheet onClose={close} aboveTabs>
      <div className="t-title" style={{ marginBottom: 12 }}>Suggest a spot</div>
      <div className="col" style={{ gap: 12 }}>
        <label className="field"><span className="t-meta">Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Steps above the tram line" /></label>
        <div className="field">
          <span className="t-meta">Facing {anyDir ? '· any direction' : `· ${facing}° ${compass(facing)}`}</span>
          <input type="range" min={0} max={359} value={facing} onChange={(e) => setFacing(+e.target.value)} disabled={anyDir} className="scrub" />
          <label className="row t-label"><input type="checkbox" checked={anyDir} onChange={(e) => setAnyDir(e.target.checked)} /> No main direction</label>
        </div>
        <label className="field"><span className="t-meta">Tip (optional)</span><textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="When is it best? What to frame?" /></label>
        <div className="col">{CHECKS.map((c, i) => (
          <label key={c} className="row t-label"><input type="checkbox" checked={ok[i]} onChange={(e) => setOk(ok.map((v, j) => (j === i ? e.target.checked : v)))} /> {c}</label>
        ))}</div>
        <button className="btn btn-primary btn-block" disabled={!valid} onClick={save}>Save spot · +{XP.submit} XP</button>
      </div>
    </Sheet>
  );
}
