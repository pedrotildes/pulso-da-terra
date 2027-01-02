// Grelha de ondas do modelo GFS-Wave da NOAA (WaveWatch III), 0,5°: altura, direção e período.
// Gerada por tools/update_weather.py em data/meteo/waves.json.
import { fetchJSON } from './fetch.js';

const R = Math.PI / 180;

function decode(b64) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export class WaveGrid {
  constructor({ nx, ny, lon0, lat0, d, h, dir, t, meta = {} }) {
    Object.assign(this, { nx, ny, lon0, lat0, d, h, dir, t, meta });
  }

  /**
   * Estado do mar num ponto (interpolação que ignora as células de terra).
   * @returns {{h:number, dir:number, t:number}|null} altura (m), direção de onde vêm (°), período (s); null em terra
   */
  sampleAt(lat, lon) {
    const { nx, ny, lon0, lat0, d } = this;
    const fy = (lat0 - lat) / d;
    if (fy < 0 || fy > ny - 1) return null;
    let fx = ((lon - lon0) / d) % nx;
    if (fx < 0) fx += nx;
    const i = Math.min(ny - 2, Math.floor(fy)), j = Math.floor(fx), ty = fy - i, tx = fx - j;
    const j1 = (j + 1) % nx;
    const cells = [[i, j, (1 - ty) * (1 - tx)], [i, j1, (1 - ty) * tx], [i + 1, j, ty * (1 - tx)], [i + 1, j1, ty * tx]];
    let wsum = 0, h = 0, t = 0, ex = 0, ey = 0;
    for (const [a, b, w] of cells) {
      const k = a * nx + b;
      const hh = this.h[k];
      if (!Number.isFinite(hh) || w <= 0) continue;
      wsum += w; h += hh * w; t += this.t[k] * w;
      ex += Math.sin(this.dir[k] * R) * w; ey += Math.cos(this.dir[k] * R) * w; // média de ângulos por vetores
    }
    if (wsum < 0.3) return null;
    return { h: h / wsum, t: t / wsum, dir: ((Math.atan2(ex, ey) / R) + 360) % 360 };
  }

  /** Vetor de propagação (para onde vão as ondas), com comprimento = altura — usado pelas linhas. */
  propagation(lat, lon) {
    const s = this.sampleAt(lat, lon);
    if (!s) return [NaN, NaN];
    const to = (s.dir + 180) * R;
    return [Math.sin(to) * s.h, Math.cos(to) * s.h];
  }
}

export function waveGridFromJSON(json) {
  const h8 = decode(json.h), d8 = decode(json.dir), t8 = decode(json.t);
  const n = json.nx * json.ny;
  const h = new Float32Array(n), dir = new Float32Array(n), t = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    h[k] = h8[k] === 255 ? NaN : h8[k] / 10;
    dir[k] = (d8[k] * 360) / 256;
    t[k] = t8[k] / 4;
  }
  return new WaveGrid({ nx: json.nx, ny: json.ny, lon0: json.lon0, lat0: json.lat0, d: json.d, h, dir, t,
    meta: { source: json.source, run: json.run, valid: json.valid } });
}

/** Carrega a grelha de ondas; null se não existir ou tiver mais de 30 horas. */
export async function loadWaveGrid(url = './data/meteo/waves.json', now = Date.now(), version = null) {
  try {
    const json = await fetchJSON(`${url}?${version ? `v=${encodeURIComponent(version)}` : `t=${Math.floor(now / 600e3)}`}`, { source: 'NOAA GFS-Wave', timeoutMs: 25000 });
    if (now - Date.parse(json.valid) > 30 * 3600e3) return null;
    return waveGridFromJSON(json);
  } catch {
    return null;
  }
}
