import { URLS } from '../config.js';
import { fetchJSON } from './fetch.js';
import { countryPT } from '../lib/countries.js';

const DIR_PT = (d) => d.replace(/W/g, 'O');
const PHRASES = [
  [/^(\d{4}) (.+?) Earthquakes?(?: \(.*\))?$/, (_, y, n) => `Sismo de ${n}`],
  [/^(.+?) Earthquakes?(?: \(.*\))?$/, (_, n) => `Sismo de ${n}`],
  [/^(\d+) km ([NSEW]{1,3}) of /, (_, km, d) => `${km} km a ${DIR_PT(d)} de `],
  [/^near the (north |south |east |west )?coast of /i, 'perto da costa de '],
  [/^off the (north |south |east |west )?coast of /i, 'ao largo da costa de '],
  [/^(North|South|East|West) of /, (_, d) => `a ${{ North: 'norte', South: 'sul', East: 'leste', West: 'oeste' }[d]} de `],
  [/^Azores-Cape St\. Vincent Ridge$/, 'Crista Açores–Cabo de São Vicente'],
  [/ region$/, ' (região)'],
];
/** Tradução ligeira dos locais da USGS ("12 km SSW of X" → "12 km a SSO de X"). */
export function placePT(place = '') {
  let s = place;
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  s = countryPT(s);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function normalizeUSGS(gj) {
  return (gj?.features ?? [])
    .filter((f) => f?.geometry?.coordinates && f.properties?.mag != null)
    .map((f) => {
      const p = f.properties;
      const [lon, lat, depth] = f.geometry.coordinates;
      return {
        id: `us-${f.id}`,
        cat: 'sismo',
        title: placePT(p.place || p.title || 'Sismo'),
        lat, lon,
        depth: depth ?? 0,
        mag: p.mag,
        time: p.time,
        url: p.url,
        alert: p.alert || undefined,
        source: 'USGS',
        extra: { tsunami: !!p.tsunami, felt: p.felt, magType: p.magType, sig: p.sig },
      };
    });
}

/** feed: 'day' | 'week' | 'month' (sismos de magnitude ≥ 2.5) */
export async function loadQuakes(feed = 'month') {
  const gj = await fetchJSON(URLS.usgs(`2.5_${feed}`), { source: 'USGS', ttlMs: 60e3 });
  return normalizeUSGS(gj);
}

const FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1';
export const HISTORY_FROM = 1900;
export const COUNT_FROM = 1973; // a partir daqui o catálogo global é quase completo para M ≥ 5

/** Maiores sismos desde 1900 e nº de sismos M ≥ 5 desde 1973, num raio à volta de um ponto. */
export async function loadQuakeHistory(lat, lon, { radiusKm = 300, minMag = 5.5 } = {}) {
  const q = `format=geojson&latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&maxradiuskm=${radiusKm}`;
  const opts = { source: 'USGS (catálogo histórico)', ttlMs: 86400e3, timeoutMs: 30000 };
  const [top, cnt] = await Promise.all([
    fetchJSON(`${FDSN}/query?${q}&starttime=${HISTORY_FROM}-01-01&minmagnitude=${minMag}&orderby=magnitude&limit=12`, opts),
    fetchJSON(`${FDSN}/count?${q}&starttime=${COUNT_FROM}-01-01&minmagnitude=5`, opts).catch(() => null),
  ]);
  return { top: normalizeUSGS(top), count5: cnt?.count ?? null, radiusKm };
}

/**
 * Resume o histórico para o painel.
 * @returns {{largest: object[], biggestSince: number|null, isRecord: boolean, perYear: number|null, rank: number|null}}
 */
export function summarizeHistory(ev, hist, now = Date.now()) {
  const same = (q) => q.id === ev.id || (Math.abs(q.time - ev.time) < 120e3 && Math.abs(q.mag - ev.mag) < 0.3);
  const others = hist.top.filter((q) => !same(q)).sort((a, b) => b.mag - a.mag || a.time - b.time);
  const earlierStronger = others.filter((q) => q.time < ev.time && q.mag >= ev.mag).sort((a, b) => b.time - a.time);
  const minListed = others.length ? Math.min(...others.map((q) => q.mag)) : Infinity;
  const isRecord = ev.mag >= 5.5 && !earlierStronger.length && (others.length < 12 || ev.mag >= minListed);
  const rank = ev.mag >= minListed || others.length < 12 ? others.filter((q) => q.mag > ev.mag).length + 1 : null;
  const years = (now - Date.UTC(COUNT_FROM, 0, 1)) / (365.25 * 86400e3);
  return {
    largest: others.slice(0, 6),
    biggestSince: earlierStronger.length ? new Date(earlierStronger[0].time).getUTCFullYear() : null,
    isRecord,
    rank: ev.mag >= 5.5 ? rank : null,
    perYear: hist.count5 != null ? hist.count5 / years : null,
  };
}
