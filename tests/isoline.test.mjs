import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  plain, slug, regionPT, localFor, fontesFor, fontesLinha, categoriaFor, validadeHoras,
  pngWithText, pngText, buildFicha, semInstrucoes, areaLabel, descreverDados, plain as plainText,
} from '../js/lib/isoline.js';
import { STORIES } from '../js/stories.js';
import { legendBlocks, figureBlocks, blockHTML } from '../js/ui/legend.js';

// PNG de 1×1 píxel (válida)
const PNG_1x1 = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

test('texto simples e identificadores ASCII', () => {
  assert.equal(plain('A [[dorsal oceânica|Dorsal Médio-Atlântica]] e o **[[magma]]**<br>'), 'A Dorsal Médio-Atlântica e o magma');
  assert.equal(slug('Porque tremem os Açores?'), 'porque-tremem-os-acores');
  assert.equal(semInstrucoes('O mar está quente. Clica no 🌀 para ver mais. Repara nas cores.'), 'O mar está quente. Repara nas cores.');
});

test('regiões de Portugal e o campo local (só lugares da lista do publicador)', () => {
  assert.equal(regionPT(38.7, -27.2), 'Açores');
  assert.equal(regionPT(32.65, -16.9), 'Madeira');
  assert.equal(regionPT(38.7, -9.1), 'Continente');
  assert.equal(regionPT(35.7, 139.7), null);
  assert.equal(localFor(37.75, -25.6), 'São Miguel');
  assert.equal(localFor(38.7, -27.2), 'Açores');
  assert.equal(localFor(32.65, -16.9), 'Madeira');
  assert.equal(localFor(41.15, -8.61), 'Porto');
  assert.equal(localFor(38.72, -9.14), null); // Lisboa não está na lista
  assert.equal(localFor(38.52, -8.89), null); // Setúbal nunca
});

test('fontes: só as dos dados visíveis, agrupadas, e nunca o nome da app', () => {
  const f = fontesLinha(fontesFor({ on: new Set(['sismo']), plates: true }));
  assert.equal(f, 'USGS; Bird (2003); NASA Blue Marble; © OpenStreetMap');
  const g = fontesLinha(fontesFor({ on: new Set(['ondulacao']), ctx: { vento: true }, waveGrid: true }));
  assert.equal(g, 'NOAA GFS e GFS-Wave; NASA Blue Marble; © OpenStreetMap');
  const h = fontesLinha(fontesFor({ on: new Set(['incendio', 'vulcao']), ctx: { chuva: true }, mode: { chuva: 'sat' } }), ' · ');
  assert.match(h, /^NASA \(EONET, FIRMS, GPM IMERG, Blue Marble\) · GDACS · Smithsonian Global Volcanism Program · © OpenStreetMap$/);
  assert.ok(!/pulso/i.test(f + g + h));
  assert.equal(fontesLinha(fontesFor({ ctx: { fundo: true } })), 'EMODnet Bathymetry; NASA Blue Marble; © OpenStreetMap');
  assert.equal(fontesLinha(fontesFor({ ctx: { nuvens: true } })), 'EUMETSAT; NASA Blue Marble; © OpenStreetMap');
  assert.equal(fontesLinha(fontesFor({ ctx: { nuvens: true }, forecast: true })), 'NOAA GFS; NASA Blue Marble; © OpenStreetMap');
});

