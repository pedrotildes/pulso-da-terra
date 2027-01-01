// Grandes tempestades das latitudes médias (ciclones extratropicais): data/meteo/tempestades.json,
// feito por tools/update_weather.py a partir das análises e da previsão do GFS da NOAA.
import { fetchJSON } from './fetch.js';
import { oceanName } from './openmeteo.js';
import { haversineKm } from '../lib/geo.js';
import { HOUR } from '../lib/time.js';

const MAX_AGE = 30 * HOUR;
export const isExtratropical = (ev) => !!ev.extra?.extratropical;

// [lat mín., lat máx., lon mín., lon máx., nome]; vale a primeira que servir
const REGIONS = [
  [36, 41, -33, -24, 'nos Açores'], [30, 34.5, -20, -14, 'na Madeira'], [36, 44, -9.5, 0, 'na Península Ibérica'],
  [43, 49, -13, 0, 'no Golfo da Biscaia'], [33, 47, -24, -9.5, 'ao largo de Portugal'], [47, 62, -30, -10.5, 'a oeste da Irlanda'],
  [49, 61, -10.5, 2, 'nas Ilhas Britânicas'], [51, 62, 2, 9, 'no Mar do Norte'], [62, 69, -28, -10, 'na Islândia'], [61, 75, -10, 25, 'no Mar da Noruega'],
  [53, 72, 9, 32, 'na Escandinávia e no Báltico'], [30, 43, 0, 37, 'no Mediterrâneo'], [43, 53, 0, 20, 'na Europa Central'], [43, 66, 20, 60, 'na Europa de Leste'],
  [54, 75, -62, -28, 'junto à Gronelândia'], [41, 54, -60, -44, 'ao largo da Terra Nova'], [44, 54, -80, -60, 'no leste do Canadá'], [30, 44, -76, -60, 'ao largo da costa leste dos EUA'],
  [30, 50, -100, -76, 'no leste da América do Norte'], [50, 72, -100, -62, 'na Baía de Hudson'], [30, 72, -122, -100, 'no oeste da América do Norte'],
  [52, 62, -160, -128, 'no Golfo do Alasca'], [30, 52, -142, -122, 'ao largo da costa oeste da América do Norte'], [54, 66, 166, 180, 'no Mar de Bering'], [54, 66, -180, -160, 'no Mar de Bering'],
  [47, 54, 166, 180, 'junto às ilhas Aleutas'], [47, 54, -180, -160, 'junto às ilhas Aleutas'], [49, 62, 152, 166, 'junto à península de Kamchatka'], [42, 50, 143, 160, 'nas ilhas Curilas'],
  [46, 62, 135, 152, 'no Mar de Okhotsk'], [34, 46, 128, 140, 'no Mar do Japão'], [30, 42, 140, 160, 'a leste do Japão'], [30, 75, 45, 140, 'na Ásia'],
  [-50, -33, 165, 180, 'na Nova Zelândia'], [-50, -30, 150, 165, 'no Mar da Tasmânia'], [-50, -30, 113, 150, 'a sul da Austrália'], [-60, -36, -80, -55, 'no sul da América do Sul'], [-45, -30, 10, 35, 'a sul de África'],
];

/** «no Golfo do Alasca», «a oeste da Irlanda»… */
export function stormRegion(lat, lon) {
  return REGIONS.find(([a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d)?.[4] ?? `no ${oceanName(lat, lon)}`;
}

/** O ponto mais grave: primeiro o nível, depois o vento. */
export const worst = (pts) => pts.reduce((m, p) => (!m || p.level > m.level || (p.level === m.level && p.value > m.value) ? p : m), null);

/** Junta os ficheiros da NOAA à forma comum dos eventos. Os pontos depois de `now` são previsão. */
export function normalizeStorms(json, now = Date.now()) {
  return json.storms.map((s) => {
    const track = s.pts.map((p) => ({ time: p.t * 1000, lat: p.lat, lon: p.lon, value: p.kt, p: p.p, land: p.land, landLat: p.lla, landLon: p.llo, home: p.home, level: p.lv }));
    const past = track.filter((p) => p.time <= now);
    const here = past.at(-1) ?? track[0];
    const top = past.some((p) => p.level) ? worst(past) : here; // o título diz onde foi mais forte ou, se ainda não o foi, onde está
    return {
      id: `et-${s.id}`, cat: 'tempestade', title: `Tempestade ${stormRegion(top.lat, top.lon)}`, lat: here.lat, lon: here.lon,
      time: track[0].time, end: track.at(-1).time, mag: Math.max(...(past.length ? past : track).map((p) => p.value)),
      source: 'NOAA GFS', url: 'https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast', track, extra: { extratropical: true, unit: 'kt' },
    };
  });
}

/** Falha se não houver ficheiro ou se for antigo, para a app poder dizer que não tem estes dados. */
export async function loadExtratropical(now = Date.now()) {
  const json = await fetchJSON(`./data/meteo/tempestades.json?t=${Math.floor(now / 600e3)}`, { source: 'NOAA GFS (tempestades)', timeoutMs: 20000 });
  if (now - Date.parse(json.run) > MAX_AGE) throw new Error('Os dados das tempestades extratropicais estão desatualizados');
  return normalizeStorms(json, now);
}

/** Um ciclone tropical também aparece nas grelhas do GFS: enquanto a NASA o segue, conta só esse. */
export function withoutTropical(list) {
  const tropical = list.filter((e) => !isExtratropical(e)).flatMap((e) => e.track ?? []);
  if (!tropical.length) return list;
  const same = (p) => tropical.some((q) => Math.abs(q.time - p.time) <= 9 * HOUR && haversineKm(p.lat, p.lon, q.lat, q.lon) <= 600);
  return list.flatMap((e) => {
    if (!isExtratropical(e)) return [e];
    const track = e.track.filter((p) => !same(p));
    return track.length === e.track.length ? [e] : track.some((p) => p.level) ? [{ ...e, track, time: track[0].time, end: track.at(-1).time }] : [];
  });
}
