export const KAABA_LAT = 21.422487;
export const KAABA_LNG = 39.826206;
const EARTH_RADIUS_KM = 6371.0088;
const EARTH_RADIUS_M = 6371008.8;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function signedAngleDelta(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

/**
 * Exact initial great-circle bearing (forward azimuth) from (lat, lng) to Ka'bah.
 * Single source of truth shared between the Compass view and the Leaflet JS map.
 */
export function calculateExactQiblaBearing(lat: number, lng: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dLam = toRad(KAABA_LNG - lng);
  const y = Math.sin(dLam) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
  return normalizeDeg(toDeg(Math.atan2(y, x)));
}

/**
 * Exact spherical great-circle distance (km) from (lat, lng) to Ka'bah.
 */
export function calculateExactDistanceToKaabaKm(lat: number, lng: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dPhi = phi2 - phi1;
  const dLam = toRad(KAABA_LNG - lng);
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Projects a coordinate forward along a true great-circle bearing by distanceMeters.
 * Ensures pixel-accurate Qibla alignment even at Leaflet zoom 19 satellite view.
 */
export function destinationPoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceMeters: number
): [number, number] {
  const delta = distanceMeters / EARTH_RADIUS_M;
  const theta = toRad(bearingDeg);
  const phi1 = toRad(lat);
  const lam1 = toRad(lng);

  const sinPhi2 =
    Math.sin(phi1) * Math.cos(delta) +
    Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const lam2 =
    lam1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2)
    );
  return [toDeg(phi2), normalizeDeg(toDeg(lam2) + 180) - 180];
}

/**
 * Builds an exact great-circle polyline from (lat, lng) to Ka'bah with ultra-fine
 * near-field waypoints along the exact initial azimuth plus smooth spherical segments.
 */
export function buildExactQiblaGeodesic(
  lat: number,
  lng: number,
  segments = 72
): Array<[number, number]> {
  const exactBearing = calculateExactQiblaBearing(lat, lng);
  const distMeters = calculateExactDistanceToKaabaKm(lat, lng) * 1000;

  const phi1 = toRad(lat);
  const lam1 = toRad(lng);
  const phi2 = toRad(KAABA_LAT);
  const lam2 = toRad(KAABA_LNG);

  const sinDPhi = Math.sin((phi2 - phi1) / 2);
  const sinDLam = Math.sin((lam2 - lam1) / 2);
  const a =
    sinDPhi * sinDPhi + Math.cos(phi1) * Math.cos(phi2) * sinDLam * sinDLam;
  const delta = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  if (delta < 1e-6) {
    return [
      [lat, lng],
      [KAABA_LAT, KAABA_LNG],
    ];
  }

  const pts: Array<[number, number]> = [[lat, lng]];

  // Ultra-precise local waypoints so the line at zoom 18-19 matches the exact bearing
  for (const d of [10, 35, 120, 500, 2000]) {
    if (d < distMeters * 0.5) {
      pts.push(destinationPoint(lat, lng, exactBearing, d));
    }
  }

  const sinDelta = Math.sin(delta);
  for (let i = 1; i <= segments; i++) {
    const f = i / segments;
    if (f * distMeters <= 2500) continue;
    const A = Math.sin((1 - f) * delta) / sinDelta;
    const B = Math.sin(f * delta) / sinDelta;
    const x =
      A * Math.cos(phi1) * Math.cos(lam1) + B * Math.cos(phi2) * Math.cos(lam2);
    const y =
      A * Math.cos(phi1) * Math.sin(lam1) + B * Math.cos(phi2) * Math.sin(lam2);
    const z = A * Math.sin(phi1) + B * Math.sin(phi2);
    pts.push([toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))), toDeg(Math.atan2(y, x))]);
  }
  return pts;
}

export function formatCardinalDirection(deg: number): string {
  const dirs = [
    'Utara',
    'Utara-Timur Laut',
    'Timur Laut',
    'Timur-Timur Laut',
    'Timur',
    'Timur-Tenggara',
    'Tenggara',
    'Selatan-Tenggara',
    'Selatan',
    'Selatan-Barat Daya',
    'Barat Daya',
    'Barat-Barat Daya',
    'Barat',
    'Barat-Barat Laut',
    'Barat Laut',
    'Utara-Barat Laut',
  ];
  const idx = Math.round(normalizeDeg(deg) / 22.5) % 16;
  return dirs[idx];
}

export function formatDms(deg: number): string {
  const norm = normalizeDeg(deg);
  const d = Math.floor(norm);
  const minFull = (norm - d) * 60;
  const m = Math.floor(minFull);
  const s = Math.round((minFull - m) * 60);
  const finalM = s === 60 ? m + 1 : m;
  const finalS = s === 60 ? 0 : s;
  const finalD = finalM === 60 ? d + 1 : d;
  return `${finalD % 360}° ${String(finalM % 60).padStart(2, '0')}' ${String(finalS).padStart(2, '0')}"`;
}
