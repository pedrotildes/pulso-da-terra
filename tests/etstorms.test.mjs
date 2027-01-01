import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeStorms, stormRegion, withoutTropical, loadExtratropical } from '../js/data/etstorms.js';
import { alertOf, significant } from '../js/lib/alerts.js';
import { alertsHTML, bannerHTML } from '../js/ui/alerts.js';
import { explain, deepening, beaufort } from '../js/explain/index.js';
import { buildToday } from '../js/ui/today.js';
import { termsIn, findTerm } from '../js/glossary.js';
import { fontesFor } from '../js/lib/isoline.js';

const NOW = Date.parse('2027-01-01T12:00:00Z'), H = 3600e3;
const D = JSON.parse(readFileSync(new URL('../data/cities.json', import.meta.url)));
const cities = D.rows;
// pontos: [horas a partir de agora, lat, lon, hPa, nós, rajada em terra, rajada em Portugal, nível]
const storm = (id, ...pts) => ({ id, pts: pts.map(([h, lat, lon, p, kt, land = 0, home = 0, lv = 0]) => ({ t: (NOW + h * H) / 1000, lat, lon, p, kt, land, lla: 52, llo: 157, home, lv })) });
const load = (...s) => normalizeStorms({ run: '2027-01-01T06:00Z', storms: s }, NOW);
const KAMCHATKA = storm('a', [-36, 40, 145, 990, 40], [-12, 49, 155, 954, 59, 124, 0, 2], [0, 52, 160, 950, 50], [12, 55, 165, 960, 40]);
const PORTUGAL = storm('b', [-6, 42, -40, 1000, 30], [0, 42, -35, 990, 40], [24, 43, -18, 968, 56, 60, 88], [30, 44, -12, 960, 62, 95, 112, 3], [36, 46, -8, 965, 55, 80, 92, 2]);

test('tempestade ativa: conta o ponto mais grave, mas fica assinalada onde está agora', () => {
  const [e] = load(KAMCHATKA), a = alertOf(e, NOW);
  assert.equal(e.title, 'Tempestade junto à península de Kamchatka');
  assert.deepEqual([e.lat, e.lon], [52, 160]);
  assert.deepEqual([a.level, a.value, a.detail, a.lat, a.lon], [2, '125 km/h', 'Rajadas de cerca de 125 km/h em terra', 52, 160]);
});

test('tempestade que já passou: fica onde foi mais forte, e sai da lista ao fim de 7 dias', () => {
  const [e] = load(KAMCHATKA);
  const a = alertOf(e, NOW + 48 * H);
  assert.deepEqual([a.lat, a.lon], [49, 155]);
  assert.equal(alertOf(e, NOW + 7 * 24 * H), null);
  assert.equal(alertOf(e, NOW - 24 * H), null, 'ao recuar no tempo ainda não era forte');
});

test('no mar fala do vento; se ficar muito grave volta a avisar', () => {
  const [e] = load(storm('m', [-12, 45, 161, 960, 66, 0, 0, 2], [-6, 46, 163, 950, 82, 0, 0, 3]));
  assert.match(alertOf(e, NOW).detail, /^Ventos de cerca de 150 km\/h no mar$/);
  assert.equal(alertOf(e, NOW).level, 3);
  assert.notEqual(alertOf(e, NOW).key, alertOf(e, NOW - 8 * H).key);
});

test('prevista para Portugal: avisa antes de chegar, uma só vez, e só na lista de alertas', () => {
  const evs = { tempestade: load(PORTUGAL) };
  assert.equal(evs.tempestade[0].title, 'Tempestade no Atlântico Norte', 'o título diz onde está agora');
  assert.deepEqual(significant(evs, NOW), [], 'no mapa não aparece antes de acontecer');
  const [a, ...rest] = significant(evs, NOW, { ahead: true });
  assert.equal(rest.length, 0);
  assert.deepEqual([a.title, a.level, a.value], ['Tempestade prevista para Portugal', 3, '110 km/h']);
  assert.match(a.when, /^a partir das \d+h de sábado, 2/);
  assert.match(a.note, /IPMA/);
  for (const html of [bannerHTML(a, 0, NOW), alertsHTML([a], new Set([a.key]), [], NOW)]) assert.match(html, /a partir das \d+h de sábado/);
  const chegou = significant({ tempestade: load(PORTUGAL) }, NOW + 31 * H, { ahead: true });
  assert.deepEqual(chegou.map((x) => x.detail), ['Rajadas de cerca de 110 km/h em Portugal']);
  assert.equal(significant({ tempestade: load(storm('c', [0, 42, -35, 990, 40], [90, 44, -12, 960, 62, 95, 112, 3])) }, NOW, { ahead: true }).length, 0, 'a mais de 3 dias');
});

