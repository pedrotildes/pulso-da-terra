// «Hoje no planeta»: resumo das últimas 24 horas, em texto e em imagem para partilhar.
import { isExtratropical, withoutTropical } from '../data/etstorms.js';
import { CREDITS } from '../config.js';
import { glossaryHTML } from '../glossary.js';
import { eaqiCategory } from '../lib/aqi.js';
import { fmtDate, timeAgo } from '../lib/time.js';
import { wrap, roundRect } from './capture.js';

const H = 3600e3;
const nf = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('pt-PT', { maximumFractionDigits: d }));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const CURIOSIDADES = [
  'O Centro Nacional de Informação Sísmica dos EUA localiza cerca de 20 000 sismos por ano — uns 55 por dia.',
  'Cerca de 75% dos vulcões ativos do mundo ficam no [[anel de fogo]] do Pacífico.',
  'O Atlântico alarga cerca de 2 a 2,5 cm por ano — mais ou menos a velocidade a que crescem as unhas.',
  'O maior sismo alguma vez registado foi o de Valdivia, no Chile, em 1960: magnitude 9,5.',
  'Um furacão liberta, sob a forma de calor, cerca de 200 vezes a capacidade de produção de eletricidade de todo o mundo (NOAA).',
  'A maior onda alguma vez surfada mediu 26,2 metros, na Nazaré, em 2020.',
  'Todos os anos, cerca de 28 milhões de toneladas de [[poeiras do deserto|poeira do Sara]] chegam à bacia da Amazónia e fertilizam a floresta (NASA).',
  'A Islândia está a ser partida ao meio pela Dorsal Médio-Atlântica: as duas metades afastam-se cerca de 2 cm por ano.',
  'O sismo de Lisboa de 1755 foi sentido em grande parte da Europa e no Norte de África, e o [[tsunami]] chegou às Caraíbas.',
  'Os Himalaias continuam a crescer: a [[colisão continental]] entre a Índia e a Eurásia ainda não parou.',
  'A [[pressão atmosférica]] mais baixa medida ao nível do mar foi de 870 hPa, no tufão Tip, em 1979.',
  'A Antártida guarda cerca de 70% da água doce do planeta, sob a forma de gelo.',
  'Há cerca de 1350 vulcões potencialmente ativos em terra no mundo, sem contar com os das dorsais submarinas (USGS).',
  'Um relâmpago aquece o ar à sua volta até cerca de 30 000 °C — uns cinco vezes mais do que a superfície do Sol.',
  'Os sismos mais profundos acontecem a cerca de 700 km de profundidade, sempre em [[zona de subducção|zonas de subducção]].',
];

export function curiosityOf(date = new Date()) {
  const doy = Math.floor((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400e3);
  return CURIOSIDADES[doy % CURIOSIDADES.length];
}

/** Resume os eventos carregados (state.events) para as últimas 24 horas. */
export function buildToday(events, now = Date.now()) {
  const q24 = events.sismo.filter((q) => q.time >= now - 24 * H && q.time <= now);
  const strongest = q24.reduce((m, q) => (q.mag > (m?.mag ?? -1) ? q : m), null);
  const storms = withoutTropical(events.tempestade)
    .filter((e) => !isExtratropical(e) || (e.time <= now && e.end >= now))
    .map((e) => ({ e, last: e.track?.at(-1) }))
    .filter(({ last }) => last && last.time >= now - 48 * H)
    .map(({ e }) => e);
  const recent = (list, days) => list.filter((e) => (e.end ?? e.time) >= now - days * 24 * H && e.time <= now);
  const volcanoes = recent(events.vulcao, 7);
  const heatWaves = events.calor.filter((e) => e.extra?.wave);
  const topHeat = heatWaves.reduce((m, e) => (Math.abs(e.mag) > Math.abs(m?.mag ?? 0) ? e : m), null);
  const worstAir = events.ar.reduce((m, e) => (e.mag > (m?.mag ?? -1) ? e : m), null);
  return {
    now,
    quakes: q24.length,
    quakes5: q24.filter((q) => q.mag >= 5).length,
    strongest,
    storms,
    volcanoes,
    fires: recent(events.incendio, 1).length,
    floods: recent(events.cheia, 3).length,
    droughts: recent(events.seca, 30).length, // o GDACS atualiza as secas de poucos em poucos dias
    heat: events.calor.length ? { hot: heatWaves.filter((e) => e.extra.wave === 'calor').length, cold: heatWaves.filter((e) => e.extra.wave === 'frio').length, top: topHeat } : null,
    air: worstAir,
    curiosity: curiosityOf(new Date(now)),
  };
}

const kmh = (e) => (e.mag != null ? `${nf(e.mag * 1.852)} km/h` : '');
const plain = (t) => String(t).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b ?? a).replace(/\*\*/g, '');

