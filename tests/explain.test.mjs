import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { explain, stormBasin, saffirSimpson, dominantPollutant, volcanoTypePT } from '../js/explain/index.js';
import { nearestBoundary, subductionFor, regionFor } from '../js/explain/tectonics.js';
import { GLOSSARY, termsIn, glossaryHTML, findTerm } from '../js/glossary.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const plates = load('plates');
const volcanoes = load('volcanoes');
const ctx = { plates, volcanoes };
const text = (r) => r.paragraphs.join(' ');
const quake = (lat, lon, depth, mag = 6) => ({ id: 'q', cat: 'sismo', title: 't', lat, lon, depth, mag, time: Date.UTC(2026, 11, 1), source: 'USGS' });

test('fronteira mais próxima do Japão é de subducção', () => {
  const nb = nearestBoundary(38.3, 142.4, plates);
  assert.ok(['SUB', 'OCB'].includes(nb.cls), nb.cls);
  assert.ok(nb.distKm < 300);
});

test('sismo no Japão explica a subducção e ativa as placas', () => {
  const r = explain(quake(38.3, 142.4, 30), ctx);
  assert.match(text(r), /subducção/);
  assert.match(text(r), /Japão/);
  assert.equal(r.showPlates, true);
});

test('sismo nos Açores fala da junção tripla', () => {
  const r = explain(quake(38.5, -28, 10, 4.5), ctx);
  assert.match(text(r), /junção tripla/);
});

test('sismo intraplaca (centro dos EUA) não finge estar numa fronteira', () => {
  const r = explain(quake(40, -100, 5, 4), ctx);
  assert.match(r.headline, /interior de uma placa/);
  assert.match(text(r), /interior de uma \[\[placa tectónica\]\]/);
});

test('sismo profundo explica a zona de Wadati-Benioff', () => {
  const r = explain(quake(-20, -178, 550, 6.5), ctx);
  assert.match(text(r), /Wadati-Benioff/);
});

test('réplicas contadas a partir da lista de sismos', () => {
  const main = quake(38.3, 142.4, 30, 7);
  const after = [1, 2, 3].map((i) => ({ ...quake(38.3 + i * 0.1, 142.4, 20, 4), id: `a${i}`, time: main.time + i * 3600e3 }));
  const r = explain(main, { ...ctx, quakes: [main, ...after] });
  assert.match(text(r), /3 sismos/);
});

test('vulcão do Etna: subducção/Mediterrâneo e tipo traduzido', () => {
  const r = explain({ id: 'v', cat: 'vulcao', title: 'Etna', lat: 37.748, lon: 14.999, time: Date.now(), source: 'EONET' }, ctx);
  assert.ok(r.facts.some(([k, v]) => k === 'Nome (GVP)' && /Etna/.test(v)));
  assert.match(text(r), /Mediterrâneo/);
});

test('vulcão do Havai é ponto quente', () => {
  const r = explain({ id: 'v', cat: 'vulcao', title: 'Kilauea', lat: 19.421, lon: -155.287, time: Date.now(), source: 'EONET' }, ctx);
  assert.match(text(r), /ponto quente/);
});

test('ciclone perto do equador e no hemisfério sul fala de Coriolis e do sentido certo', () => {
  const r = explain({ id: 's', cat: 'tempestade', title: 'Ciclone tropical X', lat: -12, lon: 60, mag: 100, time: Date.UTC(2026, 11, 10), source: 'EONET',
    track: [{ lat: -11, lon: 61, time: Date.UTC(2026, 11, 10) }, { lat: -12, lon: 60, time: Date.UTC(2026, 11, 10, 6) }] }, ctx);
  assert.match(text(r), /Coriolis/);
  assert.match(text(r), /no sentido dos ponteiros do relógio/);
  assert.match(text(r), /sudoeste/);
  assert.match(text(r), /época dos ciclones/);
});

