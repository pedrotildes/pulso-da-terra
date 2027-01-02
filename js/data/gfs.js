// Campos meteorológicos em grelha: vento (u, v), pressão e chuva.
// Fonte principal: data/meteo/gfs.json (NOAA GFS 1°, gerado por tools/update_weather.py).
// Alternativa: a grelha grosseira da Open-Meteo (10° × 15°), se o ficheiro não existir.
import { fetchJSON } from './fetch.js';

function decode(b64, Type) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}

/**
 * Grelha regular global: latitude de lat0 para sul em passos de dy, longitude de lon0 para leste em passos de dx.
 * Os arrays são linha a linha (norte → sul).
 */
export class MeteoGrid {
  constructor({ nx, ny, lon0, lat0, dx, dy, u, v, p, c = null, t = null, rainGrid = null, meta = {} }) {
    Object.assign(this, { nx, ny, lon0, lat0, dx, dy, u, v, p, c, t, rainGrid, meta });
  }

  /** Interpolação bilinear de um array no ponto (lat, lon), com a longitude a dar a volta. */
  sample(arr, lat, lon) {
    const { nx, ny, lon0, lat0, dx, dy } = this;
    const fy = Math.max(0, Math.min(ny - 1.0001, (lat0 - lat) / dy));
    let fx = ((lon - lon0) / dx) % nx;
    if (fx < 0) fx += nx;
    const i = Math.floor(fy), j = Math.floor(fx), ty = fy - i, tx = fx - j;
    const j1 = (j + 1) % nx;
    const a = arr[i * nx + j], b = arr[i * nx + j1], c = arr[(i + 1) * nx + j], e = arr[(i + 1) * nx + j1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
  }

  /** Vento [u, v] em m/s (u para leste, v para norte). */
  wind(lat, lon) {
    return [this.sample(this.u, lat, lon), this.sample(this.v, lat, lon)];
  }

  pressure(lat, lon) { return this.p ? this.sample(this.p, lat, lon) : NaN; }
  // A chuva tem grelha própria (0,5°): rainGrid = { nx, ny, lon0, lat0, dx, dy, l, s }
  /** Intensidade da chuva ou neve em log2(1 + 10 × mm/h). */
  rainLog(lat, lon) { return this.rainGrid ? this.sample.call(this.rainGrid, this.rainGrid.l, lat, lon) : NaN; }
  /** Neve (1) ou chuva (0). */
  snow(lat, lon) { return this.rainGrid?.s ? this.sample.call(this.rainGrid, this.rainGrid.s, lat, lon) : 0; }
  /** Intensidade em mm/h. */
  rain(lat, lon) { return (2 ** this.rainLog(lat, lon) - 1) / 10; }
  /** Temperatura do ar a 2 m, em °C. */
  temp(lat, lon) { return this.t ? this.sample(this.t, lat, lon) : NaN; }
  /** Nebulosidade total, em % (0–100). */
  cloud(lat, lon) { return this.c ? this.sample(this.c, lat, lon) : NaN; }
}

/** A chuva do JSON: `rain` (0,5°, com neve) ou, se essa falhou, `r` (1°, sem neve). */
function rainGridFrom(json) {
  const at = ({ nx, ny, d }) => ({ nx, ny, lon0: -180, lat0: 90, dx: d, dy: d });
  if (json.rain) {
    const b = decode(json.rain.v, Uint8Array);
    return { ...at(json.rain), l: Float32Array.from(b, (x) => (x & 127) / 12), s: Float32Array.from(b, (x) => x >> 7) };
  }
  return json.r ? { ...at(json), l: Float32Array.from(decode(json.r, Uint8Array), (x) => x / 25), s: null } : null;
}

/** Converte o JSON compacto do GFS em MeteoGrid (u, v em m/s; p em hPa). */
export function gridFromGFS(json) {
  const n = json.nx * json.ny;
  const u = new Float32Array(n), v = new Float32Array(n);
  const ui = decode(json.u, Int8Array), vi = decode(json.v, Int8Array);
  for (let k = 0; k < n; k++) { u[k] = ui[k] / 2; v[k] = vi[k] / 2; }
  let p = null;
  if (json.p) { const pi = decode(json.p, Int16Array); p = new Float32Array(n); for (let k = 0; k < n; k++) p[k] = (pi[k] + 10000) / 10; }
  const c = json.c ? Float32Array.from(decode(json.c, Uint8Array)) : null;
  const t = json.t ? Float32Array.from(decode(json.t, Uint8Array), (x) => x / 1.7 - 90) : null;
  return new MeteoGrid({ nx: json.nx, ny: json.ny, lon0: json.lon0, lat0: json.lat0, dx: json.d, dy: json.d, u, v, p, c, t, rainGrid: rainGridFrom(json),
    meta: { source: json.source, run: json.run, valid: json.valid, fh: json.fh } });
}

/** Vento (de onde sopra, em graus; velocidade em km/h) → componentes u, v em m/s. */
export function toUV(wdDeg, wsKmh) {
  const ms = wsKmh / 3.6, a = (wdDeg * Math.PI) / 180;
  return [-ms * Math.sin(a), -ms * Math.cos(a)];
}

/** Grelha grosseira a partir das amostras da Open-Meteo ({lat, lon, p, ws, wd}), usada se não houver GFS. */
export function gridFromSamples(samples, { lats, lons }) {
  const nx = lons.length, ny = lats.length;
  const latsN = [...lats].sort((a, b) => b - a); // norte → sul
  const idx = new Map(samples.map((s) => [`${s.lat},${s.lon}`, s]));
  const u = new Float32Array(nx * ny), v = new Float32Array(nx * ny), p = new Float32Array(nx * ny);
  latsN.forEach((la, i) => lons.forEach((lo, j) => {
    const s = idx.get(`${la},${lo}`);
    const [uu, vv] = s && Number.isFinite(s.ws) ? toUV(s.wd ?? 0, s.ws) : [0, 0];
    u[i * nx + j] = uu; v[i * nx + j] = vv; p[i * nx + j] = s?.p ?? 1013;
  }));
  return new MeteoGrid({ nx, ny, lon0: lons[0], lat0: latsN[0], dx: lons[1] - lons[0], dy: latsN[0] - latsN[1], u, v, p,
    meta: { source: 'Open-Meteo (grelha 10° × 15°)', coarse: true } });
}

/** Carrega a grelha da NOAA; devolve null se não existir ou tiver mais de 30 horas. */
/** `version`: a corrida que se espera (no endereço, para a cache do browser não misturar corridas). */
export async function loadGFS(url = './data/meteo/gfs.json', now = Date.now(), version = null) {
  try {
    const json = await fetchJSON(`${url}?${version ? `v=${encodeURIComponent(version)}` : `t=${Math.floor(now / 600e3)}`}`, { source: 'NOAA GFS', timeoutMs: 20000 });
    if (now - Date.parse(json.valid) > 30 * 3600e3) return null;
    return gridFromGFS(json);
  } catch {
    return null;
  }
}
