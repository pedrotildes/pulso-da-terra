import { URLS } from '../config.js';
import { fetchJSON } from './fetch.js';
import { isoDay } from '../lib/time.js';
import { countryPT } from '../lib/countries.js';

const CAT_MAP = { FL: 'cheia', DR: 'seca', VO: 'vulcao', WF: 'incendio', TC: 'tempestade' };
const parseUTC = (s) => (s ? Date.parse(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`) : NaN);

function titlePT(type, p) {
  const where = countryPT((p.country || '').replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, ''));
  switch (type) {
    case 'FL': return `Cheia — ${where || p.name}`;
    case 'DR': return `Seca — ${p.eventname || where}`;
    case 'WF': return `Incêndio florestal — ${where || p.name}`;
    case 'VO': return `${p.eventname || p.name} (vulcão)`;
    case 'TC': return `Ciclone ${p.eventname || p.name}`;
    default: return p.name;
  }
}

export function normalizeGDACS(gj) {
  return (gj?.features ?? [])
    .filter((f) => CAT_MAP[f.properties?.eventtype] && f.geometry?.type === 'Point')
    .map((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      return {
        id: `gd-${p.eventtype}-${p.eventid}`,
        cat: CAT_MAP[p.eventtype],
        title: titlePT(p.eventtype, p),
        lat, lon,
        time: parseUTC(p.fromdate),
        end: parseUTC(p.todate),
        alert: (p.alertlevel || '').toLowerCase() || undefined,
        url: p.url?.report,
        source: p.source ? `GDACS / ${p.source}` : 'GDACS',
        extra: {
          country: countryPT((p.country || '').replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, '')),
          severity: p.severitydata?.severitytext,
          geometryUrl: URLS.gdacsGeometry(p.eventtype, p.eventid, p.episodeid),
          type: p.eventtype,
        },
      };
    });
}

export async function loadGdacs(days = 30, types = ['FL', 'DR', 'VO', 'WF']) {
  const to = isoDay(Date.now() + 86400e3);
  const from = isoDay(Date.now() - days * 86400e3);
  const results = await Promise.allSettled(
    types.map((t) => fetchJSON(URLS.gdacs(t, from, to), { source: 'GDACS', ttlMs: 30 * 60e3, timeoutMs: 40000 })),
  );
  const ok = results.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw results[0].reason;
  return ok.flatMap((r) => normalizeGDACS(r.value));
}