test('bacias e escala Saffir-Simpson', () => {
  assert.equal(stormBasin(25, -70).forte, 'furacão');
  assert.equal(stormBasin(20, 130).forte, 'tufão');
  assert.equal(stormBasin(-15, 120).bacia, 'Índico Sul');
  assert.equal(saffirSimpson(100), 'tempestade tropical');
  assert.equal(saffirSimpson(260), 'categoria 5');
});

test('qualidade do ar: poluente dominante', () => {
  assert.equal(dominantPollutant({ pm2_5: 10, dust: 200 }), 'dust');
  assert.equal(dominantPollutant({ pm2_5: 60, no2: 40 }), 'pm2_5');
});

test('tipos de vulcão traduzidos', () => {
  assert.equal(volcanoTypePT('Stratovolcano').nome, 'estratovulcão');
  assert.equal(volcanoTypePT('Shield(s)').nome, 'vulcão-escudo');
});

test('todas as explicações geram texto e só usam termos que existem no glossário', () => {
  const now = Date.now();
  const evs = [
    quake(38.3, 142.4, 30), quake(-20, -178, 550), quake(40, -100, 5), quake(37, -9, 10),
    { id: 'v', cat: 'vulcao', title: 'x', lat: 63.9, lon: -22.3, time: now, source: 'x' },
    { id: 's', cat: 'tempestade', title: 'Storm', lat: 50, lon: -20, time: now, source: 'x' },
    { id: 'f', cat: 'incendio', title: 'x', lat: 10, lon: 20, time: now, source: 'x' },
    { id: 'c', cat: 'cheia', title: 'x', lat: 20, lon: 90, time: now, source: 'x' },
    { id: 'd', cat: 'seca', title: 'x', lat: 5, lon: -60, time: now - 1e10, end: now, source: 'x' },
    { id: 'h', cat: 'calor', title: 'x', lat: 40, lon: -8, mag: 7, time: now, source: 'x', extra: { wave: 'calor', run: 3, mean: 5, normals: Array(12).fill(10), days: [] } },
    { id: 'h2', cat: 'calor', title: 'x', lat: 60, lon: 90, mag: -8, time: now, source: 'x', extra: { wave: 'frio', run: 4, mean: -6, normals: Array(12).fill(-20), days: [] } },
    { id: 'a', cat: 'ar', title: 'x', lat: 28, lon: 77, mag: 85, time: now, source: 'x', extra: { pm2_5: 80 } },
    { id: 'w', cat: 'ondulacao', title: 'x', lat: 45, lon: -20, mag: 5, time: now, source: 'x', extra: { dir: 300, period: 14 } },
    { id: 'p1', cat: 'pressao', title: 'x', lat: 35, lon: -30, mag: 1032, time: now, source: 'x', extra: { kind: 'alta' } },
    { id: 'p2', cat: 'pressao', title: 'x', lat: -50, lon: 100, mag: 968, time: now, source: 'x', extra: { kind: 'baixa' } },
  ];
  for (const ev of evs) {
    const r = explain(ev, ctx);
    assert.ok(r.headline && r.paragraphs.length >= 2, ev.cat);
    for (const t of termsIn(text(r))) assert.ok(findTerm(t), `termo sem entrada no glossário: ${t} (${ev.cat})`);
  }
  for (const reg of [regionFor(38.5, -28), regionFor(36, 140)]) for (const t of termsIn(reg.text)) assert.ok(findTerm(t), t);
});

test('glossaryHTML escapa HTML e cria botões', () => {
  const html = glossaryHTML('<b>x</b> o [[epicentro]] e [[réplica|réplicas]] **forte**');
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(html.includes('data-term="epicentro"'));
  assert.ok(html.includes('>réplicas</button>'));
  assert.ok(html.includes('<strong>forte</strong>'));
  assert.ok(Object.keys(GLOSSARY).length >= 40);
});

