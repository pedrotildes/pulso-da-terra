import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeUSGS } from '../js/data/usgs.js';
import { placePT } from '../js/lib/places.js';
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
  const semLocal = structuredClone(fx('usgs').features[0]);
  Object.assign(semLocal.properties, { place: null, title: 'M 3.4 -' });
  assert.equal(normalizeUSGS({ features: [semLocal] })[0].title, 'Local não indicado');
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
  assert.equal(placePT('off the coast of Oregon'), 'Ao largo da costa do Oregon');
});

test('regiões sísmicas da USGS: frase inteira em português, com os artigos certos', () => {
  const casos = {
    'southern East Pacific Rise': 'Sul da Dorsal do Pacífico Oriental',
    'southeast Indian Ridge': 'Dorsal Sudeste Indiana',
    'western Indian-Antarctic Ridge': 'Oeste da Dorsal Indiano-Antártica',
    'south of the Fiji Islands': 'A sul das Ilhas Fiji',
    'west of Macquarie Island': 'A oeste da Ilha Macquarie',
    'South Sandwich Islands region': 'Região das Ilhas Sandwich do Sul',
    'Izu Islands, Japan region': 'Região das Ilhas Izu, Japão',
    'Pagan region, Northern Mariana Islands': 'Região de Pagan, Ilhas Marianas do Norte',
    'off the west coast of northern Sumatra': 'Ao largo da costa oeste do norte de Samatra',
    'near the east coast of Honshu, Japan': 'Perto da costa leste de Honshu, Japão',
    'near the coast of northern Peru': 'Perto da costa do norte do Peru',
    'Fiji region': 'Região das Fiji',
    'Near Islands, Aleutian Islands': 'Ilhas Near, Ilhas Aleutas',
    'Greenland Sea': 'Mar da Gronelândia',
    'Sea of Okhotsk': 'Mar de Okhotsk',
    'central Italy': 'Centro de Itália',
    'Madeira Islands, Portugal region': 'Região da Madeira, Portugal',
    'Gulf of California': 'Golfo da Califórnia',
    'South Indian Ocean': 'Sul do Oceano Índico',
    'southeast central Pacific Ocean': 'Centro-sudeste do Oceano Pacífico',
    'New Ireland region, Papua New Guinea': 'Região da Nova Irlanda, Papua-Nova Guiné',
    'Turkmenistan-Iran border region': 'Fronteira entre o Turquemenistão e o Irão',
    'Mauritius - Reunion region': 'Região Maurícia–Reunião',
    'east of the North Island of New Zealand': 'A leste da Ilha do Norte da Nova Zelândia',
  };
  for (const [en, pt] of Object.entries(casos)) assert.equal(placePT(en), pt);
});

test('sismos com nome próprio e localidades', () => {
  const casos = {
    '2021 South Sandwich Islands Earthquake': 'Sismo das Ilhas Sandwich do Sul',
    'The 2014 South Napa, California Earthquake': 'Sismo de South Napa, Califórnia',
    '2024 North of Tarzan, Texas Earthquake': 'Sismo a norte de Tarzan, Texas',
    '2011 Great Tohoku Earthquake, Japan': 'Grande sismo de Tohoku, Japão',
    'Ridgecrest Earthquake Sequence': 'Sequência sísmica de Ridgecrest',
    'Elbistan earthquake, Kahramanmaras earthquake sequence': 'Sismo de Elbistan, sequência sísmica de Kahramanmaras',
    '15km WSW of Ferndale, CA': '15 km a OSO de Ferndale, Califórnia',
    '40 km S of Whites City, New Mexico': '40 km a S de Whites City, Novo México',
    '12 km E of Merizo Village, Guam': '12 km a E de Merizo, Guam',
    '3 km N of Mexico, Philippines': '3 km a N de Mexico, Filipinas',
    '20 km W of Pedro Bay, Alaska': '20 km a O de Pedro Bay, Alasca',
    'Near Armenia, Colombia': 'Perto de Armenia, Colômbia',
    '': '',
  };
  for (const [en, pt] of Object.entries(casos)) assert.equal(placePT(en), pt);
  assert.equal(placePT(null), '');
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
