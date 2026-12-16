/**
 * Live walk recorder (module singleton so recording survives tab switches).
 * Screen-on recording with Wake Lock (D5). Also: simulated walks for testing indoors,
 * and crash-safe drafts saved every 20 s.
 */
import { create } from 'zustand';
import { GpsFilter, Checkpoints, type CheckEvent } from './game';
import { db, uid, type Photo, type Spot, type TrackPoint } from './db';
import { lineLength, distance, lerpLngLat, type LngLat } from './geo';
import { finishWalk, type WalkResult } from './walks';
import { pickHour, type WeatherHour } from './weather';
import * as geo from '../services/geolocation';
import * as wake from '../services/wakeLock';
import * as haptics from '../services/haptics';
import { readExif } from '../services/camera';

export type RecState = 'idle' | 'recording' | 'paused';
interface RecUI {
  state: RecState; startedAt: number; elapsed: number; distance: number; points: number;
  visited: string[]; planned: string[]; photos: number; gpsMsg: string | null; simulated: boolean; acc: number | null;
  last: TrackPoint | null; pocket: boolean;
}
export const useRec = create<RecUI>(() => ({ state: 'idle', startedAt: 0, elapsed: 0, distance: 0, points: 0, visited: [], planned: [], photos: 0, gpsMsg: null, simulated: false, acc: null, last: null, pocket: false }));

let track: TrackPoint[] = [];
let photos: Photo[] = [];
let visits: { spotId: string; t: number }[] = [];
let lingers = 0;
let filter = new GpsFilter();
let checks = new Checkpoints([]);
let stopWatch: (() => void) | null = null;
let simTimer: number | null = null;
let tickTimer: number | null = null;
let draftTimer: number | null = null;
let pausedMs = 0, pauseAt = 0;
let listeners: ((e: CheckEvent) => void)[] = [];
let onTrack: ((t: TrackPoint[]) => void) | null = null;

export const onCheckpoint = (f: (e: CheckEvent) => void) => { listeners.push(f); return () => { listeners = listeners.filter((x) => x !== f); }; };
export const onTrackChange = (f: ((t: TrackPoint[]) => void) | null) => { onTrack = f; };
export const getTrack = () => track;

function push(p: TrackPoint) {
  const st = useRec.getState();
  if (st.state !== 'recording') return;
  const { keep, counts } = filter.push(p);
  useRec.setState({ acc: p.acc ?? null });
  if (!keep) return;
  track.push(p);
  for (const e of checks.update(p, counts)) {
    if (e.type === 'visit') { visits.push({ spotId: e.spot.id, t: e.at }); useRec.setState({ visited: [...checks.visited] }); haptics.success(); }
    if (e.type === 'linger') lingers++;
    if (e.type === 'arrive') haptics.tap();
    listeners.forEach((l) => l(e));
  }
  useRec.setState({ distance: lineLength(track.map((t) => [t.lng, t.lat] as LngLat)), points: track.length, last: p });
  onTrack?.(track);
}

export async function start(opts: { spots: Spot[]; planned: string[]; simulate?: LngLat[] | null }) {
  track = []; photos = []; visits = []; lingers = 0; pausedMs = 0;
  filter = new GpsFilter(); checks = new Checkpoints(opts.spots);
  useRec.setState({ state: 'recording', startedAt: Date.now(), elapsed: 0, distance: 0, points: 0, visited: [], planned: opts.planned, photos: 0, gpsMsg: null, simulated: !!opts.simulate, pocket: false });
  await wake.acquire();
  if (opts.simulate) simulate(opts.simulate);
  else stopWatch = geo.watch((f) => push({ t: f.t, lng: f.lng, lat: f.lat, acc: f.acc, spd: f.spd ?? undefined }), (m) => useRec.setState({ gpsMsg: m }));
  tickTimer = window.setInterval(() => { const s = useRec.getState(); if (s.state === 'recording') useRec.setState({ elapsed: Date.now() - s.startedAt - pausedMs }); }, 1000);
  draftTimer = window.setInterval(saveDraft, 20000);
  document.addEventListener('visibilitychange', onVis);
}

const onVis = () => wake.reacquireIfNeeded(useRec.getState().state === 'recording');