test('categorias: previsão (só modelo), tempo (agora em Portugal), análise (o resto)', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  assert.equal(categoriaFor({ kind: 'historia' }), 'analise');
  assert.equal(categoriaFor({ kind: 'evento', ev: { id: 'wg-41_-15', lat: 41, lon: -15, time: now } }), 'previsao');
  assert.equal(categoriaFor({ kind: 'evento', ev: { id: 'us-1', lat: 38.6, lon: -28, time: now - 3600e3 }, now }), 'tempo');
  assert.equal(categoriaFor({ kind: 'evento', ev: { id: 'us-1', lat: 38.6, lon: -28, time: now - 10 * 86400e3 }, now }), 'analise');
  assert.equal(categoriaFor({ kind: 'evento', ev: { id: 'us-2', lat: 36, lon: 140, time: now }, now }), 'analise');
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { vento: true, pressao: true } }), 'previsao');
  assert.equal(categoriaFor({ kind: 'mapa', on: new Set(['ondulacao']), waveGrid: true }), 'previsao');
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { nuvens: true }, forecast: true }), 'previsao'); // nebulosidade do GFS
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { nuvens: true } }), 'analise'); // satélite
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { chuva: true }, rainModel: true, center: { lat: 39.5, lng: -8 }, zoom: 6 }), 'previsao'); // chuva do GFS
  assert.equal(fontesLinha(fontesFor({ ctx: { chuva: true }, rainModel: true })), 'NOAA GFS; NASA Blue Marble; © OpenStreetMap');
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { temp: true } }), 'previsao'); // temperatura do ar (GFS)
  assert.equal(fontesLinha(fontesFor({ ctx: { temp: true } })), 'NOAA GFS; NASA Blue Marble; © OpenStreetMap');
  assert.equal(categoriaFor({ kind: 'mapa', ctx: { chuva: true }, center: { lat: 39.5, lng: -8 }, zoom: 6 }), 'tempo');
  assert.equal(categoriaFor({ kind: 'mapa', on: new Set(['sismo']), center: { lat: 20, lng: 0 }, zoom: 1.5 }), 'analise');
  assert.equal(validadeHoras('analise', 'historia'), 336);
  assert.equal(validadeHoras('tempo', 'evento'), 18);
});

test('a ficha vai dentro da PNG (bloco iTXt) e a imagem continua válida', () => {
  const ficha = JSON.stringify({ serie: 'sismo-x', texto: 'Ondulação de 8,9 m — Atlântico Norte 🌊' });
  const out = pngWithText(PNG_1x1, 'isoline', ficha);
  assert.equal(out.length, PNG_1x1.length + 12 + 'isoline'.length + 5 + Buffer.byteLength(ficha));
  assert.deepEqual([...out.subarray(0, 8)], [...PNG_1x1.subarray(0, 8)]);
  assert.equal(Buffer.from(out.subarray(-8, -4)).toString(), 'IEND');
  assert.equal(pngText(out, 'isoline'), ficha);
  assert.equal(pngText(PNG_1x1, 'isoline'), null);
});

const base = {
  title: 'Japão', sub: 'Sismos · 19 dez', defaults: { title: 'Japão', sub: 'Sismos · 19 dez' },
  on: ['sismo'], plates: true, ctx: {}, mode: {}, center: { lat: 38, lng: 142 }, zoom: 4.5,
  area: { de: 'da região de Sendai', nome: 'Região de Sendai' }, rangeLabel: 'últimos 7 dias', counts: { sismo: 463 },
  now: Date.parse('2026-12-19T12:00:00Z'), link: 'https://pedrotildes.github.io/pulso-da-terra/#e=us-x',
};

test('ficha de um sismo: capa com a magnitude, texto da explicação e números dos dados', () => {
  const ev = { id: 'us7000abcd', cat: 'sismo', title: '35 km a OSO de Sendai, Japão', lat: 38.1, lon: 141.6, depth: 32.4, mag: 6.2, time: Date.parse('2026-12-19T03:12:00Z') };
  const f = buildFicha({ ...base, kind: 'evento', ev, catName: 'Sismos', catIcon: '🫨',
    explanation: { headline: 'Sismo junto a uma zona de subducção', paragraphs: ['Aqui as placas aproximam-se numa [[zona de subducção]].', 'Clica no sismo para ver mais.'] } });
  assert.equal(f.serie, 'sismo-us7000abcd');
  assert.equal(f.categoria, 'analise');
  assert.equal(f.local, null);
  assert.equal(f.capa.titulo, 'Sismo forte');
  assert.equal(f.capa.numero, '6,2');
  assert.equal(f.capa.cor, 'laranja');
  assert.equal(f.capa.numero_legenda, 'de magnitude, a 32 km de profundidade');
  assert.equal(f.texto, '🫨 Sismo de magnitude 6,2 — 35 km a OSO de Sendai, Japão\n\nAqui as placas aproximam-se numa zona de subducção.');
  assert.deepEqual(f.dados, { magnitude: 6.2, profundidade_km: 32 });
  assert.equal(f.fontes, 'USGS; Bird (2003); NASA Blue Marble; © OpenStreetMap');
  assert.ok(f.alt.length <= 300 && f.capa.alt.length <= 300);
  assert.ok(f.hashtags.includes('#sismos') && f.hashtags.includes('#geografia'));
});

