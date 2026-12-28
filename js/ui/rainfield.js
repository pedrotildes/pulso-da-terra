// Chuva e neve previstas (NOAA GFS 0,5°): cores geradas na app a partir da grelha, com a mesma escala do radar e do
// satélite. É o que a camada «Chuva» mostra no modo «Previsão», porque o satélite e o radar só veem o que já caiu.
import { RAIN_RAMP, SNOW_RAMP, rampColor } from './raincolors.js';
import { registerFieldProtocol } from './fieldtiles.js';

const PX = 256; // o dobro das outras manchas: a chuva tem contornos nítidos, que a 128 px ficam aos quadrados

// A intensidade vem em unidades L = log2(1 + 10 × mm/h): 0,1 mm/h → 1; 1 → 3,5; 10 → 6,7; 100 → 10.
const LMAX = 11, N = 512;
/** O chuvisco (0,1 a ~0,4 mm/h) aparece aos poucos: o modelo espalha-o por áreas enormes e taparia o mapa. */
export const drizzleFade = (l) => { const t = Math.max(0, Math.min(1, (l - 1) / 1.4)); return t * t * (3 - 2 * t); };
const table = (ramp) => Array.from({ length: N + 1 }, (_, k) => {
  const l = (k / N) * LMAX;
  const [r, g, b, a] = rampColor(ramp, (2 ** l - 1) / 10);
  return [r, g, b, a * 255 * drizzleFade(l)];
});
const RAIN = table(RAIN_RAMP), SNOW = table(SNOW_RAMP);

/** `g` tem rainLog(lat, lon) e snow(lat, lon) (0 = chuva, 1 = neve). */
export function rainFieldPixels(g, z, x, y, size = PX) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** z;
  for (let j = 0; j < size; j++) {
    const yy = (y + (j + 0.5) / size) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
    for (let i = 0; i < size; i++) {
      const lon = ((x + (i + 0.5) / size) / n) * 360 - 180;
      const l = g.rainLog(lat, lon);
      if (!(l > 1)) continue;
      const q = Math.min(N, Math.round((l / LMAX) * N));
      const s = g.snow(lat, lon), a = RAIN[q], b = SNOW[q];
      const k = (j * size + i) * 4;
      for (let c = 0; c < 4; c++) px[k + c] = a[c] + (b[c] - a[c]) * s;
    }
  }
  return px;
}

let grid = null;
let version = 0;
export function setRainGrid(g) { grid = g; version++; }
export const rainFieldTiles = () => `chuvacor://${version}/{z}/{x}/{y}`;

export function registerRainFieldProtocol() {
  registerFieldProtocol('chuvacor', (z, x, y) => (grid?.rainGrid ? rainFieldPixels(grid, z, x, y) : null), PX);
}
