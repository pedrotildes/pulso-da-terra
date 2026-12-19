import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeUSGS, placePT } from '../js/data/usgs.js';
import { countryPT } from '../js/lib/countries.js';
import { normalizeEONET, OPEN_END } from '../js/data/eonet.js';
import { normalizeGDACS } from '../js/data/gdacs.js';
import { normalizeIpma } from '../js/data/ipma.js';
import { normalizeWaves, normalizeAir, normalizeHeat, oceanName } from '../js/data/openmeteo.js';
import { fetchJSON, SourceError } from '../js/data/fetch.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const CATS = new Set(['sismo', 'vulcao', 'tempestade', 'incendio', 'cheia', 'seca', 'calor', 'ar', 'ondulacao']);

function assertValid(evs) {
  assert.ok(evs.length > 0);
  for (const e of evs) {
    assert.ok(CATS.has(e.cat), e.cat);
    assert.ok(e.id && e.title && e.source);
    assert.ok(Math.abs(e.lat) <= 90 && Math.abs(e.lon) <= 180, `${e.lat},${e.lon}`);
    assert.ok(Number.isFinite(e.time), `time ${e.id}`);
  }
}

test('USGS → sismos com magnitude e profundidade', () => {
  const evs = normalizeUSGS(fx('usgs'));
  assert.equal(evs.length, 25);
  assertValid(evs);
  assert.ok(evs.every((e) => e.cat === 'sismo' && typeof e.mag === 'number' && typeof e.depth === 'number'));
});

test('EONET → tempestades com trajetória ordenada; eventos abertos não terminam', () => {
  const evs = normalizeEONET(fx('eonet'));
  assertValid(evs);
  const storm = evs.find((e) => e.cat === 'tempestade');
  assert.ok(storm.track.length > 1);
  assert.ok(storm.track.every((p, i, a) => i === 0 || p.time >= a[i - 1].time));
  assert.ok(storm.title.startsWith('Ciclone tropical'));
  const open = evs.find((e) => e.extra.open && e.cat !== 'tempestade');
  assert.equal(open.end, OPEN_END);
  assert.ok(evs.some((e) => e.cat === 'cheia' && e.extra.polygon));
});

test('GDACS → cheias, incêndios e secas; secas mantêm o fim', () => {
  const evs = normalizeGDACS(fx('gdacs'));
  assertValid(evs);
  const dr = evs.filter((e) => e.cat === 'seca');
  assert.equal(dr.length, 3);
  assert.ok(dr.every((e) => e.end > e.time && e.extra.geometryUrl.includes('eventtype=DR')));
  assert.ok(evs.some((e) => e.cat === 'cheia' && e.title.startsWith('Cheia')));
});

test('IPMA → só avisos amarelo/laranja/vermelho ainda em vigor, mais graves primeiro', () => {
  const now = Date.parse('2026-12-18T20:00:00');
  const ws = normalizeIpma(fx('ipma'), now);
  assert.ok(ws.every((w) => w.level !== 'green' && w.end >= now && w.name));
  for (let i = 1; i < ws.length; i++) assert.ok(ws[i - 1].rank >= ws[i].rank);
});

test('Open-Meteo: ondulação ignora pontos sem dados; ar e calor normalizam', () => {
  const waves = normalizeWaves([[40, -20], [10, 10]], [
    { current: { time: '2026-12-18T22:00', wave_height: 3.2, wave_direction: 300, wave_period: 11 } },
    { current: { time: '2026-12-18T22:00', wave_height: null } },
  ]);
  assert.equal(waves.length, 1);
  assert.ok(waves[0].title.includes('Atlântico Norte'));
  const air = normalizeAir([['Lisboa', 38.7, -9.1, 'Portugal']], { current: { time: '2026-12-18T22:00', european_aqi: 33 } });
  assert.equal(air[0].mag, 33);
  const land = [[40, -8, 300, Array(12).fill(10)]];
  const daily = { time: ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'], temperature_2m_mean: [16, 17, 18, 11] };
  const heat = normalizeHeat(land, [{ daily }], [['Coimbra', 40.21, -8.43, 'Portugal']]);
  assert.equal(heat[0].extra.wave, 'calor');
  assert.ok(heat[0].title.includes('Coimbra'));
});

test('oceanName distingue os grandes oceanos', () => {
  assert.equal(oceanName(40, -30), 'Atlântico Norte');
  assert.equal(oceanName(-20, 80), 'Oceano Índico');
  assert.equal(oceanName(20, -150), 'Pacífico Norte');
  assert.equal(oceanName(-30, -100), 'Pacífico Sul');
  assert.equal(oceanName(38, 15), 'Mar Mediterrâneo');
});

test('fetchJSON lança SourceError quando a fonte falha', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  try {
    await assert.rejects(fetchJSON('https://x.test/a', { source: 'Teste' }), (e) => e instanceof SourceError && /503/.test(e.message));
    globalThis.fetch = async () => { throw new TypeError('network'); };
    await assert.rejects(fetchJSON('https://x.test/b', { source: 'Teste' }), SourceError);
  } finally {
    globalThis.fetch = orig;
  }
});

test('locais da USGS traduzidos para português', () => {
  assert.equal(placePT('35 km WSW of Ponta Delgada, Portugal'), '35 km a OSO de Ponta Delgada, Portugal');
  assert.equal(placePT('East of Hokkaido, Japan'), 'A leste de Hokkaido, Japão');
  assert.equal(placePT('1994 Hokkaido Toho-oki Earthquake (1994 East off Hokkaido Earthquake)'), 'Sismo de Hokkaido Toho-oki');
  assert.equal(placePT('Mid-Atlantic Ridge'), 'Dorsal Médio-Atlântica');
  assert.equal(placePT('off the coast of Oregon'), 'Ao largo da costa de Oregon');
});

test('nomes de países em português, sem traduzir dentro de outras palavras', () => {
  assert.equal(countryPT('Drought in Niger, Nigeria, Papua New Guinea'), 'Drought in Níger, Nigéria, Papua-Nova Guiné');
  assert.equal(countryPT('Karangtang (vulcão), Indonesia'), 'Karangtang (vulcão), Indonésia');
  assert.equal(countryPT('Fox Islands, Aleutian Islands, Alaska'), 'Fox Islands, Ilhas Aleutas, Alasca');
  assert.equal(countryPT(''), '');
});

test('histórico sísmico: o maior desde quando, recorde e média anual', async () => {
  const { summarizeHistory } = await import('../js/data/usgs.js');
  const Y = (y) => Date.UTC(y, 5, 1);
  const q = (id, mag, y) => ({ id, mag, time: Y(y), title: id, lat: 0, lon: 0 });
  const ev = q('now', 6.5, 2026);
  const hist = { top: [q('a', 7.2, 1931), q('b', 6.8, 1998), q('c', 6.1, 2010), q('now', 6.5, 2026)], count5: 106 };
  const s = summarizeHistory(ev, hist, Y(2026));
  assert.equal(s.biggestSince, 1998);
  assert.equal(s.isRecord, false);
  assert.equal(s.rank, 3);
  assert.equal(s.largest.length, 3);
  assert.ok(Math.abs(s.perYear - 2) < 0.1);
  const rec = summarizeHistory(q('x', 7.5, 2026), hist, Y(2026));
  assert.equal(rec.isRecord, true);
  assert.equal(rec.biggestSince, null);
});
