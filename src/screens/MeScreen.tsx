/** Me tab: level, weekly challenge, badges, unlockables, privacy, settings, offline, data. */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../store';
import { db, uid } from '../lib/db';
import { BADGES, CAMERAS, OUTFITS, levelOf, currentChallenge } from '../lib/game';
import { Toggle, Seg } from '../components/ui';
import { Icon } from '../components/Icon';
import { fmtDate } from '../lib/geo';
import { fmtBytes, usage } from '../services/storage';
import { getMap } from '../map/controller';
import type { Theme } from '../lib/tokens';

export function MeScreen() {
  const { settings, setSettings, open, toast, here } = useApp();
  const xp = useLiveQuery(async () => { let s = 0; await db.xp.each((e) => { s += e.amount; }); return s; }, []) ?? 0;
  const badges = useLiveQuery(() => db.badges.toArray(), []) ?? [];
  const cells = useLiveQuery(() => db.cells.count(), []) ?? 0;
  const walks = useLiveQuery(() => db.walks.count(), []) ?? 0;
  const ch = currentChallenge();
  const chState = useLiveQuery(() => db.kv.get(`challenge-${ch.week}`), [ch.week]);
  const [use, setUse] = useState('');
  useEffect(() => { usage().then((u) => u && setUse(`${fmtBytes(u.used)} on device`)); }, []);
  const lv = levelOf(xp);
  const have = new Set(badges.map((b) => b.id));
  const chCount = chState?.value?.photos?.length ?? 0;

  const addZone = () => {
    const c = here ?? (getMap()?.getCenter().toArray() as [number, number]);
    const name = prompt('Name this privacy zone (e.g. Home)', 'Home'); if (!name) return;
    setSettings({ zones: [...settings.zones, { id: uid(), name, lng: c[0], lat: c[1], r: 200 }] });
    toast({ title: 'Privacy zone added', body: `200 m around ${here ? 'your location' : 'the map centre'} is hidden from posters and exports.` });
  };
  const reset = async () => {
    if (!confirm('Delete all walks, photos, XP and badges on this device?')) return;
    await db.delete(); localStorage.clear(); location.reload();
  };

  return (
    <div className="screen">
      <div className="t-meta">Level {lv.level} · {walks} walks · {cells.toLocaleString()} cells explored</div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div className="t-display">Me</div>
        <div style={{ textAlign: 'right' }}><div className="stat-xl" style={{ color: 'var(--lime)' }}>{xp.toLocaleString()}</div><div className="t-meta">XP</div></div>
      </div>
      <div className="progress" style={{ marginTop: 12 }}><i style={{ width: `${(lv.into / lv.span) * 100}%` }} /></div>
      <div className="t-meta" style={{ marginTop: 6 }}>{lv.span - lv.into} XP to level {lv.level + 1}</div>

      <div className="card" style={{ marginTop: 16, borderColor: 'var(--accent)' }}>
        <div className="t-meta">Weekly challenge · ends {fmtDate(ch.endsAt)}</div>
        <div className="t-title" style={{ margin: '4px 0' }}>{ch.title}</div>
        <div className="muted" style={{ fontSize: 14 }}>{ch.brief}. Tag photos from a walk’s photo view.</div>
        <div className="row" style={{ marginTop: 10 }}><div className="progress grow"><i style={{ width: `${Math.min(1, chCount / ch.photos) * 100}%` }} /></div><span className="t-dot">{chCount}/{ch.photos}</span><span className="t-meta">+100 XP</span></div>
      </div>

      <div className="section-h"><span className="t-label">Badges</span><span className="t-meta">{have.size}/{BADGES.length}</span></div>
      <div className="grid-3">{BADGES.map((b) => (
        <div key={b.id} className={`badge-tile ${have.has(b.id) ? '' : 'locked'}`} title={b.how}>
          <span className="badge-glyph">{b.glyph}</span><span className="t-label" style={{ fontSize: 11 }}>{b.name}</span>
          <span className="muted" style={{ fontSize: 9, lineHeight: '11px' }}>{b.how}</span>
        </div>
      ))}</div>

      <div className="section-h"><span className="t-label">Avatar camera</span><span className="t-meta">Unlocks by level</span></div>
      <div className="chips">{CAMERAS.map((c) => (
        <button key={c.id} className={`chip ${settings.camera === c.id ? 'on' : ''}`} disabled={lv.level < c.level} style={{ opacity: lv.level < c.level ? 0.4 : 1 }} onClick={() => setSettings({ camera: c.id })}>
          {c.name}{lv.level < c.level ? ` · L${c.level}` : ''}
        </button>
      ))}</div>
      <div className="section-h"><span className="t-label">Outfit</span><span className="t-meta">Unlocks by badge</span></div>
      <div className="chips">{OUTFITS.map((o) => {
        const ok = !o.badge || have.has(o.badge);
        return <button key={o.id} className={`chip ${settings.outfit === o.id ? 'on' : ''}`} disabled={!ok} style={{ opacity: ok ? 1 : 0.4 }} onClick={() => setSettings({ outfit: o.id })}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: o.color, border: '1px solid var(--paper-38)' }} />{o.name}
        </button>;
      })}</div>

      <div className="section-h"><span className="t-label">Privacy</span><span className="t-meta">Walks are private</span></div>
      <div className="card col" style={{ gap: 12 }}>
        <div className="row"><div className="grow"><div className="t-label">Remove location from shared photos</div><div className="t-meta">Re-saves the photo without GPS data</div></div><Toggle label="Strip GPS" on={settings.stripGps} onChange={(v) => setSettings({ stripGps: v })} /></div>
        <div className="hr" style={{ margin: 0 }} />
        <div className="t-label">Privacy zones <span className="t-meta">· hidden from posters and GPX</span></div>
        {settings.zones.map((z) => (
          <div key={z.id} className="row"><Icon name="lock" size={16} /><span className="grow">{z.name} · {z.r} m</span><button className="icon-btn" aria-label="Remove zone" onClick={() => setSettings({ zones: settings.zones.filter((x) => x.id !== z.id) })}><Icon name="trash" size={16} /></button></div>
        ))}
        <button className="btn btn-ghost btn-s" onClick={addZone}><Icon name="plus" size={16} /> Add zone at {here ? 'my location' : 'map centre'}</button>
      </div>

      <div className="section-h"><span className="t-label">Settings</span></div>
      <div className="card col" style={{ gap: 12 }}>
        <div className="row"><div className="grow"><div className="t-label">Low-quality mode</div><div className="t-meta">No terrain, flat buildings, 1× pixels</div></div><Toggle label="Low quality" on={settings.lowQuality} onChange={(v) => setSettings({ lowQuality: v })} /></div>
        <div className="row"><div className="grow"><div className="t-label">Theme follows the light</div><div className="t-meta">Day · Golden · Blue · Night</div></div><Toggle label="Auto theme" on={settings.autoTheme} onChange={(v) => setSettings({ autoTheme: v })} /></div>
        {!settings.autoTheme && <Seg value={settings.theme} onChange={(v: Theme) => setSettings({ theme: v })} options={[{ v: 'day', l: 'Day' }, { v: 'golden', l: 'Golden' }, { v: 'blue', l: 'Blue' }, { v: 'night', l: 'Night' }]} />}
        <button className="btn btn-ghost btn-s" onClick={() => open({ kind: 'offline' })}><Icon name="download" size={16} /> Offline maps</button>
      </div>

      <div className="section-h"><span className="t-label">Data</span><span className="t-meta">{use}</span></div>
      <button className="btn btn-danger btn-block" onClick={reset}>Delete everything on this device</button>
      <div className="t-meta" style={{ marginTop: 20, fontSize: 9, textTransform: 'none', lineHeight: '14px' }}>
        Lightwalk prototype v0.1. Map © OpenStreetMap contributors (ODbL), OpenFreeMap, OpenMapTiles. Terrain: AWS Terrain Tiles. Weather: Open-Meteo (CC BY 4.0). Spot photos: Wikimedia Commons, credited per image. Routing: FOSSGIS OSRM.
      </div>
    </div>
  );
}
