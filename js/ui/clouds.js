// Nuvens, em duas versões:
// - satélite: o mosaico mundial de infravermelho do EUMETSAT (anel de satélites geoestacionários, de 3 em 3 horas,
//   com 2 a 3 horas de atraso), repintado em branco transparente: quanto mais frio o topo da nuvem, mais branco.
//   As nuvens muito baixas e o nevoeiro têm quase a temperatura do chão e veem-se mal.
// - previsão: a nebulosidade total do modelo GFS da NOAA (0–100 %), no modo «Previsão» da linha do tempo.

// Mosaicos de 512 px: 4 vezes menos pedidos (o browser só abre 6 ligações de cada vez a este servidor).
const EUM_WMS = (iso, size = 512, bbox = '{bbox-epsg-3857}') =>
  'https://view.eumetsat.int/geoserver/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=mumi:worldcloudmap_ir108&STYLES=' +
  `&CRS=EPSG:3857&BBOX=${bbox}&WIDTH=${size}&HEIGHT=${size}&FORMAT=image/png&TIME=${iso}`;
const WORLD = '-20037508,-20037508,20037508,20037508';
const STEP = 3 * 3600e3;
const isoOf = (t) => `${new Date(t).toISOString().slice(0, 19)}Z`;
export const CLOUD_RGB = [245, 247, 250];

/** Infravermelho (cinzento) → branco transparente: superfícies quentes (escuras) ficam transparentes. */
export function cloudAlpha(v) {
  if (v <= 105) return 0;
  return Math.min(235, Math.round(((v - 105) / 110) ** 1.2 * 235));
}

export function recolorCloud(d) {
  for (let i = 0; i < d.length; i += 4) {
    const a = cloudAlpha(d[i]);
    d[i] = CLOUD_RGB[0]; d[i + 1] = CLOUD_RGB[1]; d[i + 2] = CLOUD_RGB[2]; d[i + 3] = a;
  }
}

/** Horas de 3 em 3 (mais recente primeiro), a começar na hora certa anterior a `now`. */
export function threeHours(now, count) {
  const start = Math.floor(now / STEP) * STEP;
  return Array.from({ length: count }, (_, k) => start - k * STEP);
}

/**
 * Imagens das últimas 15 horas (6, de 3 em 3 h). O servidor devolve a imagem mais próxima quando uma hora ainda não foi publicada,
 * por isso a mais recente é a primeira hora cuja imagem (pequena, do mundo inteiro) é diferente da anterior.
 */
export async function cloudFrames(n = 6, now = Date.now()) {
  const cands = threeHours(now, 5);
  const bytes = async (t) => {
    const r = await fetch(EUM_WMS(isoOf(t), 64, WORLD));
    if (!r.ok) throw new Error(`EUMETSAT ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let latest = null;
  let prev = await bytes(cands[0]);
  for (let k = 1; k < cands.length; k++) {
    const cur = await bytes(cands[k]);
    if (!same(prev, cur)) { latest = cands[k - 1]; break; }
    prev = cur;
  }
  if (latest == null) throw new Error('Nuvens por satélite indisponíveis de momento');
  return Array.from({ length: n }, (_, k) => latest - (n - 1 - k) * STEP)
    .map((time) => ({ tiles: EUM_WMS(isoOf(time)).replace('https://', 'nuvens://'), tileSize: 512, time }));
}

// ── Nebulosidade prevista (GFS): mosaicos gerados na app a partir da grelha ──
const SIZE = 64;
let grid = null;
let smooth = null;
let version = 0;

/** A nebulosidade suavizada (duas passagens de média 3×3, com a longitude a dar a volta): sem quadrados de 1°. */
export function smoothCover(g) {
  const { nx, ny } = g;
  let a = Float32Array.from(g.c);
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(nx * ny);
    for (let i = 0; i < ny; i++) {
      for (let j = 0; j < nx; j++) {
        let s = 0, n = 0;
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          if (ii < 0 || ii >= ny) continue;
          for (let dj = -1; dj <= 1; dj++) { s += a[ii * nx + ((j + dj + nx) % nx)]; n++; }
        }
        b[i * nx + j] = s / n;
      }
    }
    a = b;
  }
  return a;
}

export function setCloudGrid(g) {
  grid = g;
  smooth = g?.c ? smoothCover(g) : null;
  version++;
}
export const cloudFieldTiles = () => `nuvemcor://${version}/{z}/{x}/{y}`;

/** Branco discreto: abaixo de 30 % nada; o céu muito nublado mais branco (no máximo ~60 % de opacidade). */
export function coverAlpha(pct) {
  if (!(pct > 30)) return 0;
  return Math.round(Math.min(1, (pct - 30) / 70) ** 1.5 * 150);
}

/** `g` tem cloud(lat, lon); na app usa-se a nebulosidade suavizada da grelha atual. */
export function cloudFieldPixels(g, z, x, y, size = SIZE) {
  const px = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** z;
  for (let j = 0; j < size; j++) {
    const yy = (y + (j + 0.5) / size) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
    for (let i = 0; i < size; i++) {
      const lon = ((x + (i + 0.5) / size) / n) * 360 - 180;
      const a = coverAlpha(g.cloud(lat, lon));
      if (!a) continue;
      const k = (j * size + i) * 4;
      px[k] = CLOUD_RGB[0]; px[k + 1] = CLOUD_RGB[1]; px[k + 2] = CLOUD_RGB[2]; px[k + 3] = a;
    }
  }
  return px;
}

const canvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const toBlob = (c) => (c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise((res) => c.toBlob(res, 'image/png')));

export function registerCloudProtocols() {
  maplibregl.addProtocol('nuvens', async (params, abortController) => {
    const url = `https://${params.url.slice(params.url.indexOf('://') + 3)}`;
    // Um erro não devolve um mosaico vazio: assim o mapa volta a pedi-lo, em vez de ficar com um buraco.
    const res = await fetch(url, { signal: abortController.signal });
    if (!res.ok) throw new Error(`EUMETSAT ${res.status}`);
    const bmp = await createImageBitmap(await res.blob());
    const c = canvas(bmp.width, bmp.height);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
    recolorCloud(img.data);
    ctx.putImageData(img, 0, 0);
    return { data: await (await toBlob(c)).arrayBuffer() };
  });
  maplibregl.addProtocol('nuvemcor', async (params) => {
    const m = params.url.match(/^nuvemcor:\/\/\d+\/(\d+)\/(\d+)\/(\d+)/);
    const c = canvas(SIZE, SIZE);
    if (grid?.c && smooth && m) {
      const [, z, x, y] = m.map(Number);
      const g = { cloud: (lat, lon) => grid.sample(smooth, lat, lon) };
      c.getContext('2d').putImageData(new ImageData(cloudFieldPixels(g, z, x, y), SIZE, SIZE), 0, 0);
    }
    return { data: await (await toBlob(c)).arrayBuffer() };
  });
}
