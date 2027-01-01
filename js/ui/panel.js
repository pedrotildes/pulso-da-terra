import { CATS } from '../config.js';
import { glossaryHTML } from '../glossary.js';
import { compareEnergy, feltRadiiKm, fmtBig } from '../lib/impact.js';
import { timeAgo, fmtDateTime } from '../lib/time.js';
import { eaqiCategory } from '../lib/aqi.js';
import { dirName } from '../explain/index.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('pt-PT', { maximumFractionDigits: d }));
const ALERT_PT = { green: 'Verde', orange: 'Laranja', red: 'Vermelho' };

function hero(ev) {
  const s = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
  switch (ev.cat) {
    case 'sismo': return s(nf(ev.mag, 1), 'magnitude') + s(`${nf(ev.depth)} km`, 'profundidade') + s(timeAgo(ev.time), 'quando');
    case 'tempestade':
      if (ev.extra?.extratropical) {
        const past = ev.track.filter((p) => p.time <= Date.now()), seen = past.length ? past : ev.track;
        return s(nf(ev.mag * 1.852), 'km/h de vento máximo') + s(nf(Math.min(...seen.map((p) => p.p))), 'hPa no centro') + s(past.length ? timeAgo(past.at(-1).time) : 'prevista', past.length ? 'último registo' : 'ainda não se formou');
      }
      return (ev.mag != null ? s(`${nf(ev.mag * 1.852)}`, 'km/h de vento') : '') + s(timeAgo(ev.track?.at(-1)?.time ?? ev.time), 'último registo');
    case 'calor': return s(`${ev.extra?.mean > 0 ? '+' : ''}${nf(ev.extra?.mean, 1)} °C`, 'face ao normal') + (ev.extra?.wave ? s(`${ev.extra.run} dias`, 'seguidos') : '');
    case 'ar': { const c = eaqiCategory(ev.mag); return s(nf(ev.mag), 'índice EAQI') + s(`<span style="color:${c.color}">${c.label}</span>`, 'classe'); }
    case 'pressao': return s(`${nf(ev.mag)} hPa`, 'pressão no centro') + s(ev.extra?.kind === 'alta' ? 'Alta' : 'Baixa', 'tipo');
    case 'ondulacao': return s(`${nf(ev.mag, 1)} m`, 'altura') + s(`${nf(ev.extra?.period, 1)} s`, 'período') + s(dirName(ev.extra?.dir ?? 0), 'vem de');
    default: return (ev.alert ? s(ALERT_PT[ev.alert] ?? ev.alert, 'alerta') : '') + s(timeAgo(ev.time), 'início');
  }
}

function hoursText(h) {
  if (h < 1 / 60) return [nf(h * 3600), 'segundos'];
  if (h < 1) return [nf(h * 60), 'minutos'];
  if (h < 48) return [nf(h, 1), 'horas'];
  return [fmtBig(h / 24), 'dias'];
}

export function comparatorHTML(ev, ringsOn = true) {
  const M = ev.mag ?? 0;
  const c = compareEnergy(M);
  const r = feltRadiiKm(M, ev.depth);
  const [eh, eu] = hoursText(c.ptElectricHours);
  const refs = [['Japão (Tohoku), 2011', 9.1], ['Lisboa, 1755 (estimado)', 8.5], ['Açores (Terceira e São Jorge), 1980', 6.7]]
    .map(([n, m]) => {
      const k = c.vsM(m);
      return k < 1 ? `<li>O sismo de <b>${n}</b> (M${nf(m, 1)}) libertou cerca de <b>${fmtBig(1 / k)}×</b> mais energia.</li>`
        : `<li>Este libertou cerca de <b>${fmtBig(k)}×</b> mais energia do que o de <b>${n}</b> (M${nf(m, 1)}).</li>`;
    }).join('');
  const ring = (cls, color, label, km) => (km > 1 ? `<li><i style="border-color:${color}"></i>${label}: até ~${nf(Math.round(km / 5) * 5)} km</li>` : '');
  return `<section class="compare">
    <h3>⚖️ Comparador de impacto</h3>
    <div class="cmp-grid">
      <div><b>${fmtBig(c.tntTons)}</b>toneladas de TNT</div>
      <div><b>${fmtBig(c.hiroshimas)}</b>bombas de Hiroshima</div>
      <div><b>${eh} ${eu}</b>de toda a eletricidade gasta em Portugal</div>
      <div><b>${fmtBig(c.householdYears)}</b>anos de eletricidade de uma casa</div>
    </div>
    <p class="muted" style="margin:12px 0 0">1 sismo de magnitude ${nf(M, 1)} liberta tanta energia como <b>32</b> de magnitude ${nf(M - 1, 1)}:</p>
    <div class="dots">${'<i></i>'.repeat(32)}</div>
    <ul class="refq">${refs}</ul>
    <h3 style="margin-top:14px">📡 Até onde se sentiu (estimativa)</h3>
    <ul class="rings">
      ${ring('fraco', '#8be9fd', 'Sentido levemente', r.fraco)}
      ${ring('forte', '#ffb547', 'Sentido por todos', r.forte)}
      ${ring('danos', '#ff4d6d', 'Danos possíveis', r.danos)}
      <li><label><input type="checkbox" id="rings-toggle" ${ringsOn ? 'checked' : ''}> mostrar no mapa</label></li>
    </ul>
    <p class="muted">Estimativas simplificadas para dar uma ideia de escala: os efeitos reais dependem do solo, das construções e da profundidade.</p>
  </section>`;
}

