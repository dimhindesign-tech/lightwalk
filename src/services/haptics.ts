/** Haptics service. Web: navigator.vibrate (Android only; iOS Safari has none). Capacitor later: @capacitor/haptics. */
const can = () => typeof navigator !== 'undefined' && 'vibrate' in navigator;
export const tap = () => { if (can()) navigator.vibrate(10); };
export const success = () => { if (can()) navigator.vibrate([12, 60, 24]); };
export const alert = () => { if (can()) navigator.vibrate([30, 80, 30]); };
