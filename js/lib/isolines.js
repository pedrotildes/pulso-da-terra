// Isóbaras, centros de pressão, vento e a isotérmica dos 26,5 °C a partir de pontos em grelha.
import { makeGrid, wrapLon, upsampleBicubic, upsampleBilinear, contour, extrema, normalizeLine } from './contour.js';

const range = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
// Mínimo e máximo sem «...spread» (arrays grandes rebentam a pilha em alguns browsers).
function minMax(rows) {
  let mn = Infinity, mx = -Infinity;
  for (const r of rows) for (const x of r) if (Number.isFinite(x)) { if (x < mn) mn = x; if (x > mx) mx = x; }
  return [mn, mx];
}
const fc = (features) => ({ type: 'FeatureCollection', features });
const lineFeature = (coords, props) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } });

/** Pontos da grelha de pressão (latitude 60°S–70°N de 10 em 10°, longitude de 15 em 15°). */
export const PRESSURE_GRID = { lats: range(-60, 70, 10), lons: range(-180, 165, 15) };
export const pressurePoints = () => PRESSURE_GRID.lats.flatMap((la) => PRESSURE_GRID.lons.map((lo) => [la, lo]));

/**
 * @param samples {lat, lon, p, ws, wd}[]  (p em hPa, ws em km/h, wd = direção de onde sopra)
 * @returns {{isobars, centers, wind}}
 */
export function buildPressure(samples, { step = 4, factor = 4 } = {}) {
  const idx = new Map(samples.map((s) => [`${s.lat},${s.lon}`, s]));
  const g0 = makeGrid(PRESSURE_GRID.lats, PRESSURE_GRID.lons, (la, lo) => idx.get(`${la},${lo}`)?.p ?? NaN);
  // Preenche buracos pontuais com a média dos vizinhos (a bicúbica precisa de um campo completo).
  g0.v = g0.v.map((row, i) => row.map((val, j) => {
    if (Number.isFinite(val)) return val;
    const nb = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].map(([a, b]) => g0.v[a]?.[(b + row.length) % row.length]).filter(Number.isFinite);
    return nb.length ? nb.reduce((s, x) => s + x, 0) / nb.length : 1013;
  }));
  const g = upsampleBicubic(wrapLon(g0), factor);
  const [mn, mx] = minMax(g.v);
  const lo = Math.floor(mn / step) * step;
  const hi = Math.ceil(mx / step) * step;
  const isobars = [];
  for (let level = lo; level <= hi; level += step) {
    for (const line of contour(g, level)) {
      for (const part of normalizeLine(line)) if (part.length > 3) isobars.push(lineFeature(part, { hpa: level, major: level % 20 === 0 }));
    }
  }
  const coarse = wrapLon(g0);
  coarse.v = coarse.v.map((r) => r.slice(0, -1));
  coarse.lons = coarse.lons.slice(0, -1);
  const highs = extrema(coarse, 1, 'max').filter((c) => c.value >= 1020 && Math.abs(c.lat) < 65);
  const lows = extrema(coarse, 1, 'min').filter((c) => c.value <= 1005 && Math.abs(c.lat) < 65);
  const centers = [
    ...highs.map((c) => ({ ...c, kind: 'alta' })),
    ...lows.map((c) => ({ ...c, kind: 'baixa' })),
  ];
  const wind = fc(samples.filter((s) => Number.isFinite(s.ws)).map((s) => ({
    type: 'Feature', properties: { ws: s.ws, wd: s.wd ?? 0 }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
  })));
  return { isobars: fc(isobars), centers, wind };
}

/** Isotérmica (ex.: 26,5 °C) a partir de pontos de oceano numa grelha regular de 10°. */
export function buildIsotherm(samples, level = 26.5, { lats = range(-60, 70, 10), lons = range(-180, 170, 10), factor = 3 } = {}) {
  const idx = new Map(samples.map((s) => [`${s.lat},${s.lon}`, s.sst]));
  const g = upsampleBilinear(wrapLon(makeGrid(lats, lons, (la, lo) => idx.get(`${la},${lo}`) ?? NaN)), factor);
  const feats = [];
  for (const line of contour(g, level)) for (const part of normalizeLine(line)) if (part.length > 2) feats.push(lineFeature(part, { level }));
  return fc(feats);
}

/** Média 3×3 (com a longitude a dar a volta), repetida n vezes: tira o «ruído» das montanhas à pressão. */
export function smoothField(arr, nx, ny, n = 2) {
  let a = Float32Array.from(arr);
  for (let pass = 0; pass < n; pass++) {
    const b = new Float32Array(a.length);
    for (let i = 0; i < ny; i++) {
      for (let j = 0; j < nx; j++) {
        let s = 0, c = 0;
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          if (ii < 0 || ii >= ny) continue;
          for (let dj = -1; dj <= 1; dj++) { s += a[ii * nx + ((j + dj + nx) % nx)]; c++; }
        }
        b[i * nx + j] = s / c;
      }
    }
    a = b;
  }
  return a;
}

/**
 * Isóbaras e centros de pressão a partir de uma MeteoGrid global (ex.: GFS 1°).
 * Suaviza, reamostra a 2° e interpola de forma bicúbica para linhas suaves.
 */
export function buildPressureFromGrid(grid, { step = 4, res = 2, factor = 2 } = {}) {
  const sm = smoothField(grid.p, grid.nx, grid.ny, 2);
  const view = { ...grid, p: sm, sample: grid.sample };
  const at = (la, lo) => grid.sample.call(view, sm, la, lo);
  const lats = range(-80, 80, res), lons = range(-180, 180 - res, res);
  const g0 = makeGrid(lats, lons, at);
  const g = upsampleBicubic(wrapLon(g0), factor);
  const [mn, mx] = minMax(g.v);
  const lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step;
  const isobars = [];
  for (let level = lo; level <= hi; level += step) {
    for (const line of contour(g, level)) {
      for (const part of normalizeLine(line)) if (part.length > 3) isobars.push(lineFeature(part, { hpa: level, major: level % 20 === 0 }));
    }
  }
  const r = Math.round(10 / res);
  const centers = [
    ...extrema(g0, r, 'max').filter((c) => c.value >= 1022 && Math.abs(c.lat) < 70).map((c) => ({ ...c, kind: 'alta' })),
    ...extrema(g0, r, 'min').filter((c) => c.value <= 1004 && Math.abs(c.lat) < 70).map((c) => ({ ...c, kind: 'baixa' })),
  ];
  return { isobars: fc(isobars), centers };
}

/** Isotérmicas da temperatura do ar (°C), de `step` em `step` graus, a partir de uma MeteoGrid global com `t`. */
export function buildIsotherms(grid, { step = 5, res = 2, factor = 2 } = {}) {
  const sm = smoothField(grid.t, grid.nx, grid.ny, 2);
  const at = (la, lo) => grid.sample(sm, la, lo);
  const g = upsampleBicubic(wrapLon(makeGrid(range(-80, 80, res), range(-180, 180 - res, res), at)), factor);
  const [mn, mx] = minMax(g.v);
  const feats = [];
  for (let level = Math.ceil(mn / step) * step; level <= mx; level += step) {
    for (const line of contour(g, level)) for (const part of normalizeLine(line)) if (part.length > 5) feats.push(lineFeature(part, { t: level }));
  }
  return fc(feats);
}