export function renderEventPanel(ev, ex) {
  const c = CATS[ev.cat];
  const paras = ex.paragraphs.map((p) => `<p>${glossaryHTML(p)}</p>`).join('');
  const facts = ex.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const link = ev.url ? `<a href="${esc(ev.url)}" target="_blank" rel="noopener">Ver na fonte ↗</a>` : '';
  return `<div style="--c:${c.color}">
    <div class="p-kicker"><span class="big">${c.icon}</span>${c.nome}</div>
    <h2 class="p-title">${esc(ev.title)}</h2>
    <div class="p-meta"><span>${Number.isFinite(ev.time) ? fmtDateTime(ev.time) : ''}</span><span>${esc(ev.source)}</span>${link}<button type="button" class="linkish share" data-share>🔗 Copiar link</button></div>
    <div class="p-hero">${hero(ev)}</div>
    <section class="why"><h3>Porquê aqui?</h3><p class="headline">${esc(ex.headline)}</p>${paras}</section>
    ${ev.cat === 'sismo' ? comparatorHTML(ev) : ''}
    ${ev.cat === 'sismo' ? '<section class="section" id="hist-box"></section>' : ''}
    <section class="section"><h3>📋 Ficha</h3><dl class="facts">${facts}</dl></section>
    <section class="section" id="now-box"></section>
  </div>`;
}

export function nowHTML(now, title = '🌤️ Agora no local') {
  if (!now) return `<h3>${title}</h3><div class="loading-line"></div>`;
  const chips = [];
  const w = now.weather?.current;
  if (w) {
    chips.push(`🌡️ <b>${nf(w.temperature_2m, 1)} °C</b>`, `💧 humidade <b>${nf(w.relative_humidity_2m)}%</b>`,
      `💨 vento <b>${nf(w.wind_speed_10m)} km/h</b> de ${dirName(w.wind_direction_10m ?? 0)}`, `⏲️ <b>${nf(w.pressure_msl)} hPa</b>`);
    if (w.precipitation >= 0.1) chips.push(`🌧️ <b>${nf(w.precipitation, 1)} mm</b>`);
  }
  const m = now.marine?.current;
  if (m?.sea_surface_temperature != null) chips.push(`🌊 mar a <b>${nf(m.sea_surface_temperature, 1)} °C</b>`);
  if (m?.wave_height != null) chips.push(`〰️ ondas <b>${nf(m.wave_height, 1)} m</b>`);
  const a = now.air?.current;
  if (a?.european_aqi != null) { const c = eaqiCategory(a.european_aqi); chips.push(`🌫️ ar <b style="color:${c.color}">${c.label}</b> (${nf(a.european_aqi)})`); }
  if (!chips.length) return `<h3>${title}</h3><p class="muted">Sem dados disponíveis para este ponto.</p>`;
  return `<h3>${title}</h3><div class="chips">${chips.map((x) => `<span class="chip">${x}</span>`).join('')}</div>
    <p class="muted" style="margin-top:8px">Fonte: Open-Meteo (modelos meteorológicos, Copernicus CAMS).</p>`;
}

const LEVEL_BG = { yellow: '#facc15', orange: '#fb923c', red: '#ef4444' };