/** Feed fake fixes along a path at 8× walking speed, pausing 50 s (sim time) at each vertex near a spot. */
function simulate(path: LngLat[]) {
  const dense: LngLat[] = [];
  for (let i = 1; i < path.length; i++) {
    const n = Math.max(1, Math.round(distance(path[i - 1], path[i]) / 5));
    for (let k = 0; k < n; k++) dense.push(lerpLngLat(path[i - 1], path[i], k / n));
  }
  dense.push(path[path.length - 1]);
  let i = 0, t = Date.now(), dwell = 0;
  simTimer = window.setInterval(() => {
    if (useRec.getState().state !== 'recording') return;
    if (i >= dense.length) { if (simTimer) clearInterval(simTimer); return; }
    const p = dense[i];
    const here = checks.spots.find((s) => distance(p, [s.lng, s.lat]) < 20);
    const atSpot = !!here && !checks.visited.has(here.id);
    t += atSpot ? 8000 : 4000;
    push({ t, lng: p[0] + (Math.random() - 0.5) * 0.00002, lat: p[1] + (Math.random() - 0.5) * 0.00002, acc: 8, spd: atSpot ? 0.2 : 1.2 });
    if (atSpot && dwell < 7) dwell++; else { dwell = 0; i++; }
  }, 500);
}

export function pause() {
  if (useRec.getState().state !== 'recording') return;
  pauseAt = Date.now(); useRec.setState({ state: 'paused' });
}
export function resume() {
  if (useRec.getState().state !== 'paused') return;
  pausedMs += Date.now() - pauseAt; useRec.setState({ state: 'recording' });
}
export const setPocket = (pocket: boolean) => useRec.setState({ pocket });

/** Add a photo from the camera/gallery. Position = EXIF GPS if present, else the last fix. */
export async function addPhoto(file: Blob): Promise<{ spot: Spot | null } | null> {
  const last = track[track.length - 1];
  const ex = await readExif(file);
  const lng = ex.lng ?? last?.lng, lat = ex.lat ?? last?.lat;
  if (lng == null || lat == null) return null;
  const bmp = await createImageBitmap(file);
  const t = Date.now();
  const spot = checks.photoAt({ t, lng, lat, acc: last?.acc });
  if (spot && !checks.visited.has(spot.id)) { checks.markVisited(spot.id); visits.push({ spotId: spot.id, t }); useRec.setState({ visited: [...checks.visited] }); }
  photos.push({ id: uid(), walkId: '', blob: file, t, lng, lat, w: bmp.width, h: bmp.height, spotId: spot?.id ?? null, camera: ex.camera });
  useRec.setState({ photos: photos.length });
  haptics.success();
  return { spot };
}

async function saveDraft() { await db.kv.put({ key: 'draft', value: { track, visits, at: Date.now() } }); }

function teardown() {
  stopWatch?.(); stopWatch = null;
  if (simTimer) clearInterval(simTimer); if (tickTimer) clearInterval(tickTimer); if (draftTimer) clearInterval(draftTimer);
  simTimer = tickTimer = draftTimer = null;
  document.removeEventListener('visibilitychange', onVis);
  wake.release();
}

export async function finish(title: string, wx: WeatherHour[] | null): Promise<WalkResult | null> {
  teardown();
  const st = useRec.getState();
  useRec.setState({ state: 'idle', pocket: false });
  await db.kv.delete('draft');
  if (track.length < 2) return null;
  const mid = track[Math.floor(track.length / 2)];
  let lingerMax = 0; checks.lingerMax.forEach((v) => (lingerMax = Math.max(lingerMax, v)));
  return finishWalk({ title, track, photos, plannedSpotIds: st.planned, visits, lingers, lingerMaxMs: lingerMax, weather: pickHour(wx, new Date(mid.t)) });
}

export function discard() { teardown(); useRec.setState({ state: 'idle', pocket: false }); db.kv.delete('draft'); track = []; photos = []; }

/** Manual route (no GPS fallback): a drawn line with timestamps at walking pace. Earns no XP. */
export async function saveDrawn(points: LngLat[], title: string, startAt: Date): Promise<WalkResult | null> {
  if (points.length < 2) return null;
  let t = startAt.getTime();
  const tr: TrackPoint[] = points.map((p, i) => { if (i) t += (distance(points[i - 1], p) / 1.2) * 1000; return { t, lng: p[0], lat: p[1] }; });
  return finishWalk({ title, track: tr, photos: [], plannedSpotIds: [], visits: [], lingers: 0, lingerMaxMs: 0, weather: null, drawn: true });
}
