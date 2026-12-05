/**
 * Sun position for a Bangkok date, via `suncalc`.
 *
 * Installed suncalc is v2.1.x, whose `getPosition()` returns DEGREES with a
 * north-based clockwise azimuth (0 = N, 90 = E, 180 = S, 270 = W). Older
 * suncalc v1 returned radians measured from south — see CONTRACT-NOTES.md.
 *
 * WORLD frame: x east, y north, z up. `direction` is a unit vector pointing
 * from the ground TOWARDS the sun in that frame.
 */
import { getPosition } from 'suncalc';

export const BANGKOK = { latitude: 13.7266, longitude: 100.5654 } as const;

export interface SunPosition {
  /** Apparent altitude above the horizon, degrees. */
  altitudeDeg: number;
  /** Azimuth, degrees clockwise from north. */
  azimuthDeg: number;
  /** Altitude > 0 (after refraction). */
  aboveHorizon: boolean;
  /** Unit vector [east, north, up] toward the sun. */
  direction: [number, number, number];
}

const DEG = Math.PI / 180;

/** Unit vector [east, north, up] toward the sun. */
export function sunDirectionFrom(altitudeDeg: number, azimuthDeg: number): [number, number, number] {
  const alt = altitudeDeg * DEG;
  const az = azimuthDeg * DEG;
  const c = Math.cos(alt);
  return [c * Math.sin(az), c * Math.cos(az), Math.sin(alt)];
}

export function computeSun(
  date: Date,
  latitude: number = BANGKOK.latitude,
  longitude: number = BANGKOK.longitude,
): SunPosition {
  const p = getPosition(date, latitude, longitude);
  const altitudeDeg = p.altitude;
  const azimuthDeg = ((p.azimuth % 360) + 360) % 360;
  return {
    altitudeDeg,
    azimuthDeg,
    aboveHorizon: altitudeDeg > 0,
    direction: sunDirectionFrom(altitudeDeg, azimuthDeg),
  };
}

/** THREE-frame direction toward the sun (x east, y up, z south). */
export function sunDirectionThree(sun: SunPosition): [number, number, number] {
  const [east, north, up] = sun.direction;
  return [east, up, -north];
}
