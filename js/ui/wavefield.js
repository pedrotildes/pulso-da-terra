/* global maplibregl */
// Campo de cores da altura das ondas, gerado no browser a partir da grelha GFS-Wave (protocolo ondacor://).
import { rampColor } from './raincolors.js';

// [metros, [r, g, b, opacidade]] — mar calmo transparente; tons de mar, do ciano ao violeta e ao branco nas ondas enormes
export const WAVE_RAMP = [
  [0.3, [165, 243, 252, 0]],
  [1, [165, 243, 252, 0.16]],
  [2, [34, 211, 238, 0.32]],
  [3, [59, 130, 246, 0.45]],
  [4.5, [99, 102, 241, 0.56]],
  [6, [168, 85, 247, 0.64]],
  [8, [232, 121, 249, 0.72]],
  [11, [253, 244, 255, 0.82]],
];

/**
 * A altura das ondas na cor do tracejado (m): tons frios e claros que se leem sobre o mar escuro,
 * do cinzento-azulado (mar calmo) ao ciano, anil, violeta e quase branco (ondas enormes).
 */
export const WAVE_LINE_COLORS = [
  [0, '#94a3b8'], [1, '#a5f3fc'], [2, '#22d3ee'], [3, '#38bdf8'], [4.5, '#818cf8'], [6, '#c084fc'], [8, '#f0abfc'], [11, '#ffffff'],
];
/** Expressão do MapLibre: a cor pela altura (propriedade `ws`, em metros). */
export const waveColorExpr = (prop = 'ws') => ['interpolate', ['linear'], ['get', prop], ...WAVE_LINE_COLORS.flat()];

const SIZE = 64;

export function waveFieldPixels(grid, z, x, y, size = SIZE) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** z;
  for (let j = 0; j < size; j++) {
    const yy = (y + (j + 0.5) / size) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
    for (let i = 0; i < size; i++) {
      const lon = ((x + (i + 0.5) / size) / n) * 360 - 180;
      const s = grid.sampleAt(lat, lon);
      if (!s) continue;
      const [r, g, b, a] = rampColor(WAVE_RAMP, s.h);
      const k = (j * size + i) * 4;
      px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = Math.round(a * 255);
    }
  }
  return px;
}

let grid = null;
let version = 0;
export function setWaveFieldGrid(g) { grid = g; version++; }
export const waveFieldTiles = () => `ondacor://${version}/{z}/{x}/{y}`;

const canvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const toBlob = (c) => (c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise((res) => c.toBlob(res, 'image/png')));

export function registerWaveFieldProtocol() {
  maplibregl.addProtocol('ondacor', async (params) => {
    const m = params.url.match(/^ondacor:\/\/\d+\/(\d+)\/(\d+)\/(\d+)/);
    const c = canvas(SIZE, SIZE);
    if (grid && m) {
      const [, z, x, y] = m.map(Number);
      c.getContext('2d').putImageData(new ImageData(waveFieldPixels(grid, z, x, y), SIZE, SIZE), 0, 0);
    }
    return { data: await (await toBlob(c)).arrayBuffer() };
  });
}
