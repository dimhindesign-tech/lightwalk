/**
 * Finishing a walk: totals, light time, XP, explored cells, badges.
 * Used by live recording, manual drawing and the demo walk, so all three share one set of rules.
 */
import { db, uid, type Photo, type TrackPoint, type Walk } from './db';
import { lineLength, type LngLat } from './geo';
import { phaseOf, sunPos } from './sun';
import { XP, addXp, exploreCells, evaluateBadges, lightMult, currentChallenge, BADGES } from './game';
import { isFog, isRain, isSnow, type WeatherHour } from './weather';

export interface WalkResult { walk: Walk; xpLines: { label: string; xp: number }[]; badges: string[] }

export async function finishWalk(input: {
  id?: string; title: string; track: TrackPoint[]; photos: Photo[]; plannedSpotIds: string[];
  visits: { spotId: string; t: number }[]; lingers: number; lingerMaxMs: number; weather: WeatherHour | null;
  drawn?: boolean; demo?: boolean; submittedSpots?: number;
}): Promise<WalkResult> {
  const id = input.id ?? uid();
  const tr = input.track;
  const pts: LngLat[] = tr.map((p) => [p.lng, p.lat]);
  const startedAt = tr[0]?.t ?? Date.now(), endedAt = tr[tr.length - 1]?.t ?? Date.now();
  const mid = tr[Math.floor(tr.length / 2)] ?? { lng: 0, lat: 0 };

  // light time
  let goldenMs = 0, blueMs = 0, nightMs = 0;
  for (let i = 1; i < tr.length; i++) {
    const dt = Math.min(120000, tr[i].t - tr[i - 1].t);
    const ph = phaseOf(sunPos(new Date(tr[i].t), tr[i].lat, tr[i].lng).altitude);
    if (ph === 'golden') goldenMs += dt; else if (ph === 'blue') blueMs += dt; else if (ph === 'night') nightMs += dt;
  }

  const visitedSpotIds = [...new Set(input.visits.map((v) => v.spotId))];
  const lines: { label: string; xp: number }[] = [];
  const earn = async (label: string, xp: number) => { if (xp > 0) { lines.push({ label, xp: Math.round(xp) }); await addXp(xp, label, id, endedAt); } };

  if (!input.drawn) {
    // visits (first-ever visits get a bonus)
    let goldenVisits = 0;
    for (const v of input.visits) {
      const before = await db.visits.where('spotId').equals(v.spotId).count();
      const s = (await db.spots.get(v.spotId)) ?? null;
      const ph = phaseOf(sunPos(new Date(v.t), mid.lat, mid.lng).altitude);
      if (ph === 'golden') goldenVisits++;
      const m = lightMult(v.t, mid.lat, mid.lng);
      await earn(`Visited ${s?.name ?? 'spot'}${m > 1 ? ' · golden ×1.5' : ''}`, (XP.visit + (before === 0 ? XP.firstVisit : 0)) * m);
      await db.visits.put({ id: uid(), spotId: v.spotId, walkId: id, t: v.t, phase: ph });
    }
    if (input.lingers) await earn(`Lingered ${input.lingers}×`, XP.linger * input.lingers);
    const perSpot = new Map<string, number>();
    let photoXp = 0;
    for (const p of input.photos) {
      const k = p.spotId ?? 'none';
      const n = perSpot.get(k) ?? 0;
      if (n < XP.photoMaxPerSpot) { photoXp += XP.photo; perSpot.set(k, n + 1); }
    }
    await earn(`${input.photos.length} photo${input.photos.length === 1 ? '' : 's'} pinned`, photoXp);
    if (tr.length > 10) await earn('Walk completed', XP.walkDone);
    const fresh = await exploreCells(tr, endedAt);
    await earn(`${fresh.length} new map cells`, Math.min(XP.cellMax, fresh.length * XP.cell));

    const wx = input.weather;
    const bluePhotos = input.photos.filter((p) => phaseOf(sunPos(new Date(p.t), p.lat, p.lng).altitude) === 'blue').length;
    var badgeCtx = { goldenVisits, bluePhotos, rainPhotos: isRain(wx) ? input.photos.length : 0, snowPhotos: isSnow(wx) ? input.photos.length : 0, fog: isFog(wx), newCells: fresh.length, lingerMaxMs: input.lingerMaxMs, nightMs };
  } else {
    lines.push({ label: 'Drawn walk · no XP', xp: 0 });
    await exploreCells([], endedAt);
    var badgeCtx = { goldenVisits: 0, bluePhotos: 0, rainPhotos: 0, snowPhotos: 0, fog: false, newCells: 0, lingerMaxMs: 0, nightMs: 0 };
  }

  const walk: Walk = {
    id, title: input.title, startedAt, endedAt, track: tr, distance: lineLength(pts),
    photoIds: input.photos.map((p) => p.id), plannedSpotIds: input.plannedSpotIds, visitedSpotIds,
    xp: lines.reduce((s, l) => s + l.xp, 0), badges: [], goldenMs, blueMs, weather: input.weather,
    drawn: input.drawn, demo: input.demo, private: true, center: [mid.lng, mid.lat],
  };
  await db.photos.bulkPut(input.photos.map((p) => ({ ...p, walkId: id })));
  await db.walks.put(walk);
  const badges = input.drawn ? [] : await evaluateBadges(walk, badgeCtx);
  walk.badges = badges;
  await db.walks.update(id, { badges });
  return { walk, xpLines: lines, badges };
}

/** Mark/unmark a photo for this week's challenge; completes it when enough photos are tagged. */
export async function toggleChallengePhoto(photoId: string): Promise<{ done: boolean; count: number; need: number }> {
  const ch = currentChallenge();
  const key = `challenge-${ch.week}`;
  const st = ((await db.kv.get(key))?.value as { photos: string[]; done: boolean }) ?? { photos: [], done: false };
  st.photos = st.photos.includes(photoId) ? st.photos.filter((x) => x !== photoId) : [...st.photos, photoId];
  if (!st.done && st.photos.length >= ch.photos) {
    st.done = true;
    await addXp(XP.challenge, `Challenge: ${ch.title}`);
    if (!(await db.badges.get('challenge_x'))) await db.badges.put({ id: 'challenge_x', at: Date.now() });
  }
  await db.kv.put({ key, value: st });
  return { done: st.done, count: st.photos.length, need: ch.photos };
}

export const badgeName = (id: string) => BADGES.find((b) => b.id === id)?.name ?? id;

/** Remove track points inside privacy zones (used for posters, sharing and exports). */
export function trimPrivacy(track: TrackPoint[], zones: { lng: number; lat: number; r: number }[]): TrackPoint[] {
  if (!zones.length) return track;
  const R = 6371008.8, rad = Math.PI / 180;
  return track.filter((p) => zones.every((z) => {
    const dLat = (p.lat - z.lat) * rad, dLng = (p.lng - z.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(z.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)) > z.r;
  }));
}