test('ficha de um passo de história: série da história, local e texto sem instruções da app', () => {
  const story = { id: 'acores', title: 'Porque tremem os Açores?', icon: '🏝️', summary: 'Três placas.', local: 'Açores' };
  const f = buildFicha({ ...base, kind: 'historia', story, stepIndex: 2, stepCount: 6, center: { lat: 38.6, lng: -27.3 }, zoom: 6.2,
    area: areaLabel({ center: { lat: 38.6, lng: -27.3 }, zoom: 6.2 }),
    step: { title: 'O Rifte da Terceira', text: 'O [[rifte]] abre-se. Na linha do tempo carrega em ▶.' } });
  assert.equal(f.serie, 'historia-acores');
  assert.equal(f.passo, 3);
  assert.equal(f.passos, 6);
  assert.equal(f.categoria, 'analise');
  assert.equal(f.local, 'Açores');
  assert.equal(f.texto, 'O rifte abre-se.');
  assert.equal(f.validade_horas, 336);
  assert.match(f.alt, /^Mapa dos Açores: /);
});

test('ficha de um mapa só de vento: previsão, série do dia e texto com a hora do modelo', () => {
  const f = buildFicha({ ...base, kind: 'mapa', on: [], plates: false, ctx: { vento: true }, mode: { vento: 'linhas' },
    meteoValid: Date.parse('2026-12-19T12:00:00Z'), area: { de: 'do Atlântico Norte', nome: 'Atlântico Norte' } });
  assert.equal(f.categoria, 'previsao');
  assert.equal(f.serie, 'mapa-vento-20261219');
  assert.match(f.texto, /^🌬️ O vento a 10 metros do chão previsto pelo modelo GFS da NOAA para 19 de dezembro às 12h UTC\./);
  assert.deepEqual(areaLabel({ center: { lat: 41.3, lng: -8.9 }, zoom: 7, city: 'Porto' }), { de: 'de Portugal continental', nome: 'Portugal continental' });
  assert.deepEqual(areaLabel({ center: { lat: 35.7, lng: 139.7 }, zoom: 6, city: 'Tóquio' }), { de: 'da região de Tóquio', nome: 'Região de Tóquio' });
  assert.deepEqual(areaLabel({ center: { lat: 41.5, lng: -13 }, zoom: 4.3, city: null, ocean: 'Atlântico Norte' }), { de: 'do Atlântico Norte', nome: 'Atlântico Norte' });
  assert.equal(f.fontes, 'NOAA GFS; NASA Blue Marble; © OpenStreetMap');
});

test('legenda: os mesmos blocos no ecrã e nas imagens; nas imagens, sem dicas de toque', () => {
  const blocks = legendBlocks({ on: new Set(['ondulacao']), plates: false, ctx: { vento: true }, mode: { vento: 'linhas' } });
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].bars[0].colors.length, 7); // as cores das linhas do vento (windcolors.js)
  assert.match(blockHTML(blocks[1]), /Toca no mar/);
  // com a opção «Mancha de cor» a legenda mostra as cores de fundo (WIND_RAMP, 8 cores)
  const mancha = legendBlocks({ on: new Set(), plates: false, ctx: { vento: true }, mode: { vento: 'linhas' }, windFill: true });
  assert.equal(mancha[0].bars[0].colors.length, 8);
  assert.match(mancha[0].text, /cores de fundo = força/);
  // ondas: por omissão a cor do tracejado (8 cores); com a opção, a mancha de cor
  const ondas = legendBlocks({ on: new Set(['ondulacao']), plates: false, ctx: {} });
  assert.equal(ondas[0].bars[0].colors[0], '#94a3b8');
  assert.match(ondas[0].note, /cor = altura/);
  const ondasMancha = legendBlocks({ on: new Set(['ondulacao']), plates: false, ctx: {}, waveFill: true });
  assert.match(ondasMancha[0].note, /Cores de fundo = altura/);
  const fig = figureBlocks(blocks);
  assert.ok(fig.every((b) => !b.tip));
  assert.equal(fig[0].title, 'Vento a 10 m');
  const many = legendBlocks({ on: new Set(['sismo', 'vulcao', 'tempestade', 'incendio', 'cheia', 'seca']), plates: true, ctx: {} });
  const f2 = figureBlocks(many);
  assert.equal(f2.length, 3);
  assert.deepEqual(f2.at(-1).chips, ['🔥 Incêndios', '🌋 Vulcões', '🌀 Ciclones e tempestades', '🌊 Cheias', '🏜️ Secas']);
});

