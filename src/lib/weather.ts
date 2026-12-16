/**
 * Open-Meteo weather (no key). Forecast API for "now/plan", Historical Forecast API for replays.
 * Free tier is non-commercial (see TECHNICAL_PLAN D4). Any failure returns null and the UI uses
 * neutral lighting, per the fallback rule.
 */
export interface WeatherHour {
  time: number; temp: number; humidity: number; cloud: number; cloudLow: number; cloudMid: number; cloudHigh: number;
  visibility: number; precip: number; precipProb: number; code: number; isDay: boolean;
}
const HOURLY = 'temperature_2m,relative_humidity_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,precipitation,precipitation_probability,weather_code,is_day';
const memo = new Map<string, { at: number; hours: WeatherHour[] }>();

function parse(j: any): WeatherHour[] {
  const h = j?.hourly;
  if (!h?.time) return [];
  const off = (j.utc_offset_seconds ?? 0) * 1000;
  return h.time.map((t: string, i: number) => ({
    // Open-Meteo local ISO without zone; convert to epoch using the returned offset.
    time: Date.parse(t + 'Z') - off,
    temp: h.temperature_2m?.[i] ?? NaN, humidity: h.relative_humidity_2m?.[i] ?? NaN,
    cloud: h.cloud_cover?.[i] ?? 0, cloudLow: h.cloud_cover_low?.[i] ?? 0, cloudMid: h.cloud_cover_mid?.[i] ?? 0, cloudHigh: h.cloud_cover_high?.[i] ?? 0,
    visibility: h.visibility?.[i] ?? 20000, precip: h.precipitation?.[i] ?? 0, precipProb: h.precipitation_probability?.[i] ?? 0,
    code: h.weather_code?.[i] ?? 0, isDay: !!h.is_day?.[i],
  }));
}

async function fetchJson(url: string, ms = 6000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); }
  finally { clearTimeout(t); }
}

/** Hourly forecast for the next 3 days. Cached 30 min in memory and in localStorage for offline use. */
export async function forecast(lat: number, lng: number): Promise<WeatherHour[] | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const m = memo.get(key);
  if (m && Date.now() - m.at < 30 * 60000) return m.hours;
  try {
    const j = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&hourly=${HOURLY}&forecast_days=3&past_days=1&timezone=auto`);
    const hours = parse(j);
    memo.set(key, { at: Date.now(), hours });
    try { localStorage.setItem('lw-wx-' + key, JSON.stringify({ at: Date.now(), hours })); } catch {}
    return hours;
  } catch {
    try { const s = JSON.parse(localStorage.getItem('lw-wx-' + key) || 'null'); if (s) return s.hours; } catch {}
    return null;
  }
}

/** Weather at a past time (replays). Uses the Historical Forecast API. */
export async function historical(lat: number, lng: number, at: Date): Promise<WeatherHour | null> {
  const d = at.toISOString().slice(0, 10);
  try {
    const recent = Date.now() - at.getTime() < 2 * 86400000;
    const url = recent
      ? `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${HOURLY}&past_days=2&forecast_days=1&timezone=auto`
      : `https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${HOURLY}&start_date=${d}&end_date=${d}&timezone=auto`;
    return pickHour(parse(await fetchJson(url)), at);
  } catch { return null; }
}

export function pickHour(hours: WeatherHour[] | null, at: Date): WeatherHour | null {
  if (!hours?.length) return null;
  let best = hours[0];
  for (const h of hours) if (Math.abs(h.time - at.getTime()) < Math.abs(best.time - at.getTime())) best = h;
  return Math.abs(best.time - at.getTime()) < 3 * 3600000 ? best : null;
}

/** WMO weather code → short label. */
export function wxLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Storm';
}
export const isFog = (h: WeatherHour | null) => !!h && (h.code === 45 || h.code === 48 || h.visibility < 1000);
export const isRain = (h: WeatherHour | null) => !!h && (h.precip > 0.1 || (h.code >= 51 && h.code <= 67) || (h.code >= 80 && h.code <= 82));
export const isSnow = (h: WeatherHour | null) => !!h && ((h.code >= 71 && h.code <= 77) || h.code === 85 || h.code === 86);
