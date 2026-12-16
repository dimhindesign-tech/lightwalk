/**
 * Offline areas: prefetch vector tiles (z10–14, OpenFreeMap max zoom), terrain (z10–13),
 * and glyph ranges into the Cache Storage bucket the service worker serves first.
 * Limits keep one area under ~25k requests; the UI shows the count before starting.
 */
import { tilesForBbox, padBbox } from './geo';
import { OFM, GLYPHS, TERRAIN, FONT, FONT_B } from '../map/style';
import { kvGet, kvSet } from './db';

export const TILE_CACHE = 'lw-tiles-v1';
export interface Area { id: string; name: string; bbox: [number, number, number, number]; urls: number; bytes: number; at: number }

export async function tileTemplate(): Promise<string> {
  const r = await fetch(OFM);
  const j = await r.json();
  return j.tiles[0];
}

export function estimate(b: [number, number, number, number]) {
  const vec = tilesForBbox(b, 10, 14).length, dem = tilesForBbox(b, 10, 13).length;
  return { vec, dem, total: vec + dem + 6, mb: Math.round((vec * 45 + dem * 70) / 1024) };
}

export async function download(name: string, bboxIn: [number, number, number, number], onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<Area> {
  const b = padBbox(bboxIn, 300);
  const tpl = await tileTemplate();
  const urls: string[] = [OFM];
  for (const t of tilesForBbox(b, 10, 14)) urls.push(tpl.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)));
  for (const t of tilesForBbox(b, 10, 13)) urls.push(TERRAIN.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)));
  for (const f of [FONT[0], FONT_B[0]]) for (const r of ['0-255', '256-511', '8192-8447']) urls.push(GLYPHS.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r));
  const cache = await caches.open(TILE_CACHE);
  let done = 0, bytes = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
      const u = queue.shift()!;
      try {
        if (!(await cache.match(u))) {
          const r = await fetch(u, { mode: 'cors' });
          if (r.ok) { const bl = await r.clone().blob(); bytes += bl.size; await cache.put(u, r); }
        }
      } catch { /* missing tiles (sea) are fine */ }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const area: Area = { id: Math.random().toString(36).slice(2), name, bbox: b, urls: urls.length, bytes, at: Date.now() };
  await kvSet('areas', [...(await areas()), area]);
  await kvSet(`area-urls-${area.id}`, urls);
  return area;
}

export const areas = () => kvGet<Area[]>('areas', []);

export async function remove(id: string) {
  const urls = await kvGet<string[]>(`area-urls-${id}`, []);
  const cache = await caches.open(TILE_CACHE);
  const others = (await areas()).filter((a) => a.id !== id);
  const keep = new Set<string>();
  for (const a of others) (await kvGet<string[]>(`area-urls-${a.id}`, [])).forEach((u) => keep.add(u));
  for (const u of urls) if (!keep.has(u)) await cache.delete(u);
  await kvSet('areas', others);
}