export function renderNearPanel({ place, quakes, warnings, warningsElsewhere = 0, inPT, others, radiusKm }) {
  const qList = quakes.slice(0, 6).map((q) => `<li><button type="button" class="linkish" data-ev="${esc(q.id)}">M${nf(q.mag, 1)} · ${esc(q.title)}</button> <span class="muted">${timeAgo(q.time)}</span></li>`).join('');
  const maxQ = quakes.reduce((m, q) => (q.mag > (m?.mag ?? -1) ? q : m), null);
  const wList = warnings.slice(0, 8).map((w) => `<li><span class="lvl" style="background:${LEVEL_BG[w.level] ?? '#94a3b8'}">${w.levelPT}</span> <b>${esc(w.type)}</b> — ${esc(w.name)} <span class="muted">até ${fmtDateTime(w.end)}</span></li>`).join('');
  const oList = others.slice(0, 6).map((e) => `<li><button type="button" class="linkish" data-ev="${esc(e.id)}">${CATS[e.cat].icon} ${esc(e.title)}</button></li>`).join('');
  return `<div style="--c:#4ade80">
    <div class="p-kicker"><span class="big">📍</span>Perto de mim</div>
    <h2 class="p-title">${esc(place)}</h2>
    <div class="p-hero">
      <div class="stat"><b>${quakes.length}</b><span>sismos ≤ ${radiusKm} km · 30 dias</span></div>
      <div class="stat"><b>${maxQ ? nf(maxQ.mag, 1) : '—'}</b><span>maior magnitude</span></div>
    </div>
    <section class="section" id="now-box">${nowHTML(null, '🌤️ Agora aqui')}</section>
    <section class="section"><h3>🫨 Sismos recentes por perto</h3>
      ${quakes.length ? `<ul class="refq">${qList}</ul>` : '<p class="muted">Nenhum sismo de magnitude ≥ 2,5 nos últimos 30 dias neste raio. A USGS só regista sismos a partir de M2,5 fora dos EUA; sismos mais pequenos podem ter sido sentidos.</p>'}
      <p>${glossaryHTML('Cada círculo é um [[epicentro]]. Clica num sismo para saber [[placa tectónica|que fronteira de placas]] o explica.')}</p>
    </section>
    ${inPT ? `<section class="section"><h3>⚠️ Avisos do IPMA</h3>${warnings.length ? `<ul class="refq">${wList}</ul>` : '<p class="muted">Sem avisos amarelos, laranja ou vermelhos em vigor para esta zona.</p>'}
      ${warningsElsewhere ? `<p class="muted">Há avisos em vigor noutras ${warningsElsewhere} zonas do país.</p>` : ''}
      <p class="muted">Fonte: IPMA — Instituto Português do Mar e da Atmosfera.</p></section>` : ''}
    ${others.length ? `<section class="section"><h3>🌍 Outros fenómenos num raio de 1500 km</h3><ul class="refq">${oList}</ul></section>` : ''}
  </div>`;
}

function activityWords(perYear) {
  if (perYear >= 5) return 'uma das zonas sismicamente mais ativas do planeta';
  if (perYear >= 1) return 'uma zona muito ativa';
  if (perYear >= 0.2) return 'uma zona de atividade moderada';
  return 'uma zona de baixa atividade: sismos fortes aqui são raros';
}

export function historyHTML(ev, s, radiusKm = 300) {
  const head = `<h3>📜 História sísmica (raio de ${radiusKm} km)</h3>`;
  if (s === undefined) return `${head}<div class="loading-line"></div>`;
  if (!s) return `${head}<p class="muted">O catálogo histórico da USGS não respondeu. Tenta de novo mais tarde.</p>`;
  const P = [];
  if (s.isRecord) P.push(`É o sismo <b>mais forte registado</b> nesta zona desde 1900.`);
  else if (s.biggestSince && ev.mag >= 5) P.push(`É o sismo mais forte nesta zona desde <b>${s.biggestSince}</b>.`);
  if (s.rank && s.rank > 1 && s.rank <= 6 && !s.isRecord) P.push(`Está entre os ${s.rank} maiores desde 1900 neste raio.`);
  if (s.perYear != null) {
    P.push(`Desde 1973, houve em média <b>${nf(s.perYear, s.perYear < 1 ? 2 : 1)} sismos de magnitude ≥ 5 por ano</b> aqui — ${activityWords(s.perYear)}.`);
  }
  const list = s.largest.map((q, i) => `<li><button type="button" class="linkish" data-hist="${i}"><b>${new Date(q.time).getUTCFullYear()}</b> · M${nf(q.mag, 1)} · ${esc(q.title)}</button></li>`).join('');
  return `${head}${P.map((p) => `<p>${p}</p>`).join('')}
    ${list ? `<p class="muted" style="margin:8px 0 2px">Os maiores desde 1900 (círculos violeta no mapa):</p><ul class="refq">${list}</ul>` : '<p class="muted">Não há sismos de magnitude ≥ 5,5 registados neste raio desde 1900.</p>'}
    <p class="muted">Fonte: catálogo da USGS. Os registos anteriores a 1960 são menos completos.</p>`;
}
