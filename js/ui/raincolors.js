/* global maplibregl */
// Chuva em tons frios: as imagens do radar e do satélite são convertidas pixel a pixel em intensidade (mm/h)
// e repintadas com a mesma escala (menta → verde-água → ciano → azul → índigo → violeta); a neve fica branco-lilás.
import { IMERG_LIQUID, IMERG_FROZEN } from '../data/imerg-palette.js';
import { RADAR_UNIVERSAL_BLUE } from '../data/radar-palette.js';

// [mm/h, [r, g, b, opacidade]]
export const RAIN_RAMP = [
  [0.1, [190, 252, 228, 0.6]],
  [0.5, [110, 231, 183, 0.8]],
  [1, [45, 212, 191, 0.82]],
  [2, [34, 211, 238, 0.88]],
  [4, [56, 189, 248, 0.92]],
  [8, [96, 165, 250, 0.96]],
  [16, [129, 140, 248, 1]],
  [32, [167, 139, 250, 1]],
  [64, [232, 121, 249, 1]],
];
// Neve: brancos e cinzentos-azulados, para não se confundir com a chuva forte (violeta).
export const SNOW_RAMP = [
  [0.1, [226, 232, 240, 0.5]],
  [1, [241, 245, 249, 0.8]],
  [5, [255, 255, 255, 0.95]],
  [20, [255, 255, 255, 1]],
];

/** Cor para uma intensidade (interpolação em escala logarítmica). */
export function rampColor(ramp, rate) {
  if (!(rate > 0)) return [0, 0, 0, 0];
  if (rate <= ramp[0][0]) return ramp[0][1];
  for (let k = 1; k < ramp.length; k++) {
    const [r1, c1] = ramp[k];
    if (rate <= r1) {
      const [r0, c0] = ramp[k - 1];
      const t = (Math.log(rate) - Math.log(r0)) / (Math.log(r1) - Math.log(r0));
      return c0.map((v, i) => v + (c1[i] - v) * t);
    }
  }
  return ramp.at(-1)[1];
}

/** Refletividade do radar (dBZ) → chuva (mm/h), relação de Marshall–Palmer: Z = 200·R^1,6. */
export function dbzToRate(dbz) {
  return (10 ** (dbz / 10) / 200) ** (1 / 1.6);
}

// Cor IMERG → [mm/h, neve?]; cores que não estão na tabela usam a mais próxima.
const PALETTE = [...IMERG_LIQUID.map((e) => [...e, 0]), ...IMERG_FROZEN.map((e) => [...e, 1])];
const LUT = new Map(PALETTE.map(([r, g, b, rate, frozen]) => [(r << 16) | (g << 8) | b, [rate, frozen]]));
export function imergLookup(r, g, b) {
  const key = (r << 16) | (g << 8) | b;
  let v = LUT.get(key);
  if (v === undefined) {
    let best = null, bd = Infinity;
    for (const [pr, pg, pb, rate, frozen] of PALETTE) {
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
      if (d < bd) { bd = d; best = [rate, frozen]; }
    }
    v = bd <= 900 ? best : null; // demasiado longe de qualquer cor da tabela: ignora
    LUT.set(key, v);
  }
  return v;
}

const MIN_DBZ = 8; // abaixo disto é sobretudo ruído do radar

// Cor do radar (RGBA) → dBZ; o browser pode arredondar ligeiramente as cores semitransparentes, por isso
// as cores que não coincidem exatamente usam a mais próxima da tabela.
const RLUT = new Map(RADAR_UNIVERSAL_BLUE.map(([r, g, b, a, dbz]) => [`${r},${g},${b},${a}`, dbz]));
export function radarDbz(r, g, b, a) {
  const key = `${r},${g},${b},${a}`;
  let v = RLUT.get(key);
  if (v === undefined) {
    let bd = Infinity;
    v = null;
    for (const [pr, pg, pb, pa, dbz] of RADAR_UNIVERSAL_BLUE) {
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2 + (pa - a) ** 2;
      if (d < bd) { bd = d; v = dbz; }
    }
    if (bd > 1200) v = null;
    RLUT.set(key, v);
  }
  return v;
}

/** Radar RainViewer («Universal Blue») → escala fria. Altera os pixels no próprio array. */
export function recolorRadar(px) {
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const dbz = radarDbz(px[i], px[i + 1], px[i + 2], px[i + 3]);
    if (dbz == null || dbz < MIN_DBZ) { px[i + 3] = 0; continue; }
    const [r, g, b, a] = rampColor(RAIN_RAMP, dbzToRate(dbz));
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.round(a * 255);
  }
  return px;
}

/** Satélite GPM IMERG (cores da NASA) → mesma escala fria. */
export function recolorImerg(px) {
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const v = imergLookup(px[i], px[i + 1], px[i + 2]);
    if (!v) { px[i + 3] = 0; continue; }
    const [r, g, b, a] = rampColor(v[1] ? SNOW_RAMP : RAIN_RAMP, v[0]);
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.round(a * 255 * (px[i + 3] / 255));
  }
  return px;
}

const canvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const toBlob = (c) => (c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise((res) => c.toBlob(res, 'image/png')));
let empty = null;
async function emptyTile() {
  if (!empty) {
    const c = canvas(1, 1);
    c.getContext('2d'); // sem contexto, o browser recusa-se a exportar a imagem
    empty = await (await toBlob(c)).arrayBuffer();
  }
  return empty.slice(0);
}

/** Regista os protocolos chuvaradar:// e chuvasat:// (o URL real é o mesmo com https://). */
export function registerRainProtocols() {
  const handler = (recolor) => async (params, abortController) => {
    const url = `https://${params.url.slice(params.url.indexOf('://') + 3)}`;
    try {
      const res = await fetch(url, { signal: abortController.signal });
      if (!res.ok) return { data: await emptyTile() };
      const bmp = await createImageBitmap(await res.blob());
      const c = canvas(bmp.width, bmp.height);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
      recolor(img.data);
      ctx.putImageData(img, 0, 0);
      return { data: await (await toBlob(c)).arrayBuffer() };
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      return { data: await emptyTile() }; // zona sem radar ou imagem indisponível
    }
  };
  maplibregl.addProtocol('chuvaradar', handler(recolorRadar));
  maplibregl.addProtocol('chuvasat', handler(recolorImerg));
}

/** Gradiente CSS da escala, para a legenda. */
export function rampCSS(ramp) {
  return `linear-gradient(90deg,${ramp.map(([, [r, g, b]]) => `rgb(${r | 0},${g | 0},${b | 0})`).join(',')})`;
}
