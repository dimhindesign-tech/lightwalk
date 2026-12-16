/**
 * Design tokens used from JavaScript (map style, canvas posters, Three.js).
 * CSS tokens live in src/styles.css. Keep the two in sync when the design changes.
 */
export type Theme = 'day' | 'golden' | 'blue' | 'night';

export const C = {
  ink0: '#0a0a0b', ink: '#121212', graphite1: '#1c1c1e', graphite2: '#2a2a2c',
  paper: '#f3f1ec', prussian: '#1d3f6e', cyanotype: '#3a6ea5', cyan300: '#6a9ad0',
  negOrange: '#e8642c', amber: '#f2b33d', sepia: '#b89a7a', lilac: '#b9a6e8', lime: '#e4f26a',
  thermal: ['#2b2f9e', '#4a7bd0', '#8fe3d0', '#f5e15a', '#f5a23c', '#e0463a'],
};

/** Per-theme map + scene palette (design system "Theme states"). */
export const THEMES: Record<Theme, {
  accent: string; glowA: string; glowB: string;
  ground: string; street: string; streetMajor: string; building: string; water: string; park: string; label: string;
  sky: string; horizon: string; fog: string; light: string; lightIntensity: number;
}> = {
  day: { accent: C.sepia, glowA: '#b89a7a', glowB: '#6b6a66', ground: '#161616', street: '#34343a', streetMajor: '#4a4a52', building: '#222225', water: '#0f1c2a', park: '#1a1f1a', label: '#9a988f', sky: '#2a3340', horizon: '#6b7280', fog: '#2a2d33', light: '#ffffff', lightIntensity: 0.35 },
  golden: { accent: C.amber, glowA: '#e8642c', glowB: '#f2b33d', ground: '#17130f', street: '#3d3024', streetMajor: '#5a432c', building: '#241d16', water: '#141a22', park: '#1b1a12', label: '#c9a77a', sky: '#f7a35c', horizon: '#ffd9a0', fog: '#5a3a24', light: '#ffb36b', lightIntensity: 0.55 },
  blue: { accent: C.cyan300, glowA: '#1d3f6e', glowB: '#3a6ea5', ground: '#0e1a2c', street: '#2f4a6c', streetMajor: '#8ea6c4', building: '#15284a', water: '#0a1424', park: '#0f1f2a', label: '#8ea6c4', sky: '#1d2b5c', horizon: '#4a5fa8', fog: '#16213f', light: '#6a7fd1', lightIntensity: 0.4 },
  night: { accent: C.lilac, glowA: '#2b2f9e', glowB: '#b9a6e8', ground: '#0a0a0b', street: '#24243a', streetMajor: '#34345a', building: '#141420', water: '#07070c', park: '#0d0f12', label: '#7d78a0', sky: '#050816', horizon: '#10183a', fog: '#0a0d1f', light: '#8a8fd0', lightIntensity: 0.25 },
};
