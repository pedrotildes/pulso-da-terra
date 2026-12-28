// Temperatura do ar a 2 m (NOAA GFS 1°), em terra e no mar: cores translúcidas geradas na app a partir da grelha
// e isotérmicas de 5 em 5 °C (lib/isolines.js). Sem a mancha de cor, a temperatura fica na cor das isotérmicas.
import { FIELD_PX, registerFieldProtocol } from './fieldtiles.js';

/** Escala de cores (°C), com paragens de 10 em 10 graus. */
export const TEMP_RAMP = [
  [-50, '#f5d0fe'], [-40, '#c084fc'], [-30, '#8b5cf6'], [-20, '#6366f1'], [-10, '#3b82f6'], [0, '#67e8f9'],
  [10, '#86efac'], [20, '#fde047'], [30, '#f97316'], [40, '#dc2626'], [50, '#7f1d1d'],
];
/** A parte da escala que vai na legenda (−20 a 40 °C). */
export const TEMP_LEGEND = TEMP_RAMP.filter(([t]) => t >= -20 && t <= 40).map(([, c]) => c);
/** Expressão do MapLibre: a cor pela temperatura (propriedade `t`, em °C). */
export const tempColorExpr = (prop = 't') => ['interpolate', ['linear'], ['get', prop], ...TEMP_RAMP.flat()];

const RGB = TEMP_RAMP.map(([t, h]) => [t, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))]);
export function tempRGB(t) {
  if (!(t > RGB[0][0])) return RGB[0][1];
  for (let i = 1; i < RGB.length; i++) {
    if (t <= RGB[i][0]) {
      const k = (t - RGB[i - 1][0]) / (RGB[i][0] - RGB[i - 1][0]);
      return RGB[i - 1][1].map((v, c) => Math.round(v + (RGB[i][1][c] - v) * k));
    }
  }
  return RGB.at(-1)[1];
}

const ALPHA = 190; // ~75 %: as cores batem com a legenda e ainda se veem o relevo e as costas
// Cores já calculadas de meio em meio grau (−50 a 50 °C): a animação da previsão refaz muitos mosaicos por hora
const LUT = Array.from({ length: 201 }, (_, k) => tempRGB(k / 2 - 50));

export function tempFieldPixels(g, z, x, y, size = FIELD_PX) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** z;
  for (let j = 0; j < size; j++) {
    const yy = (y + (j + 0.5) / size) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
    for (let i = 0; i < size; i++) {
      const t = g.temp(lat, ((x + (i + 0.5) / size) / n) * 360 - 180);
      if (!Number.isFinite(t)) continue;
      const c = LUT[Math.max(0, Math.min(200, Math.round((t + 50) * 2)))];
      const k = (j * size + i) * 4;
      px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = ALPHA;
    }
  }
  return px;
}

let grid = null;
let version = 0;
export function setTempGrid(g) { grid = g; version++; }
export const tempFieldTiles = () => `tempcor://${version}/{z}/{x}/{y}`;

export function registerTempFieldProtocol() {
  registerFieldProtocol('tempcor', (z, x, y) => (grid?.t ? tempFieldPixels(grid, z, x, y) : null));
}
