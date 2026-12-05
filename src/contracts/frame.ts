/**
 * Coordinate frames (frozen contract).
 *
 * WORLD frame — used by every module, every baked file and every contract:
 *   x = UTM 47N easting  − DATA_ORIGIN.E   (metres, +x = east)
 *   y = UTM 47N northing − DATA_ORIGIN.N   (metres, +y = north)
 *   z = metres above local ground (road level), +z = up
 * All of Y.10 (+300 m) lies within about ±5.5 km of the origin.
 *
 * ENGINE-LOCAL frame — private to src/engine: world minus the plot centroid,
 * then × 1000 and rounded to integer millimetres for Clipper2. Keeps cross
 * products far below 2^53.
 *
 * THREE frame — private to src/view3d: three.js is Y-up, so
 *   three.x = world.x − focus.x,  three.y = world.z,  three.z = −(world.y − focus.y)
 * where focus is the current plot centroid (float32-safe).
 */
export const DATA_ORIGIN = { E: 668000, N: 1520800 } as const;
export const UTM_ZONE = 47;
export const BANGKOK_UTC_OFFSET_H = 7;

const a = 6378137.0;
const f = 1 / 298.257223563;
const k0 = 0.9996;
const n = f / (2 - f);
const A = (a / (1 + n)) * (1 + (n * n) / 4 + (n ** 4) / 64);
const alpha = [
  n / 2 - (2 / 3) * n * n + (5 / 16) * n ** 3,
  (13 / 48) * n * n - (3 / 5) * n ** 3,
  (61 / 240) * n ** 3,
];
const beta = [
  n / 2 - (2 / 3) * n * n + (37 / 96) * n ** 3,
  (1 / 48) * n * n + (1 / 15) * n ** 3,
  (17 / 480) * n ** 3,
];
const delta = [
  2 * n - (2 / 3) * n * n - 2 * n ** 3,
  (7 / 3) * n * n - (8 / 5) * n ** 3,
  (56 / 15) * n ** 3,
];
const lon0 = ((UTM_ZONE - 1) * 6 - 180 + 3) * (Math.PI / 180);
const E0 = 500000;

/** WGS84 lon/lat (degrees) → UTM 47N easting/northing (metres). Krüger series, mm-accurate. */
export function lonLatToUtm(lon: number, lat: number): [number, number] {
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180 - lon0;
  const e2n = (2 * Math.sqrt(n)) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e2n * Math.atanh(e2n * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(lam));
  const eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let E = eta;
  let N = xi;
  for (let j = 1; j <= 3; j++) {
    E += alpha[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    N += alpha[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
  }
  return [E0 + k0 * A * E, k0 * A * N];
}

/** UTM 47N easting/northing (metres) → WGS84 lon/lat (degrees). */
export function utmToLonLat(E: number, N: number): [number, number] {
  const xi = N / (k0 * A);
  const eta = (E - E0) / (k0 * A);
  let xp = xi;
  let ep = eta;
  for (let j = 1; j <= 3; j++) {
    xp -= beta[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    ep -= beta[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const chi = Math.asin(Math.sin(xp) / Math.cosh(ep));
  let phi = chi;
  for (let j = 1; j <= 3; j++) phi += delta[j - 1] * Math.sin(2 * j * chi);
  const lam = lon0 + Math.atan2(Math.sinh(ep), Math.cos(xp));
  return [(lam * 180) / Math.PI, (phi * 180) / Math.PI];
}

/** WGS84 → WORLD metres. */
export function lonLatToWorld(lon: number, lat: number): [number, number] {
  const [E, N] = lonLatToUtm(lon, lat);
  return [E - DATA_ORIGIN.E, N - DATA_ORIGIN.N];
}

/** WORLD metres → WGS84. */
export function worldToLonLat(x: number, y: number): [number, number] {
  return utmToLonLat(x + DATA_ORIGIN.E, y + DATA_ORIGIN.N);
}