test('história exportada de uma vez: capa com as linhas da história e lote', () => {
  const story = STORIES.find((x) => x.id === 'acores');
  const f = buildFicha({ ...base, kind: 'historia', story, stepIndex: 0, stepCount: 6, step: story.steps[0],
    center: { lat: 38.6, lng: -28 }, zoom: 5.2, area: areaLabel({ center: { lat: 38.6, lng: -28 }, zoom: 5.2 }),
    lote: 'acores.20261219160000', exportCount: 5 });
  assert.equal(f.capa.titulo, 'Porque tremem os Açores?');
  assert.equal(f.capa.onde_quando, 'Açores · 19 de dezembro de 2026');
  assert.deepEqual(f.capa.linhas, ['Três placas, um arquipélago', 'O Rifte da Terceira', 'Até Lisboa, 1755']);
  assert.equal(f.lote, 'acores.20261219160000');
  assert.equal(f.exportados, 5);
  assert.deepEqual(f.hashtags, ['#Açores', '#sismos', '#vulcões', '#placastectónicas', '#geografia']);
});

test('subtítulo dos diapositivos a partir dos dados no mapa', () => {
  assert.equal(descreverDados({ on: ['sismo', 'vulcao'], plates: true, ctx: {}, rangeLabel: 'últimos 30 dias' }), 'Sismos de magnitude 2,5 ou mais · últimos 30 dias');
  assert.equal(descreverDados({ on: [], ctx: { pressao: true, vento: true }, meteoValid: Date.parse('2026-12-19T12:00:00Z') }), 'Pressão e vento · NOAA, 19 dez, 12h UTC');
  assert.equal(descreverDados({ on: ['incendio'], ctx: {} }), 'Focos de incêndio vistos por satélite');
  assert.equal(descreverDados({ on: [], ctx: { fundo: true } }), 'Profundidade do fundo do mar');
});

test('histórias para a isoline: linhas curtas, só com números dos textos, e passos de aula fora', () => {
  const nums = (t) => (plainText(t).match(/\d+(?:[  ]\d{3})*(?:,\d+)?/g) ?? []).map((n) => n.replace(/[  ]/g, ''));
  for (const s of STORIES) {
    assert.ok(s.isoline, `${s.id}: falta isoline`);
    assert.ok(s.isoline.linhas.length <= 4, `${s.id}: linhas a mais`);
    const fonte = new Set(nums([s.summary, ...s.steps.map((st) => `${st.title} ${st.text}`)].join(' ')));
    for (const l of s.isoline.linhas) {
      assert.ok(l.length <= 28, `${s.id}: «${l}» é comprida`);
      for (const n of nums(l)) assert.ok(fonte.has(n), `${s.id}: o número ${n} de «${l}» não está nos textos`);
    }
    assert.ok(s.steps.filter((st) => st.isoline !== false).length >= 3, `${s.id}: poucos passos para o carrossel`);
  }
  const fora = STORIES.flatMap((s) => s.steps.filter((st) => st.isoline === false).map((st) => st.title));
  assert.deepEqual(fora, ['Agora és tu', 'Experimenta', 'Vê com os teus olhos']);
  // nenhum título de diapositivo fala de avisos sem dizer que são do IPMA (regra da isoline)
  for (const s of STORIES) for (const st of s.steps.filter((x) => x.isoline !== false)) {
    const t = st.isolineTitle ?? st.title;
    assert.ok(!/\bavisos?\b|\balertas?\b/i.test(t) || t.includes('IPMA'), `${s.id}: «${t}»`);
  }
});
