/**
 * Sensor AR projection (research brief 07): no WebXR (iPhone Safari lacks it).
 * World direction (ENU) for azimuth A, altitude h: v = [cos h·sin A, cos h·cos A, sin h].
 * Device rotation R = Rz(α)·Rx(β)·Ry(γ) (W3C DeviceOrientation). Device coords d = Rᵀ·v.
 * The back camera looks along −z of the device; pinhole projection onto the screen.
 */
const D = Math.PI / 180;
export type Mat3 = number[]; // row-major 3×3

export function rotation(alpha: number, beta: number, gamma: number): Mat3 {
  const a = alpha * D, b = beta * D, g = gamma * D;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  // Rz(a)·Rx(b)·Ry(g)
  return [
    ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg,
    sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg,
    -cb * sg, sb, cb * cg,
  ];
}

export const enu = (az: number, alt: number): [number, number, number] =>
  [Math.cos(alt * D) * Math.sin(az * D), Math.cos(alt * D) * Math.cos(az * D), Math.sin(alt * D)];

/** Project a world direction to screen px. Returns null when behind the camera. */
export function project(R: Mat3, v: [number, number, number], w: number, h: number, vfovDeg: number, screenAngle = 0): [number, number] | null {
  // d = Rᵀ v
  let x = R[0] * v[0] + R[3] * v[1] + R[6] * v[2];
  let y = R[1] * v[0] + R[4] * v[1] + R[7] * v[2];
  const z = R[2] * v[0] + R[5] * v[1] + R[8] * v[2];
  if (z >= -0.02) return null;
  if (screenAngle) { const s = -screenAngle * D, c = Math.cos(s), n = Math.sin(s); const nx = x * c - y * n; y = x * n + y * c; x = nx; }
  const f = h / 2 / Math.tan((vfovDeg * D) / 2);
  return [w / 2 + (f * x) / -z, h / 2 - (f * y) / -z];
}

/** Angle-aware low-pass filter for compass-like values. */
export function smoothAngle(prev: number | null, next: number, k = 0.15) {
  if (prev == null) return next;
  const d = ((next - prev + 540) % 360) - 180;
  return (prev + d * k + 360) % 360;
}
