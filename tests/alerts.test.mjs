import test from 'node:test';
import assert from 'node:assert/strict';
import { alertOf, significant, headline, SeenAlerts } from '../js/lib/alerts.js';
import { bannerHTML, alertsHTML } from '../js/ui/alerts.js';

const NOW = Date.parse('2027-01-01T12:00:00Z'), H = 3600e3, D = 24 * H;
const sismo = (mag, hAgo, extra = {}) => ({ id: `us-${mag}-${hAgo}`, cat: 'sismo', title: 'Fiji (região)', lat: -18, lon: -178, mag, depth: 10, time: NOW - hAgo * H, ...extra });
const gd = (cat, alert, extra = {}) => ({ id: `gd-${cat}-1`, cat, title: cat, alert, lat: 0, lon: 0, time: NOW - 10 * D, end: NOW - D, extra: {}, ...extra });
const ciclone = (...pts) => ({ id: 'eo-1', cat: 'tempestade', title: 'Ciclone tropical Yani', lat: 0, lon: 0, mag: 130, time: NOW - 5 * D, track: pts.map(([h, value]) => ({ time: NOW - h * H, value, lat: h, lon: -h })) });

test('sismos: a partir de 6,0 (como a app os mostra), só nos últimos 7 dias e nunca no futuro', () => {
  assert.equal(alertOf(sismo(5.9, 1), NOW), null);
  assert.equal(alertOf(sismo(5.96, 1), NOW).value, 'M 6,0');
  assert.equal(alertOf(sismo(6, 1), NOW).level, 2);
  assert.equal(alertOf(sismo(7.1, 1), NOW).level, 3);
  assert.equal(alertOf(sismo(6.5, 8 * 24), NOW), null);
  assert.equal(alertOf(sismo(6.5, -1), NOW), null);
});

test('sismos mais fracos contam se a USGS previr danos, e voltam a avisar se o nível subir', () => {
  assert.equal(alertOf(sismo(5.4, 1, { alert: 'yellow' }), NOW), null);
  const laranja = alertOf(sismo(5.4, 1, { alert: 'orange' }), NOW), vermelho = alertOf(sismo(5.4, 1, { alert: 'red' }), NOW);
  assert.equal(laranja.level, 2);
  assert.equal(vermelho.level, 3);
  assert.notEqual(laranja.key, vermelho.key);
});

test('ciclones: conta a força atual, não o máximo que já tiveram', () => {
  assert.equal(alertOf(ciclone([60, 130], [6, 35]), NOW), null);
  const a = alertOf(ciclone([30, 50], [6, 70]), NOW);
  assert.deepEqual([a.level, a.value, a.lat, a.lon], [2, '130 km/h', 6, -6]);
  assert.equal(alertOf(ciclone([6, 100]), NOW).level, 3);
  assert.equal(alertOf(ciclone([72, 100]), NOW), null, 'sem dados recentes já não está ativo');
  assert.equal(alertOf(ciclone([30, 100], [6, 30]), NOW - 20 * H).level, 3, 'ao recuar no tempo conta a força desse momento');
});

test('GDACS: laranja e vermelho em cheias, incêndios e vulcões; secas só vermelho', () => {
  assert.equal(alertOf(gd('cheia', 'green'), NOW), null);
  assert.equal(alertOf(gd('cheia', 'orange'), NOW).level, 2);
  assert.equal(alertOf(gd('vulcao', 'red'), NOW).level, 3);
  assert.equal(alertOf(gd('seca', 'orange'), NOW), null);
  assert.equal(alertOf(gd('seca', 'red'), NOW).level, 3);
  assert.equal(alertOf(gd('incendio', 'red', { end: NOW - 9 * D }), NOW), null);
  assert.equal(alertOf({ id: 'ar-1', cat: 'ar', mag: 300, time: NOW }, NOW), null);
});

test('lista do mais recente para o mais antigo; o aviso mostra primeiro o mais grave', () => {
  const l = significant({ sismo: [sismo(7.2, 48), sismo(6.1, 2), sismo(4, 1)], cheia: [gd('cheia', 'orange')] }, NOW);
  assert.deepEqual(l.map((a) => a.ev.id), ['us-6.1-2', 'us-7.2-48', 'gd-cheia-1']);
  assert.equal(headline(l).ev.id, 'us-7.2-48');
  assert.equal(headline([]), null);
});

test('alertas vistos ficam guardados, e um registo estragado não parte a app', () => {
  let v = '{estragado';
  const novo = () => new SeenAlerts(() => v, (x) => { v = x; });
  const l = significant({ sismo: [sismo(6.1, 2), sismo(6.4, 3)] }, NOW);
  const s = novo();
  assert.equal(s.unseen(l).length, 2);
  s.mark([l[0]]);
  assert.deepEqual(novo().unseen(l).map((a) => a.key), ['us-6.4-3']);
  s.mark(Array.from({ length: 400 }, (_, i) => ({ key: `k${i}` })));
  assert.equal(JSON.parse(v).length, 300);
});

test('aviso e lista: escapam o texto das fontes, dizem o que é novo e que dados faltam', () => {
  const a = alertOf(sismo(6.3, 1, { title: '<img src=x>' }), NOW);
  assert.ok(!bannerHTML(a, 0, NOW).includes('<img'));
  assert.match(bannerHTML(a, 1, NOW), /e mais 1 fenómeno significativo</);
  assert.match(bannerHTML(a, 2, NOW), /e mais 2 fenómenos significativos</);
  const html = alertsHTML([a], new Set([a.key]), ['cheias'], NOW);
  assert.ok(!html.includes('<img') && html.includes('al-novo') && html.includes('Sem dados de momento: cheias'));
  assert.match(alertsHTML([], new Set(), [], NOW), /Nenhum fenómeno significativo/);
});
