/**
 * Walk posters, drawn on a canvas so they export at any size.
 * Templates: Cyanotype, Contact Sheet, Riso Gradient, Negative Strip.
 * Rule from the brief: textures and tints apply to the poster, never to the user's photos
 * (photos are drawn as-is, cropped to fill their frame).
 */
import { C } from './tokens';
import { fmtDate, fmtDur, fmtKm, fmtTime } from './geo';
import type { Photo, TrackPoint, Walk, Spot } from './db';

export type Template = 'cyanotype' | 'contact' | 'riso' | 'negative';
export const TEMPLATES: { id: Template; name: string }[] = [
  { id: 'cyanotype', name: 'Cyanotype' }, { id: 'contact', name: 'Contact sheet' },
  { id: 'riso', name: 'Riso gradient' }, { id: 'negative', name: 'Negative strip' },
];
export type Size = 'portrait' | 'story' | 'print';
export const SIZES: Record<Size, { w: number; h: number; label: string }> = {
  portrait: { w: 1080, h: 1350, label: '4:5 · feed' },
  story: { w: 1080, h: 1920, label: '9:16 · story' },
  print: { w: 2400, h: 3000, label: '8×10 in · print' },
};

export interface PosterInput { walk: Walk; track: TrackPoint[]; photos: { photo: Photo; img: ImageBitmap }[]; spots: Spot[]; city: string }

const SANS = '"Space Grotesk Variable", "Space Grotesk", sans-serif';
const MONO = '"Space Mono", monospace';
const DOT = '"Doto Variable", "Doto", monospace';

export async function ensureFonts() {
  await Promise.all([
    document.fonts.load(`300 40px ${SANS}`), document.fonts.load(`500 40px ${SANS}`),
    document.fonts.load(`400 20px ${MONO}`), document.fonts.load(`700 40px ${DOT}`),
  ]).catch(() => {});
}

