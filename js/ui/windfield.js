/* global maplibregl */
// Campo de cores da velocidade do vento (como o fundo do Windy): mosaicos gerados no próprio browser
// a partir da grelha do GFS, através do protocolo ventocor://versão/{z}/{x}/{y}.
import { rampColor } from './raincolors.js';
import { FIELD_PX, registerFieldProtocol } from './fieldtiles.js';

// [km/h, [r, g, b, opacidade]] — calmo quase transparente, tempestuoso bem marcado
export const WIND_RAMP = [
  [2, [125, 211, 252, 0]],
  [10, [125, 211, 252, 0.14]],
  [20, [45, 212, 191, 0.3]],
  [35, [163, 230, 53, 0.4]],
  [50, [250, 204, 21, 0.48]],
  [65, [251, 146, 60, 0.55]],
  [85, [239, 68, 68, 0.6]],
  [110, [217, 70, 239, 0.66]],
];


/** Pixels RGBA de um mosaico (z, x, y) em Web Mercator. */
export function windFieldPixels(grid, z, x, y, size = FIELD_PX) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** z;
  for (let j = 0; j < size; j++) {
    const yy = (y + (j + 0.5) / size) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
    for (let i = 0; i < size; i++) {
      const lon = ((x + (i + 0.5) / size) / n) * 360 - 180;
      const [u, v] = grid.wind(lat, lon);
      const [r, g, b, a] = rampColor(WIND_RAMP, Math.hypot(u, v) * 3.6);
      const k = (j * size + i) * 4;
      px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = Math.round(a * 255);
    }
  }
  return px;
}

let grid = null;
let version = 0;

export function setFieldGrid(g) {
  grid = g;
  version++;
}
export const fieldTiles = () => `ventocor://${version}/{z}/{x}/{y}`;

export function registerWindFieldProtocol() {
  registerFieldProtocol('ventocor', (z, x, y) => (grid ? windFieldPixels(grid, z, x, y) : null));
}
