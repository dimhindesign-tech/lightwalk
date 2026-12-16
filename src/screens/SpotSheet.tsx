/** Spot details: light now and at its best time, facing, inspiration photos with credit. */
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store';
import { Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { commonsNear, type CommonsImage } from '../lib/spots';
import { sunPos, whenSunAt, nextWindow } from '../lib/sun';
import { lightScore, scoreWord } from '../lib/lightScore';
import { pickHour } from '../lib/weather';
import { distance, fmtKm, fmtTime, compass, wedge } from '../lib/geo';
import { getMap, setGeo, fc } from '../map/controller';
import { db } from '../lib/db';

export function SpotSheet({ id }: { id: string }) {
  const { spots, close, open, here, wx, plan } = useApp();
  const s = spots.find((x) => x.id === id);
  const [imgs, setImgs] = useState<CommonsImage[] | null>(null);
  const [visits, setVisits] = useState(0);
  useEffect(() => { if (s) { commonsNear(s.lat, s.lng).then(setImgs); db.visits.where('spotId').equals(s.id).count().then(setVisits); getMap()?.easeTo({ center: [s.lng, s.lat], zoom: Math.max(16, getMap()!.getZoom()), duration: 600 }); } }, [id]);
  const info = useMemo(() => {
    if (!s) return null;
    const now = new Date();
    const sp = sunPos(now, s.lat, s.lng);
    const nowScore = lightScore(sp.altitude, sp.azimuth, pickHour(wx, now), s.facing);
    const best = s.facing != null ? whenSunAt(now, s.lat, s.lng, s.facing) : null;
    const bestAt = best ?? nextWindow(now, s.lat, s.lng, 'golden')?.start ?? null;
    const bp = bestAt ? sunPos(bestAt, s.lat, s.lng) : null;
    const bestScore = bestAt && bp ? lightScore(bp.altitude, bp.azimuth, pickHour(wx, bestAt), s.facing) : null;
    return { nowScore, bestAt, bestScore, aligned: !!best };
  }, [s?.id, wx]);
  useEffect(() => { // show the view cone for the facing direction
    if (s?.facing != null) setGeo('sun', fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [wedge([s.lng, s.lat], s.facing, 25, 300)] } }]));
  }, [id]);
  if (!s || !info) return null;
  const d = here ? distance(here, [s.lng, s.lat]) : null;
  const inPlan = plan?.stops.some((x) => x.spot.id === s.id);
  return (
    <Sheet onClose={close} aboveTabs>
      <div className="t-meta">{s.kind}{s.source === 'osm' ? ' · OpenStreetMap' : s.source === 'user' ? ' · your suggestion' : ''}{d != null ? ` · ${fmtKm(d)} away` : ''}{visits ? ` · visited ${visits}×` : ''}</div>
      <div className="t-title" style={{ margin: '4px 40px 8px 0' }}>{s.name}</div>
      {s.note && <p className="muted" style={{ margin: '0 0 12px', fontSize: 14 }}>{s.note}</p>}
      <div className="grid-3">
        <div className="stat"><div className="v accent">{info.nowScore.score}</div><div className="k">Light now</div></div>
        <div className="stat"><div className="v">{info.bestAt ? fmtTime(info.bestAt) : '—'}</div><div className="k">{info.aligned ? 'Sun in frame' : 'Next golden'}</div></div>
        <div className="stat"><div className="v">{s.facing != null ? compass(s.facing) : 'Any'}</div><div className="k">Facing</div></div>
      </div>
      {info.bestScore && <div className="t-meta" style={{ margin: '8px 0 0' }}>Best: {scoreWord(info.bestScore.score)} ({info.bestScore.score}) · {info.bestScore.reason}</div>}
      {imgs && imgs.length > 0 && (
        <>
          <div className="t-meta" style={{ margin: '16px 0 8px' }}>Inspiration · Wikimedia Commons</div>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
            {imgs.map((im) => (
              <a key={im.page} href={im.page} target="_blank" rel="noreferrer" style={{ flex: 'none', width: 150, color: 'inherit', textDecoration: 'none' }}>
                <img src={im.thumb} alt={im.title} style={{ width: 150, height: 100, objectFit: 'cover', borderRadius: 6 }} loading="lazy" />
                <div style={{ fontSize: 10, lineHeight: '13px', marginTop: 4 }} className="muted">{im.author.slice(0, 40)} · {im.license}</div>
              </a>
            ))}
          </div>
        </>
      )}
      {imgs && imgs.length === 0 && <div className="t-meta" style={{ marginTop: 12 }}>No nearby Commons photos (or offline).</div>}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn btn-ghost grow" onClick={() => open({ kind: 'ar', spotId: s.id })}><Icon name="ar" size={18} /> Sun in AR</button>
        {!inPlan && <button className="btn btn-primary grow" onClick={() => open({ kind: 'plan' })}><Icon name="route" size={18} /> Plan walk</button>}
      </div>
      <div className="t-meta" style={{ marginTop: 12, fontSize: 9 }}>Public place. Stay on paths; never climb or cross tracks for a shot.</div>
    </Sheet>
  );
}
