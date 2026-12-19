// Funções geográficas simples (esfera de raio 6371 km).
export const R_EARTH = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Distância (km) de um ponto a um segmento curto [lon1, lat1, lon2, lat2] (projeção local). */
export function distToSegmentKm(lat, lon, seg) {
  const [lon1, lat1, lon2, lat2] = seg;
  const k = (Math.PI / 180) * R_EARTH;
  const c = Math.cos(rad(lat));
  const ax = wrap(lon1 - lon) * c * k, ay = (lat1 - lat) * k;
  const bx = wrap(lon2 - lon) * c * k, by = (lat2 - lat) * k;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? -(ax * dx + ay * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * dx, py = ay + t * dy;
  return Math.hypot(px, py);
}

/** Parte uma linha [lon, lat][] sempre que atravessa a linha de data (±180°). */
export function splitAtAntimeridian(coords) {
  const parts = [];
  let cur = [];
  for (let i = 0; i < coords.length; i++) {
    if (i > 0 && Math.abs(coords[i][0] - coords[i - 1][0]) > 180) {
      if (cur.length) parts.push(cur);
      cur = [];
    }
    cur.push(coords[i]);
  }
  if (cur.length) parts.push(cur);
  return parts;
}

/** Ponto de destino a partir de (lat, lon), rumo (graus) e distância (km). */
export function destination(lat, lon, bearingDeg, distKm) {
  const d = distKm / R_EARTH, b = rad(bearingDeg), p1 = rad(lat), l1 = rad(lon);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [wrap(deg(l2)), deg(p2)];
}

/** Polígono GeoJSON aproximando um círculo de raio radiusKm. */
export function circlePolygon(lat, lon, radiusKm, n = 96) {
  const ring = [];
  for (let i = 0; i < n; i++) ring.push(destination(lat, lon, (360 * i) / n, radiusKm));
  ring.push(ring[0]);
  // Evita riscos no globo quando o círculo cruza ±180°: desenrola longitudes.
  for (let i = 1; i < ring.length; i++) {
    while (ring[i][0] - ring[i - 1][0] > 180) ring[i] = [ring[i][0] - 360, ring[i][1]];
    while (ring[i][0] - ring[i - 1][0] < -180) ring[i] = [ring[i][0] + 360, ring[i][1]];
  }
  ring[ring.length - 1] = ring[0];
  return { type: 'Polygon', coordinates: [ring] };
}

export function hemisphere(lat) {
  return lat >= 0 ? 'norte' : 'sul';
}
