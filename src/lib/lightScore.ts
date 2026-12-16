/**
 * Light score 0–100 (research brief 03 §3):
 *   S = 100 · Sun · (0.30·Cl + 0.20·Lo + 0.15·Vis + 0.15·Dir + 0.20·Dry)
 * Without weather, cloud/visibility/dryness use neutral values so the score still reflects the sun.
 */
import { clamp, angleDiff } from './geo';
import type { WeatherHour } from './weather';

export function sunGate(alt: number): number {
  if (alt >= -4 && alt < 6) return 1.0;      // golden
  if (alt >= -6 && alt < -4) return 0.8;     // blue
  if (alt >= 6 && alt < 15) return 0.5;
  if (alt >= 15) return 0.3;
  return 0.1;                                // night
}

function cloudTerm(high: number, mid: number): number {
  const c = high + 0.7 * mid;
  if (c >= 20 && c <= 60) return 1;
  if (c < 20) return 0.4 + 0.6 * (c / 20);
  return Math.max(0.2, 1 - 0.8 * ((c - 60) / 40));
}

function dryTerm(mm: number): number {
  if (mm <= 0) return 1;
  if (mm <= 1) return 0.5;
  if (mm <= 2) return 0.25;
  return 0;
}

export interface ScoreParts { score: number; sun: number; cloud: number; low: number; vis: number; dir: number; dry: number; reason: string }

/** @param spotFacing bearing the photographer faces at the spot (null = any direction) */
export function lightScore(sunAlt: number, sunAz: number, wx: WeatherHour | null, spotFacing: number | null = null): ScoreParts {
  const sun = sunGate(sunAlt);
  const cloud = wx ? cloudTerm(wx.cloudHigh, wx.cloudMid) : 0.7;
  const low = wx ? 1 - wx.cloudLow / 100 : 0.7;
  const vis = wx ? clamp((wx.visibility - 2000) / 18000) : 0.7;
  const dir = spotFacing == null ? 0.75 : 0.5 + 0.5 * Math.cos((angleDiff(sunAz, spotFacing) * Math.PI) / 180);
  const dry = wx ? dryTerm(wx.precip) : 0.8;
  const score = Math.round(100 * sun * (0.3 * cloud + 0.2 * low + 0.15 * vis + 0.15 * dir + 0.2 * dry));
  let reason = sun >= 1 ? 'Golden light' : sun >= 0.8 ? 'Blue hour' : sun >= 0.5 ? 'Low sun' : sun >= 0.3 ? 'High sun, hard light' : 'Night';
  if (wx) {
    if (cloud >= 0.95) reason += ' · high cloud to catch colour';
    else if (wx.cloudLow > 70) reason += ' · low cloud may block it';
    if (wx.precip > 0.1) reason += ' · rain';
    if (wx.visibility < 3000) reason += ' · haze or fog';
  } else reason += ' · no weather data';
  return { score, sun, cloud, low, vis, dir, dry, reason };
}

export const scoreWord = (s: number) => (s >= 80 ? 'Excellent' : s >= 60 ? 'Good' : s >= 40 ? 'Fair' : 'Flat');
