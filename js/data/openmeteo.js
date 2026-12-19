import { URLS } from '../config.js';
import { fetchJSON, chunk } from './fetch.js';
import { detectWave } from '../lib/heat.js';
import { haversineKm } from '../lib/geo.js';

const qs = (pts) =>
  `latitude=${pts.map((p) => p[0]).join(',')}&longitude=${pts.map((p) => p[1]).join(',')}`;
const asArray = (r) => (Array.isArray(r) ? r : [r]);
const parseTime = (t) => (t ? Date.parse(`${t}Z`) : Date.now());

/** Nome aproximado do oceano/mar, para títulos didáticos. */
export function oceanName(lat, lon) {
  if (lat <= -55) return 'Oceano Austral';
  if (lat >= 66) return 'Oceano Ártico';
  if (lat >= 30 && lat <= 46 && lon >= -5.5 && lon <= 36) return 'Mar Mediterrâneo';
  if ((lat < -10 && lon >= 20 && lon <= 147) || (lat >= -10 && lat <= 30 && lon >= 40 && lon <= 100)) return 'Oceano Índico';
  if (lat >= 0) {
    const west = lat < 10 ? -77 : lat < 20 ? -87 : -100;
    if (lon >= west && lon <= 40) return 'Atlântico Norte';
    return 'Pacífico Norte';
  }
  if (lon >= -68 && lon <= 20) return 'Atlântico Sul';
  return 'Pacífico Sul';
}

export function nearestCity(lat, lon, cities, maxKm = 1200) {
  let best = null, bestD = Infinity;
  for (const [name, la, lo, country] of cities) {
    const d = haversineKm(lat, lon, la, lo);
    if (d < bestD) { bestD = d; best = { name, country, distKm: d }; }
  }
  return bestD <= maxKm ? best : null;
}

export const fmtLatLon = (lat, lon) =>
  `${Math.abs(lat).toFixed(0)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(0)}°${lon >= 0 ? 'E' : 'W'}`;

export function normalizeWaves(pts, rows) {
  const out = [];
  asArray(rows).forEach((r, i) => {
    const c = r?.current;
    if (!c || c.wave_height == null) return;
    const [lat, lon] = pts[i];
    out.push({
      id: `wv-${lat}_${lon}`,
      cat: 'ondulacao',
      title: `Ondulação de ${c.wave_height.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} m — ${oceanName(lat, lon)}`,
      lat, lon,
      time: parseTime(c.time),
      mag: c.wave_height,
      source: 'Open-Meteo Marine',
      extra: {
        dir: c.wave_direction, period: c.wave_period,
        swellH: c.swell_wave_height, swellDir: c.swell_wave_direction, swellPeriod: c.swell_wave_period,
        sst: c.sea_surface_temperature,
      },
    });
  });
  return out;
}

export async function loadWaves(oceanPts) {
  const parts = chunk(oceanPts, 200);
  const res = await Promise.all(parts.map((p) => fetchJSON(
    `${URLS.marine}?${qs(p)}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature&timezone=GMT`,
    { source: 'Open-Meteo Marine', ttlMs: 30 * 60e3 })));
  return normalizeWaves(oceanPts, res.flatMap(asArray));
}

export function normalizeAir(cities, rows) {
  const out = [];
  asArray(rows).forEach((r, i) => {
    const c = r?.current;
    if (!c || c.european_aqi == null) return;
    const [name, lat, lon, country] = cities[i];
    out.push({
      id: `aq-${name}`,
      cat: 'ar',
      title: `${name} (${country})`,
      lat, lon,
      time: parseTime(c.time),
      mag: c.european_aqi,
      source: 'Open-Meteo / CAMS (Copernicus)',
      extra: { pm2_5: c.pm2_5, pm10: c.pm10, no2: c.nitrogen_dioxide, o3: c.ozone, dust: c.dust, so2: c.sulphur_dioxide },
    });
  });
  return out;
}

export async function loadAir(cities) {
  const parts = chunk(cities, 150);
  const res = await Promise.all(parts.map((p) => fetchJSON(
    `${URLS.air}?${qs(p.map((c) => [c[1], c[2]]))}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,dust,sulphur_dioxide&timezone=GMT`,
    { source: 'Open-Meteo Qualidade do Ar', ttlMs: 30 * 60e3 })));
  return normalizeAir(cities, res.flatMap(asArray));
}

