// Linhas de corrente do vento, regularmente espaçadas (variante simples do método de Jobard & Lefer).
// Tudo em coordenadas geográficas: as distâncias em longitude são corrigidas por cos(latitude).
const R = Math.PI / 180;

/** Comprimento de 1 píxel em graus (no equador) para um zoom do mapa. */
export const degPerPx = (zoom) => 360 / (512 * 2 ** zoom);

// Gerador pseudoaleatório determinístico (a mesma vista dá sempre as mesmas linhas).
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * @param grid  objeto com wind(lat, lon) → [u, v] em m/s
 * @param view  { zoom, west, east, south, north } (sem limites = globo)
 * @param opts  sepPx: distância entre linhas (px); maxSteps por sentido; chunk: pontos por troço
 * @returns GeoJSON FeatureCollection de LineStrings (troços) com ws (km/h) e arrow (troço com seta)
 */
export function streamlines(grid, { zoom, west = -180, east = 180, south = -78, north = 78 }, { sepPx = 22, maxSteps = 70, chunk = 7, minSpeed = 0.3, scale = 3.6 } = {}) {
  const dsep = Math.max(0.3, sepPx * degPerPx(zoom)); // separação entre linhas (graus)
  const dtest = dsep * 0.5; // distância mínima ao crescer uma linha
  const step = dsep * 0.28; // passo de integração
  const global = east - west >= 359 || (west === -180 && east === 180);
  const w0 = west, span = east >= west ? east - west : east + 360 - west;
  const inside = (lat, lon) => {
    if (lat < south || lat > north) return false;
    if (global) return true;
    let d = lon - w0;
    while (d < 0) d += 360;
    while (d >= 360) d -= 360;
    return d <= span;
  };
  const wrap = (lon) => (lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon);

  // Grelha de ocupação com células de tamanho dtest (em «graus corrigidos»)
  const occ = new Map();
  const cell = (lat, lon) => {
    const cy = Math.floor((lat + 90) / dtest);
    const c = Math.max(0.25, Math.cos(lat * R));
    const nx = Math.max(1, Math.round((360 * c) / dtest));
    const cx = ((Math.floor(((lon + 180) / 360) * nx) % nx) + nx) % nx;
    return [cy, cx, nx];
  };
  const key = (cy, cx) => cy * 1e6 + cx;
  const occupied = (lat, lon, radius, own) => {
    const [cy, cx, nx] = cell(lat, lon);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const k = key(cy + dy, (cx + dx + nx) % nx);
        const id = occ.get(k);
        if (id !== undefined && id !== own) return true;
      }
    }
    return false;
  };

  const dir = (lat, lon) => {
    const [u, v] = grid.wind(lat, lon);
    const s = Math.hypot(u, v);
    return s >= minSpeed ? [u / s, v / s, s] : null; // NaN (terra) também pára a linha
  };
  // Passo de Runge-Kutta de 2.ª ordem, para a frente (sign = 1) ou para trás (−1)
  const advance = (lat, lon, sign) => {
    const d1 = dir(lat, lon);
    if (!d1) return null;
    const c1 = Math.max(0.2, Math.cos(lat * R));
    const mLat = lat + sign * d1[1] * step * 0.5, mLon = wrap(lon + (sign * d1[0] * step * 0.5) / c1);
    const d2 = dir(mLat, mLon);
    if (!d2) return null;
    const c2 = Math.max(0.2, Math.cos(mLat * R));
    return [lat + sign * d2[1] * step, wrap(lon + (sign * d2[0] * step) / c2), d2[2]];
  };

  const trace = (lat, lon, sign, id) => {
    const pts = [];
    let p = [lat, lon];
    for (let k = 0; k < maxSteps; k++) {
      const n = advance(p[0], p[1], sign);
      if (!n || !inside(n[0], n[1]) || Math.abs(n[0]) > 82 || occupied(n[0], n[1], 0, id)) break;
      pts.push(n);
      p = n;
    }
    return pts;
  };

  // Sementes numa grelha regular (espaçamento dsep), percorridas numa ordem baralhada mas fixa
  const seeds = [];
  for (let lat = Math.max(-78, south); lat <= Math.min(78, north); lat += dsep) {
    const lonStep = dsep / Math.max(0.25, Math.cos(lat * R));
    for (let k = 0; k * lonStep <= (global ? 360 - lonStep : span); k++) seeds.push([lat, wrap(w0 + k * lonStep)]);
  }
  const rand = rng(Math.round(zoom * 100) + seeds.length);
  for (let i = seeds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
  }

  const feats = [];
  let id = 0;
  for (const [slat, slon] of seeds) {
    if (occupied(slat, slon, 1, -1) || !dir(slat, slon)) continue;
    id++;
    const back = trace(slat, slon, -1, id).reverse();
    const fwd = trace(slat, slon, 1, id);
    const s0 = dir(slat, slon)[2];
    const line = [...back, [slat, slon, s0], ...fwd];
    if (line.length < 6) continue;
    for (const [la, lo] of line) {
      const [cy, cx] = cell(la, lo);
      const k = key(cy, cx);
      if (!occ.has(k)) occ.set(k, id);
    }
    // Troços curtos: cada um com a sua velocidade (cor/espessura) e, alternadamente, uma seta
    let part = [];
    let n = 0;
    const flush = () => {
      if (part.length < 2) return;
      const ws = (part.reduce((s, p) => s + p[2], 0) / part.length) * scale;
      feats.push({
        type: 'Feature',
        properties: { ws, arrow: n++ % 2 === 1 },
        geometry: { type: 'LineString', coordinates: part.map(([la, lo]) => [lo, la]) },
      });
    };
    for (let k = 0; k < line.length; k++) {
      const p = line[k];
      if (part.length && Math.abs(p[1] - part.at(-1)[1]) > 180) { flush(); part = []; } // linha de data
      part.push(p);
      if (part.length >= chunk) { flush(); part = [p]; }
    }
    flush();
  }
  return { type: 'FeatureCollection', features: feats };
}