/* ---------- helpers ---------- */
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function grain(g: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed = 7) {
  const n = document.createElement('canvas'); n.width = 256; n.height = 256;
  const ng = n.getContext('2d')!, d = ng.createImageData(256, 256), r = rng(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  ng.putImageData(d, 0, 0);
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = 'overlay';
  g.fillStyle = g.createPattern(n, 'repeat')!; g.fillRect(0, 0, w, h); g.restore();
}

function halftone(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, step: number, fn: (u: number, v: number) => number) {
  g.save(); g.fillStyle = color;
  for (let yy = 0; yy < h; yy += step) for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < w; xx += step) {
    const r = (step / 2) * fn(xx / w, yy / h);
    if (r > 0.3) { g.beginPath(); g.arc(x + xx, y + yy, r, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}

/** Project the track into a box, keeping aspect (equirectangular with cos(lat)). */
function projector(track: TrackPoint[], box: { x: number; y: number; w: number; h: number }) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of track) { w = Math.min(w, p.lng); e = Math.max(e, p.lng); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  const k = Math.cos(((s + n) / 2) * Math.PI / 180);
  const sw = Math.max(1e-6, (e - w) * k), sh = Math.max(1e-6, n - s);
  const sc = Math.min(box.w / sw, box.h / sh);
  const ox = box.x + (box.w - sw * sc) / 2, oy = box.y + (box.h - sh * sc) / 2;
  return (lng: number, lat: number): [number, number] => [ox + (lng - w) * k * sc, oy + (n - lat) * sc];
}

function drawRoute(g: CanvasRenderingContext2D, track: TrackPoint[], P: (a: number, b: number) => [number, number], color: string, width: number) {
  g.save(); g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); track.forEach((p, i) => { const [x, y] = P(p.lng, p.lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.restore();
}

function coverImage(g: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); g.restore();
}

function stats(walk: Walk) {
  return [
    { k: 'DISTANCE', v: fmtKm(walk.distance) },
    { k: 'TIME', v: fmtDur(walk.endedAt - walk.startedAt) },
    { k: 'SPOTS', v: `${walk.visitedSpotIds.length}/${Math.max(walk.plannedSpotIds.length, walk.visitedSpotIds.length)}` },
    { k: 'GOLDEN', v: `${Math.round(walk.goldenMs / 60000)} min` },
  ];
}

/** Rough cyanotype brush edge around the sheet. */
function brushEdge(g: CanvasRenderingContext2D, w: number, h: number, u: number, color: string) {
  const r = rng(11); g.save(); g.fillStyle = color;
  for (let i = 0; i < 900; i++) {
    const side = i % 4, t = r();
    const depth = u * (6 + r() * 26);
    const x = side === 0 ? t * w : side === 1 ? w - depth * r() : side === 2 ? t * w : depth * r();
    const y = side === 0 ? depth * r() : side === 1 ? t * h : side === 2 ? h - depth * r() : t * h;
    g.globalAlpha = 0.25 + r() * 0.5; g.beginPath(); g.ellipse(x, y, u * (2 + r() * 10), u * (1 + r() * 4), r() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/* ---------- templates ---------- */
export async function renderPoster(tpl: Template, size: Size, input: PosterInput): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const { w, h } = SIZES[size];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  const u = w / 1080; // design unit
  const { walk, track, photos } = input;
  const st = stats(walk);
  const date = `${fmtDate(walk.startedAt)} · ${fmtTime(walk.startedAt)}–${fmtTime(walk.endedAt)}`;
  const pins = photos.map((p) => p.photo);

  if (tpl === 'cyanotype') {
    g.fillStyle = C.prussian; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, w);
    glow.addColorStop(0, 'rgba(58,110,165,.55)'); glow.addColorStop(1, 'rgba(29,63,110,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    brushEdge(g, w, h, u, '#0f2747');
    grain(g, w, h, 0.18);
    g.fillStyle = C.paper; g.font = `300 ${88 * u}px ${SANS}`; g.textBaseline = 'top';
    wrap(g, walk.title, 72 * u, 80 * u, w - 144 * u, 92 * u);
    g.font = `400 ${22 * u}px ${MONO}`; g.fillStyle = 'rgba(243,241,236,.7)';
    g.fillText(`${input.city.toUpperCase()} · ${date.toUpperCase()}`, 72 * u, 290 * u);
    const mapBox = { x: 90 * u, y: 360 * u, w: w - 180 * u, h: h - (size === 'story' ? 1060 : 820) * u };
    const P = projector(track, mapBox);
    drawRoute(g, track, P, 'rgba(243,241,236,.25)', 22 * u);
    drawRoute(g, track, P, C.paper, 7 * u);
    pins.forEach((p, i) => pin(g, P(p.lng, p.lat), i + 1, u, C.paper, C.prussian));
    statsRow(g, st, 72 * u, h - (size === 'story' ? 680 : 440) * u, w - 144 * u, u, C.paper);
    photoStrip(g, photos, 72 * u, h - (size === 'story' ? 560 : 320) * u, w - 144 * u, (size === 'story' ? 420 : 220) * u, C.paper, 6 * u);
    g.font = `400 ${16 * u}px ${MONO}`; g.fillStyle = 'rgba(243,241,236,.55)';
    g.fillText('LIGHTWALK · CYANOTYPE', 72 * u, h - 70 * u);
  }

  if (tpl === 'contact') {
    g.fillStyle = C.paper; g.fillRect(0, 0, w, h);
    grain(g, w, h, 0.08);
    g.fillStyle = C.ink; g.textBaseline = 'top'; g.font = `500 ${60 * u}px ${SANS}`;
    wrap(g, walk.title, 64 * u, 64 * u, w * 0.55, 66 * u);
    g.font = `400 ${20 * u}px ${MONO}`; g.fillStyle = 'rgba(18,18,18,.6)';
    g.fillText(input.city.toUpperCase(), 64 * u, 220 * u); g.fillText(date.toUpperCase(), 64 * u, 248 * u);
    const mb = { x: w * 0.62, y: 56 * u, w: w * 0.32, h: 240 * u };
    const P = projector(track, mb);
    drawRoute(g, track, P, C.ink, 4 * u);
    pins.forEach((p, i) => pin(g, P(p.lng, p.lat), i + 1, u * 0.7, C.ink, C.paper));
    // film rows
    const rows = size === 'story' ? 5 : 3, cols = 2, top = 330 * u, rowH = (h - top - 230 * u) / rows;
    const frames = photos.length ? photos : [];
    for (let r = 0; r < rows; r++) {
      const y = top + r * rowH;
      g.fillStyle = '#151515'; g.fillRect(40 * u, y, w - 80 * u, rowH - 16 * u);
      for (let x = 52 * u; x < w - 60 * u; x += 30 * u) { g.fillStyle = C.paper; roundRect(g, x, y + 8 * u, 16 * u, 10 * u, 2 * u); roundRect(g, x, y + rowH - 34 * u, 16 * u, 10 * u, 2 * u); }
      for (let col = 0; col < cols; col++) {
        const i = r * cols + col;
        const fx = 64 * u + col * ((w - 128 * u) / cols), fw = (w - 128 * u) / cols - 24 * u, fy = y + 30 * u, fh = rowH - 76 * u;
        if (frames[i]) coverImage(g, frames[i].img, fx, fy, fw, fh); else { g.fillStyle = '#222'; g.fillRect(fx, fy, fw, fh); }
        g.fillStyle = C.negOrange; g.font = `700 ${14 * u}px ${MONO}`;
        g.fillText(`${String(i + 1).padStart(2, '0')}A  ▸ LW 400`, fx, y + rowH - 30 * u);
        if (i === frames.length - 1 && frames[i]) { // grease-pencil pick
          g.save(); g.strokeStyle = C.amber; g.lineWidth = 6 * u; g.globalAlpha = 0.9;
          g.beginPath(); g.ellipse(fx + fw / 2, fy + fh / 2, fw * 0.56, fh * 0.6, -0.05, 0.2, Math.PI * 2.1); g.stroke(); g.restore();
        }
      }
    }
    statsRow(g, st, 64 * u, h - 180 * u, w - 128 * u, u, C.ink);
  }

  if (tpl === 'riso') {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, C.thermal[0]); grd.addColorStop(0.45, C.thermal[1]); grd.addColorStop(0.75, C.thermal[4]); grd.addColorStop(1, C.thermal[3]);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    halftone(g, 0, 0, w, h, 'rgba(18,18,18,.22)', 14 * u, (x, y) => 0.2 + 0.8 * Math.abs(Math.sin(x * 3 + y * 5)));
    grain(g, w, h, 0.12);
    const mb = { x: 110 * u, y: 380 * u, w: w - 220 * u, h: h - (size === 'story' ? 1080 : 860) * u };
    const P = projector(track, mb);
    g.save(); g.translate(8 * u, 6 * u); drawRoute(g, track, P, 'rgba(232,100,44,.9)', 12 * u); g.restore(); // misregistration
    drawRoute(g, track, P, C.ink, 9 * u);
    pins.forEach((p, i) => pin(g, P(p.lng, p.lat), i + 1, u, C.lime, C.ink));
    g.fillStyle = C.paper; g.textBaseline = 'top'; g.font = `700 ${130 * u}px ${DOT}`;
    g.fillText(fmtKm(walk.distance).toUpperCase(), 64 * u, 80 * u);
    g.font = `500 ${46 * u}px ${SANS}`; wrap(g, walk.title, 64 * u, 230 * u, w - 128 * u, 50 * u);
    statsRow(g, st, 64 * u, h - (size === 'story' ? 650 : 440) * u, w - 128 * u, u, C.paper);
    photoStrip(g, photos, 64 * u, h - (size === 'story' ? 540 : 320) * u, w - 128 * u, (size === 'story' ? 400 : 210) * u, C.paper, 4 * u);
    g.font = `400 ${18 * u}px ${MONO}`; g.fillStyle = C.paper;
    g.fillText(`${input.city.toUpperCase()} · ${fmtDate(walk.startedAt).toUpperCase()}`, 64 * u, h - 80 * u);
  }

  if (tpl === 'negative') {
    g.fillStyle = C.ink0; g.fillRect(0, 0, w, h);
    grain(g, w, h, 0.1);
    const sx = w * 0.56, sw = w * 0.36; // vertical strip
    g.fillStyle = '#5a2c12'; g.fillRect(sx, 0, sw, h);
    for (let y = 10 * u; y < h; y += 34 * u) { g.fillStyle = C.ink0; roundRect(g, sx + 10 * u, y, 18 * u, 14 * u, 3 * u); roundRect(g, sx + sw - 28 * u, y, 18 * u, 14 * u, 3 * u); }
    const n = Math.max(1, photos.length), fh = (h - 120 * u) / Math.max(n, 4);
    photos.forEach((p, i) => {
      const fy = 60 * u + i * fh;
      coverImage(g, p.img, sx + 44 * u, fy, sw - 88 * u, fh - 24 * u);
      g.fillStyle = C.negOrange; g.font = `700 ${13 * u}px ${MONO}`; g.save(); g.translate(sx + 34 * u, fy + fh - 30 * u); g.rotate(-Math.PI / 2); g.fillText(`${i + 1}  ${fmtTime(p.photo.t)}`, 0, 0); g.restore();
    });
    const mb = { x: 64 * u, y: 420 * u, w: sx - 128 * u, h: h - 900 * u };
    const P = projector(track, mb);
    drawRoute(g, track, P, C.negOrange, 6 * u);
    pins.forEach((p, i) => pin(g, P(p.lng, p.lat), i + 1, u * 0.8, C.negOrange, C.ink0));
    g.fillStyle = C.paper; g.textBaseline = 'top'; g.font = `300 ${70 * u}px ${SANS}`;
    wrap(g, walk.title, 64 * u, 80 * u, sx - 110 * u, 76 * u);
    g.font = `400 ${18 * u}px ${MONO}`; g.fillStyle = 'rgba(243,241,236,.6)';
    g.fillText(input.city.toUpperCase(), 64 * u, 330 * u); g.fillText(fmtDate(walk.startedAt).toUpperCase(), 64 * u, 356 * u);
    const sy = h - 420 * u;
    st.forEach((s, i) => {
      g.fillStyle = 'rgba(243,241,236,.5)'; g.font = `400 ${16 * u}px ${MONO}`; g.fillText(s.k, 64 * u, sy + i * 90 * u);
      g.fillStyle = C.paper; g.font = `700 ${44 * u}px ${DOT}`; g.fillText(s.v, 64 * u, sy + i * 90 * u + 24 * u);
    });
  }
  return c;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' '); let line = '', yy = y;
  for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = wd; yy += lh; } else line = t; }
  g.fillText(line, x, yy);
}
function pin(g: CanvasRenderingContext2D, [x, y]: [number, number], n: number, u: number, fill: string, text: string) {
  g.save(); g.fillStyle = fill; g.beginPath(); g.arc(x, y, 18 * u, 0, Math.PI * 2); g.fill();
  g.fillStyle = text; g.font = `700 ${18 * u}px "Space Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), x, y + 1 * u); g.restore();
}
function statsRow(g: CanvasRenderingContext2D, st: { k: string; v: string }[], x: number, y: number, w: number, u: number, color: string) {
  const cw = w / st.length; g.save(); g.textBaseline = 'top';
  st.forEach((s, i) => {
    g.fillStyle = color; g.globalAlpha = 0.6; g.font = `400 ${16 * u}px "Space Mono", monospace`; g.fillText(s.k, x + i * cw, y);
    g.globalAlpha = 1; g.font = `700 ${42 * u}px "Doto Variable", "Doto", monospace`; g.fillText(s.v, x + i * cw, y + 26 * u);
  });
  g.restore();
}
function photoStrip(g: CanvasRenderingContext2D, photos: { img: ImageBitmap }[], x: number, y: number, w: number, h: number, frame: string, pad: number) {
  const n = Math.min(5, photos.length); if (!n) return;
  const gap = 12 * (w / 936), fw = (w - gap * (n - 1)) / n;
  photos.slice(0, n).forEach((p, i) => {
    const fx = x + i * (fw + gap);
    g.fillStyle = frame; g.fillRect(fx, y, fw, h);
    coverImage(g, p.img, fx + pad, y + pad, fw - pad * 2, h - pad * 2);
  });
}

/* ---------- export ---------- */
export const toPng = (c: HTMLCanvasElement) => new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));

export async function toPdf(c: HTMLCanvasElement): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib'); // loaded only when exporting
  const pdf = await PDFDocument.create();
  const png = await pdf.embedPng(await (await toPng(c)).arrayBuffer());
  const W = 576, H = (576 * c.height) / c.width; // 8 in wide
  const page = pdf.addPage([W, H]);
  page.drawImage(png, { x: 0, y: 0, width: W, height: H });
  pdf.setTitle('Lightwalk poster'); pdf.setCreator('Lightwalk');
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
}

export async function shareOrDownload(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if ((navigator as any).canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Lightwalk' }); return 'shared'; } catch (e: any) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}