test('um ciclone tropical seguido pela NASA não conta duas vezes', () => {
  const tc = { id: 'eo-1', cat: 'tempestade', title: 'Ciclone tropical Xis', lat: 42, lon: -60, mag: 90, time: NOW - 24 * H, track: [{ time: NOW - 12 * H, lat: 42, lon: -61, value: 90 }, { time: NOW - 6 * H, lat: 44, lon: -58, value: 85 }] };
  const [dup] = load(storm('d', [-12, 42.5, -60, 950, 70, 0, 0, 2], [-6, 44, -57, 950, 70, 0, 0, 2]));
  const [depois] = load(storm('e', [-6, 44, -57, 950, 70, 0, 0, 2], [6, 47, -45, 945, 72, 0, 0, 2]));
  assert.deepEqual(withoutTropical([tc, dup]).map((e) => e.id), ['eo-1']);
  const l = withoutTropical([tc, depois]);
  assert.equal(l.length, 2, 'depois de virar extratropical, continua a ser seguida');
  assert.equal(l[1].track.length, 1);
  assert.equal(withoutTropical([dup]).length, 1);
});

test('explicação: pressão, ciclogénese explosiva, lugar da rajada e previsão para Portugal', () => {
  const ctx = { cities, time: NOW };
  const txt = (e) => { const r = explain(e, ctx); for (const t of termsIn(r.paragraphs.join(' '))) assert.ok(findTerm(t), t); return `${r.headline} ${r.paragraphs.join(' ')}`; };
  const k = txt(load(KAMCHATKA)[0]);
  assert.match(k, /explosiva/);
  assert.match(k, /36 hPa em 24 horas/);
  assert.match(k, /124 km\/h\*\*, junto à península de Kamchatka/);
  assert.doesNotMatch(k, /Saffir|tropical mais|undefined|NaN/);
  const perto = storm('p', [-12, 54, -8, 960, 60, 120, 0, 2], [0, 55, -5, 965, 50]);
  perto.pts.forEach((q) => { q.lla = 53; q.llo = -8; });
  assert.match(txt(load(perto)[0]), /120 km\/h\*\*, a cerca de \d+ km de Dublin \(Irlanda\)/);
  const p = txt(load(PORTUGAL)[0]);
  assert.match(p, /Em Portugal\*\*, o modelo prevê rajadas até \*\*112 km\/h/);
  assert.match(p, /prevê que fique mais forte/);
  assert.match(explain(load(KAMCHATKA)[0], { ...ctx, time: NOW + 48 * H }).paragraphs.join(' '), /já se dissipou/);
  assert.match(explain({ id: 'eo-2', cat: 'tempestade', title: 'Ciclone tropical Zê', lat: -15, lon: -148, mag: 70, time: NOW, track: [] }, ctx).headline, /^Ciclone tropical/);
});

test('ciclogénese explosiva depende da latitude; escala de Beaufort', () => {
  const t = (lat, a, b) => deepening([{ time: 0, lat, p: a }, { time: 24 * H, lat, p: b }]);
  assert.deepEqual([t(60, 1000, 977).bomb, t(60, 1000, 976).bomb, t(40, 1000, 982).bomb, t(40, 990, 1000).bomb], [false, true, true, false]);
  assert.deepEqual([0, 61, 62, 89, 117, 118, 200].map(beaufort), [0, 7, 8, 10, 11, 12, 12]);
});

test('regiões, resumo do dia e fontes', () => {
  assert.deepEqual([[38, -28], [41, -15], [53, -15], [57, -145], [45, 161], [-43, -26], [-62, 90], [57, 178], [42, -8]].map(([a, b]) => stormRegion(a, b)),
    ['nos Açores', 'ao largo de Portugal', 'a oeste da Irlanda', 'no Golfo do Alasca', 'no Pacífico Norte', 'no Atlântico Sul', 'no Oceano Austral', 'no Mar de Bering', 'na Península Ibérica']);
  const vazio = { sismo: [], vulcao: [], incendio: [], cheia: [], seca: [], calor: [], ar: [] };
  assert.equal(buildToday({ ...vazio, tempestade: load(KAMCHATKA) }, NOW).storms.length, 1);
  assert.equal(buildToday({ ...vazio, tempestade: load(KAMCHATKA) }, NOW + 20 * H).storms.length, 0);
  assert.deepEqual(fontesFor({ on: new Set(['tempestade']) }), ['NASA EONET', 'NASA Blue Marble', '© OpenStreetMap']);
  assert.ok(fontesFor({ on: new Set(['tempestade']), extratropical: true }).includes('NOAA GFS'));
});

test('sem ficheiro ou com dados velhos a falha é visível', async () => {
  const old = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ run: '2026-12-29T06:00Z', storms: [] }));
    await assert.rejects(loadExtratropical(NOW), /desatualizados/);
    globalThis.fetch = async () => new Response('', { status: 404 });
    await assert.rejects(loadExtratropical(NOW + 11 * 60e3));
  } finally { globalThis.fetch = old; }
});