test('pressão: anticiclone dos Açores e depressão no hemisfério sul com rotação certa', () => {
  const a = explain({ id: 'p', cat: 'pressao', title: 'A', lat: 35, lon: -30, mag: 1032, time: Date.now(), source: 'x', extra: { kind: 'alta' } }, ctx);
  assert.match(text(a), /Anticiclone dos Açores/);
  assert.match(text(a), /no sentido dos ponteiros do relógio \(hemisfério norte\)/);
  const b = explain({ id: 'p', cat: 'pressao', title: 'B', lat: -50, lon: 100, mag: 968, time: Date.now(), source: 'x', extra: { kind: 'baixa' } }, ctx);
  assert.match(b.headline, /Depressão/);
  assert.match(text(b), /no sentido dos ponteiros do relógio \(hemisfério sul\)/);
});

test('sismos fundos: apontam a placa que mergulha, e não a fronteira mais próxima à superfície', () => {
  const casos = [ // lugar, lat, lon, profundidade, placa que mergulha, placa de cima
    ['Argentina (30/12/2026)', -24.2, -66.9, 187, 'NZ', /SA|AP/], ['Bolívia 1994', -13.8, -67.6, 631, 'NZ', /SA|AP/], ['Pucallpa, Peru', -8.4, -74.5, 150, 'NZ', /SA|AP/],
    ['San Juan, Argentina', -31.5, -68.8, 110, 'NZ', /SA/], ['Mar de Okhotsk 2013', 54.9, 153.2, 598, 'PA', /OK/], ['Bonin 2015', 27.8, 140.5, 664, 'PA', /PS|MA/],
    ['Fiji 2018', -18.1, -178.2, 600, 'PA', /TO|KE/], ['México 2017', 18.55, -98.5, 70, 'CO', /NA/], ['Java', -6.5, 112, 600, 'AU', /SU/],
    ['Mar de Banda', -6.8, 129.9, 150, 'AU', /BS/], ['Birmânia', 23.5, 94.7, 98, 'IN', /BU/], ['Mar Tirreno', 39.5, 15, 300, 'AF', /EU/],
  ];
  for (const [nome, lat, lon, depth, sub, over] of casos) {
    const s = subductionFor(lat, lon, depth, plates);
    assert.equal(s?.sub, sub, nome);
    assert.match(s.over, over, nome);
  }
  const t = text(explain(quake(-24.2, -66.9, 187), ctx));
  assert.match(t, /placa de Nazca\*\*, que mergulha por baixo da/);
  assert.doesNotMatch(t, /rifte/);
});

test('sismos fundos sem subducção ativa falam de restos de placa, e os superficiais não mudam', () => {
  assert.match(text(explain(quake(36.5, 70.9, 200), ctx)), /Hindu Kush/);
  assert.match(text(explain(quake(45.7, 26.6, 130), ctx)), /Cárpatos/);
  const espanha = explain(quake(37, -3.5, 620), ctx);
  assert.match(text(espanha), /resto de uma placa antiga/);
  assert.match(explain(quake(38.3, 142.4, 30), ctx).headline, /^Sismo junto a uma /);
  assert.ok(!subductionFor(64.5, -17.5, 100, plates), 'a Islândia não tem subducção');
});

test('«um rifte», «uma dorsal», e os vulcões dos Andes falam da placa de Nazca', () => {
  for (const [lat, lon] of [[-1.5, 29.2], [-22, -65], [64, -18], [0, -25]]) assert.doesNotMatch(explain(quake(lat, lon, 10), ctx).headline + text(explain(quake(lat, lon, 10), ctx)), /uma rifte|um (dorsal|zona|falha)/);
  const lascar = text(explain({ id: 'v', cat: 'vulcao', title: 'Láscar', lat: -23.37, lon: -67.73, time: Date.now(), source: 'EONET' }, ctx));
  assert.match(lascar, /placa de Nazca\*\* que mergulha/);
  assert.doesNotMatch(lascar, /rifte continental/);
});