/**
 * Anomalia da temperatura média diária (3 dias passados + 4 de previsão) face à normal 1991–2020.
 * Devolve um evento por ponto da grelha (para colorir o mapa); vagas marcadas em extra.wave.
 */
export function normalizeHeat(land, rows, cities = []) {
  const out = [];
  asArray(rows).forEach((r, i) => {
    const d = r?.daily;
    if (!d?.time) return;
    const [lat, lon, , normals] = land[i];
    const days = d.time.map((t, k) => ({ date: t, tmean: d.temperature_2m_mean?.[k] }));
    const w = detectWave(days, normals);
    const city = nearestCity(lat, lon, cities, 900);
    const where = city ? `perto de ${city.name}` : fmtLatLon(lat, lon);
    const title = w.kind === 'calor' ? `Vaga de calor — ${where}`
      : w.kind === 'frio' ? `Vaga de frio — ${where}`
        : `Temperatura face ao normal — ${where}`;
    out.push({
      id: `ht-${lat}_${lon}`,
      cat: 'calor',
      title,
      lat, lon,
      time: Date.parse(`${d.time[0]}T00:00:00Z`),
      end: Date.parse(`${d.time.at(-1)}T23:59:59Z`),
      mag: w.kind ? w.peak : w.mean,
      source: 'Open-Meteo · normais NASA POWER 1991–2020',
      extra: { wave: w.kind, run: w.run, mean: w.mean, anoms: w.anoms, days, normals, city },
    });
  });
  return out;
}

export async function loadHeat(land, cities) {
  const parts = chunk(land, 150);
  const res = await Promise.all(parts.map((p) => fetchJSON(
    `${URLS.forecast}?${qs(p)}&elevation=${p.map((r) => (r[2] == null ? 'nan' : r[2])).join(',')}` +
      '&daily=temperature_2m_mean&past_days=3&forecast_days=4&timezone=GMT',
    { source: 'Open-Meteo', ttlMs: 60 * 60e3 })));
  return normalizeHeat(land, res.flatMap(asArray), cities);
}

/** Condições "agora" num ponto: tempo, mar e ar (cada um pode faltar). */
export async function loadPointNow(lat, lon) {
  const q = `latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}`;
  const [w, m, a] = await Promise.allSettled([
    fetchJSON(`${URLS.forecast}?${q}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,pressure_msl,cloud_cover&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&past_days=1&forecast_days=2&timezone=auto`,
      { source: 'Open-Meteo', ttlMs: 10 * 60e3 }),
    fetchJSON(`${URLS.marine}?${q}&current=wave_height,wave_direction,wave_period,sea_surface_temperature&timezone=auto`,
      { source: 'Open-Meteo Marine', ttlMs: 10 * 60e3 }),
    fetchJSON(`${URLS.air}?${q}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,dust&timezone=auto`,
      { source: 'Open-Meteo Qualidade do Ar', ttlMs: 10 * 60e3 }),
  ]);
  const val = (r) => (r.status === 'fulfilled' ? r.value : null);
  const marine = val(m);
  return {
    weather: val(w),
    marine: marine?.current?.wave_height != null || marine?.current?.sea_surface_temperature != null ? marine : null,
    air: val(a),
  };
}

/** Pressão ao nível do mar e vento a 10 m nos pontos indicados ([lat, lon][]). */
export async function loadPressure(points) {
  const parts = chunk(points, 170);
  const res = await Promise.all(parts.map((p) => fetchJSON(
    `${URLS.forecast}?${qs(p)}&current=pressure_msl,wind_speed_10m,wind_direction_10m&timezone=GMT`,
    { source: 'Open-Meteo (pressão)', ttlMs: 60 * 60e3 })));
  return res.flatMap(asArray).map((r, i) => ({
    lat: points[i][0], lon: points[i][1],
    p: r?.current?.pressure_msl, ws: r?.current?.wind_speed_10m, wd: r?.current?.wind_direction_10m,
  }));
}