/** Linhas do resumo: [ícone, número, rótulo, detalhe, id do evento a abrir] */
export function todayRows(s) {
  const rows = [
    ['🫨', nf(s.quakes), 'sismos de magnitude ≥ 2,5', s.strongest ? `O mais forte: M${nf(s.strongest.mag, 1)} — ${s.strongest.title} (${timeAgo(s.strongest.time, s.now)})` : '', s.strongest?.id],
    ['🌀', nf(s.storms.length), s.storms.length === 1 ? 'ciclone ou grande tempestade' : 'ciclones e grandes tempestades', s.storms.map((e) => `${e.title.replace(/^Ciclone tropical /, '')}${kmh(e) ? ` (${kmh(e)})` : ''}`).join(' · '), s.storms[0]?.id],
    ['🌋', nf(s.volcanoes.length), 'vulcões com atividade esta semana', s.volcanoes.slice(0, 3).map((e) => e.title.replace(/ \(vulcão\)/, '')).join(' · '), s.volcanoes[0]?.id],
    ['🔥', nf(s.fires), 'incêndios ativos reportados', 'E milhares de focos de calor vistos por satélite', null],
    ['🌊', nf(s.floods), s.floods === 1 ? 'cheia em curso' : 'cheias em curso', `${nf(s.droughts)} secas prolongadas acompanhadas`, null],
  ];
  if (s.heat) {
    rows.push(['🌡️', nf(s.heat.hot + s.heat.cold), 'zonas em vaga de calor ou de frio',
      s.heat.top ? `Maior anomalia: ${s.heat.top.mag > 0 ? '+' : '−'}${nf(Math.abs(s.heat.top.mag), 1)} °C — ${s.heat.top.title.replace(/^Vaga de (calor|frio) — /, '')}` : '', s.heat.top?.id]);
  }
  if (s.air) rows.push(['🌫️', nf(s.air.mag), 'pior índice de qualidade do ar', `${s.air.title} — ${eaqiCategory(s.air.mag).label.toLowerCase()}`, s.air.id]);
  return rows;
}

export function todayHTML(s) {
  const rows = todayRows(s).map(([ico, n, label, detail, id]) => `<div class="td-row">
      <span class="td-ico">${ico}</span><span class="td-n">${n}</span>
      <span class="td-txt"><b>${esc(label)}</b>${detail ? `<span>${id ? `<button type="button" class="linkish" data-ev="${esc(id)}">${esc(detail)}</button>` : esc(detail)}</span>` : ''}</span>
    </div>`).join('');
  return `<h2>📰 Hoje no planeta</h2>
    <p class="muted">Últimas 24 horas · ${fmtDate(s.now)} · ${new Date(s.now).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</p>
    <div class="td-list">${rows}</div>
    <div class="td-curio"><b>💡 Sabias que…</b><p>${glossaryHTML(s.curiosity)}</p></div>
    <div class="td-actions">
      <button type="button" class="primary" data-today="png">📷 Descarregar imagem (1080×1350)</button>
      <button type="button" data-today="text">📋 Copiar texto</button>
    </div>
    ${s.heat ? '' : '<p class="muted">Liga as camadas «Calor e frio» e «Qualidade do ar» para as incluir no resumo.</p>'}`;
}

