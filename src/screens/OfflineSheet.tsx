/** Download the visible area for offline use (vector tiles, terrain, labels). */
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { getMap } from '../map/controller';
import { estimate, download, areas as listAreas, remove, type Area } from '../lib/offline';
import { fmtBytes, usage } from '../services/storage';
import { fmtDate } from '../lib/geo';

export function OfflineSheet() {
  const { close, toast } = useApp();
  const [list, setList] = useState<Area[]>([]);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [name, setName] = useState('');
  const [use, setUse] = useState<string>('');
  const ctl = useRef<AbortController | null>(null);
  const refresh = () => { listAreas().then(setList); usage().then((u) => u && setUse(`${fmtBytes(u.used)} used of ${fmtBytes(u.quota)}`)); };
  useEffect(refresh, []);
  const m = getMap();
  const b = m?.getBounds();
  const bbox: [number, number, number, number] | null = b ? [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] : null;
  const est = bbox ? estimate(bbox) : null;
  const tooBig = !!est && est.total > 25000;
  const go = async () => {
    if (!bbox) return;
    ctl.current = new AbortController();
    try {
      await download(name.trim() || `Area ${list.length + 1}`, bbox, (d, t) => setProg([d, t]), ctl.current.signal);
      toast({ title: 'Area saved for offline', body: 'Map, terrain and labels.' });
    } catch (e: any) { toast({ title: e?.name === 'AbortError' ? 'Download stopped' : 'Download failed', body: e?.name === 'AbortError' ? undefined : 'Check your connection.' }); }
    setProg(null); refresh();
  };
  return (
    <Sheet onClose={close} aboveTabs>
      <div className="t-title" style={{ marginBottom: 6 }}>Offline maps</div>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 14 }}>Saves the area on screen: streets, buildings, terrain and labels. Walks, spots, photos and your last forecast are always on the device.</p>
      {est && <div className="t-meta">{est.total.toLocaleString()} files · about {est.mb} MB</div>}
      {tooBig && <div className="t-label" style={{ color: 'var(--amber)', marginTop: 6 }}>Too large. Zoom in to a neighbourhood or city centre.</div>}
      {!prog ? (
        <div className="row" style={{ marginTop: 10 }}>
          <input className="input grow" placeholder="Name (e.g. Lisbon centre)" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-primary" onClick={go} disabled={tooBig || !bbox}><Icon name="download" size={18} /> Save</button>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <div className="progress"><i style={{ width: `${(prog[0] / prog[1]) * 100}%` }} /></div>
          <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}><span className="t-meta">{prog[0]} / {prog[1]}</span><button className="btn btn-ghost btn-s" onClick={() => ctl.current?.abort()}>Stop</button></div>
        </div>
      )}
      <div className="section-h"><span className="t-label">Saved areas</span><span className="t-meta">{use}</span></div>
      {list.length === 0 && <div className="t-meta">None yet.</div>}
      <div className="col">{list.map((a) => (
        <div key={a.id} className="list-item">
          <Icon name="offline" />
          <span className="grow"><span className="t-label" style={{ display: 'block' }}>{a.name}</span><span className="t-meta">{fmtDate(a.at)} · {fmtBytes(a.bytes)}</span></span>
          <button className="btn btn-ghost btn-s" onClick={() => getMap()?.fitBounds(a.bbox as any, { padding: 20 })}>Show</button>
          <button className="icon-btn" aria-label="Delete area" onClick={async () => { await remove(a.id); refresh(); }}><Icon name="trash" size={18} /></button>
        </div>
      ))}</div>
    </Sheet>
  );
}
