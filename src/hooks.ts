/** Shared hooks: clock, current light, live Dexie queries. */
import { useEffect, useState } from 'react';
import { useApp } from './store';
import { sunPos, phaseOf, nextWindow, type Phase } from './lib/sun';
import { lightScore } from './lib/lightScore';
import { pickHour } from './lib/weather';

export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export const PHASE_LABEL: Record<Phase, string> = { day: 'Daylight', golden: 'Golden hour', blue: 'Blue hour', night: 'Night' };

export function useLightNow() {
  const now = useNow(30000);
  const here = useApp((s) => s.here ?? s.center);
  const wx = useApp((s) => s.wx);
  const sp = sunPos(now, here[1], here[0]);
  const phase = phaseOf(sp.altitude);
  const wxNow = pickHour(wx, now);
  const ls = lightScore(sp.altitude, sp.azimuth, wxNow, null);
  const nextGolden = nextWindow(now, here[1], here[0], 'golden');
  const nextBlue = nextWindow(now, here[1], here[0], 'blue');
  return { now, here, sun: sp, phase, wxNow, score: ls.score, reason: ls.reason, nextGolden, nextBlue };
}

export function untilText(d: Date, now = new Date()) {
  const m = Math.round((d.getTime() - now.getTime()) / 60000);
  if (m <= 0) return 'now';
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `in ${h} h ${m % 60} min` : `in ${Math.round(h / 24)} d`;
}
