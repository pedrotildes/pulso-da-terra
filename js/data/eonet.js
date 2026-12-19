import { URLS } from '../config.js';
import { fetchJSON } from './fetch.js';
import { countryPT } from '../lib/countries.js';

const CAT_MAP = {
  severeStorms: 'tempestade',
  wildfires: 'incendio',
  volcanoes: 'vulcao',
  floods: 'cheia',
  drought: 'seca',
  tempExtremes: 'calor',
};

export const OPEN_END = 8.64e15; // evento ainda aberto

function centroid(g) {
  if (g.type === 'Point') return g.coordinates;
  const ring = g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0];
  const pts = ring.slice(0, -1);
  const s = pts.reduce((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
  return [s[0] / pts.length, s[1] / pts.length];
}

const TITLE_PT = [
  [/^Tropical Cyclone /i, 'Ciclone tropical '],
  [/^Typhoon /i, 'Tufão '],
  [/^Hurricane /i, 'Furacão '],
  [/^Tropical Storm /i, 'Tempestade tropical '],
  [/^Tropical Depression /i, 'Depressão tropical '],
  [/^Super Typhoon /i, 'Super tufão '],
  [/ Volcano, /, ' (vulcão), '],
  [/^Wildfire /i, 'Incêndio '],
  [/ Wildfire$/i, ' (incêndio)'],
  [/^Prescribed Fire /i, 'Fogo controlado '],
  [/ Prescribed Fire$/i, ' (fogo controlado)'],
  [/^Flood(s|ing)? (in )?/i, 'Cheia: '],
  [/^Drought (in )?/i, 'Seca: '],
];
export function titlePT(t) {
  let s = t || '';
  for (const [re, rep] of TITLE_PT) s = s.replace(re, rep);
  return countryPT(s);
}

export function normalizeEONET(json) {
  const out = [];
  for (const ev of json?.events ?? []) {
    const cat = CAT_MAP[ev.categories?.[0]?.id];
    if (!cat || !ev.geometry?.length) continue;
    const geoms = [...ev.geometry].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const last = geoms.at(-1);
    const [lon, lat] = centroid(last);
    const time = Date.parse(geoms[0].date);
    const lastTime = Date.parse(last.date);
    const end = ev.closed ? Date.parse(ev.closed) : cat === 'tempestade' ? lastTime : OPEN_END;
    const e = {
      id: `eo-${ev.id}`,
      cat,
      title: titlePT(ev.title),
      lat, lon, time, end,
      url: ev.sources?.[0]?.url || ev.link,
      source: `NASA EONET${ev.sources?.[0]?.id ? ` / ${ev.sources[0].id}` : ''}`,
      extra: { open: !ev.closed },
    };
    if (cat === 'tempestade') {
      e.track = geoms
        .filter((g) => g.type === 'Point')
        .map((g) => ({ lon: g.coordinates[0], lat: g.coordinates[1], time: Date.parse(g.date), value: g.magnitudeValue }));
      const winds = e.track.map((t) => t.value).filter((v) => v != null);
      if (winds.length) e.mag = Math.max(...winds); // nós (kt)
      e.extra.unit = 'kt';
    }
    if (last.type === 'Polygon') e.extra.polygon = last;
    out.push(e);
  }
  return out;
}

export async function loadEonet(days = 30) {
  const json = await fetchJSON(URLS.eonet(days), { source: 'NASA EONET', ttlMs: 15 * 60e3, timeoutMs: 40000 });
  return normalizeEONET(json);
}
