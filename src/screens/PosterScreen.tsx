/** Walk poster: pick a template and size, export PNG or PDF, or share. Privacy zones are trimmed. */
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { db, type Walk } from '../lib/db';
import { Header, Seg } from '../components/ui';
import { Icon } from '../components/Icon';
import { renderPoster, TEMPLATES, SIZES, toPng, toPdf, shareOrDownload, type Template, type Size, type PosterInput } from '../lib/poster';
import { trimPrivacy } from '../lib/walks';
import { CURATED } from '../lib/spots';

export function PosterScreen({ walkId }: { walkId: string }) {
  const { close, settings, open } = useApp();
  const [tpl, setTpl] = useState<Template>('cyanotype');
  const [size, setSize] = useState<Size>('portrait');
  const [input, setInput] = useState<PosterInput | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const walk = (await db.walks.get(walkId)) as Walk;
      const ps = await db.photos.where('walkId').equals(walkId).sortBy('t');
      const photos = await Promise.all(ps.map(async (photo) => ({ photo, img: await createImageBitmap(photo.blob) })));
      const track = trimPrivacy(walk.track, settings.zones);
      // photos taken inside a privacy zone are left off the poster too
      const outside = photos.filter(({ photo }) => trimPrivacy([{ t: 0, lng: photo.lng, lat: photo.lat }], settings.zones).length > 0);
      setInput({ walk, track: track.length > 1 ? track : walk.track, photos: outside, spots: CURATED, city: walk.demo ? 'Lisbon' : 'Photo walk' });
    })();
  }, [walkId]);

  useEffect(() => {
    if (!input) return;
    let live = true;
    renderPoster(tpl, size === 'print' ? 'portrait' : size, input).then((c) => {
      if (!live || !host.current) return;
      c.style.width = '100%'; c.style.height = 'auto'; c.style.borderRadius = '6px'; c.style.display = 'block';
      host.current.replaceChildren(c); canvasRef.current = c;
    });
    return () => { live = false; };
  }, [input, tpl, size]);

  const exp = async (kind: 'png' | 'pdf' | 'share') => {
    if (!input) return;
    setBusy(true);
    const c = await renderPoster(tpl, size, input);
    const name = `${input.walk.title.replace(/\W+/g, '-')}-${tpl}`;
    if (kind === 'pdf') await shareOrDownload(await toPdf(c), `${name}.pdf`);
    else await shareOrDownload(await toPng(c), `${name}.png`);
    setBusy(false);
  };

  return (
    <div className="screen no-tabs">
      <Header title="Walk poster" onBack={() => open({ kind: 'walk', walkId })} right={<button className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button>} />
      <div className="chips">{TEMPLATES.map((t) => <button key={t.id} className={`chip ${tpl === t.id ? 'on' : ''}`} onClick={() => setTpl(t.id)}>{t.name}</button>)}</div>
      <div style={{ marginTop: 10 }}><Seg value={size} onChange={setSize} options={(Object.keys(SIZES) as Size[]).map((k) => ({ v: k, l: SIZES[k].label }))} /></div>
      <div ref={host} style={{ marginTop: 14, maxWidth: size === 'story' ? 320 : 440, marginInline: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,.5)' }}>
        <div className="empty">Rendering…</div>
      </div>
      <div className="row" style={{ marginTop: 16, maxWidth: 440, marginInline: 'auto' }}>
        <button className="btn btn-ghost grow" disabled={busy} onClick={() => exp('png')}><Icon name="image" size={18} /> PNG</button>
        <button className="btn btn-ghost grow" disabled={busy} onClick={() => exp('pdf')}><Icon name="download" size={18} /> PDF</button>
        <button className="btn btn-primary grow" disabled={busy} onClick={() => exp('share')}><Icon name="share" size={18} /> Share</button>
      </div>
      <div className="t-meta" style={{ textAlign: 'center', marginTop: 10 }}>{settings.zones.length ? `${settings.zones.length} privacy zone(s) trimmed from the route.` : 'Tip: add privacy zones in Me › Privacy to hide home.'} Your photos are never filtered.</div>
    </div>
  );
}