export function todayText(s) {
  const lines = [`🌍 Hoje no planeta — ${fmtDate(s.now)}`, ''];
  for (const [ico, n, label, detail] of todayRows(s)) lines.push(`${ico} ${n} ${label}${detail ? ` — ${detail}` : ''}`);
  lines.push('', `💡 ${plain(s.curiosity)}`, '', CREDITS);
  return lines.join('\n');
}

export async function todayPNG(s, sign = '') {
  await document.fonts?.ready;
  const W = 1080, Hh = 1350, pad = 70;
  const c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(W * 0.7, Hh * 0.15, 0, W * 0.5, Hh * 0.5, Hh * 0.9);
  g.addColorStop(0, '#163a6b'); g.addColorStop(0.5, '#071528'); g.addColorStop(1, '#02060d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
  // estrelas
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let k = 0; k < 140; k++) { ctx.beginPath(); ctx.arc(rnd() * W, rnd() * Hh, rnd() * 1.4, 0, 7); ctx.fill(); }

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd59a'; ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.fillText('🌍 Pulso da Terra', pad, pad + 10);
  if (sign.trim()) { ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = '600 28px "Space Grotesk", sans-serif'; ctx.fillText(sign.trim(), W - pad, pad + 10); ctx.textAlign = 'left'; }
  ctx.fillStyle = '#ffffff'; ctx.font = '700 84px "Space Grotesk", sans-serif';
  ctx.fillText('Hoje no planeta', pad, pad + 120);
  ctx.fillStyle = '#93a4bd'; ctx.font = '500 30px Inter, sans-serif';
  ctx.fillText(`Últimas 24 horas · ${fmtDate(s.now)}`, pad, pad + 168);

  let y = pad + 230;
  const rows = todayRows(s);
  const rowH = Math.min(128, (Hh - y - 330) / rows.length);
  for (const [ico, n, label, detail] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, pad, y, W - 2 * pad, rowH - 14, 22); ctx.fill();
    ctx.fillStyle = '#ffffff'; // o alfa do preenchimento também se aplica aos emojis
    ctx.font = '52px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.fillText(ico, pad + 24, y + rowH / 2 + 10);
    ctx.fillStyle = '#ffb547'; ctx.font = '700 54px "Space Grotesk", sans-serif';
    ctx.fillText(n, pad + 110, y + rowH / 2 + 4);
    const nx = pad + 130 + ctx.measureText(n).width;
    ctx.fillStyle = '#ffffff'; ctx.font = '600 30px Inter, sans-serif';
    ctx.fillText(wrap(ctx, label, W - nx - pad - 20)[0], nx, y + rowH / 2 - 6);
    if (detail) {
      ctx.fillStyle = '#b8c6da'; ctx.font = '400 22px Inter, sans-serif';
      ctx.fillText(wrap(ctx, detail, W - nx - pad - 20)[0], nx, y + rowH / 2 + 28);
    }
    y += rowH;
  }
  // curiosidade
  const cy = Hh - 300;
  ctx.fillStyle = 'rgba(255,181,71,0.12)'; ctx.strokeStyle = 'rgba(255,181,71,0.45)'; ctx.lineWidth = 2;
  roundRect(ctx, pad, cy, W - 2 * pad, 190, 24); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd59a'; ctx.font = '700 28px "Space Grotesk", sans-serif';
  ctx.fillText('💡 Sabias que…', pad + 28, cy + 50);
  ctx.fillStyle = '#e8f0fb'; ctx.font = '400 26px Inter, sans-serif';
  wrap(ctx, plain(s.curiosity), W - 2 * pad - 56).slice(0, 4).forEach((line, k) => ctx.fillText(line, pad + 28, cy + 92 + k * 34));
  ctx.fillStyle = '#7d8ea8'; ctx.font = '400 17px Inter, sans-serif';
  wrap(ctx, CREDITS, W - 2 * pad).forEach((line, k) => ctx.fillText(line, pad, Hh - 66 + k * 22));
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
