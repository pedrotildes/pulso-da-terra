import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { MeteoGrid, gridFromGFS, toUV, gridFromSamples } from '../js/data/gfs.js';
import { windArrows, arrowSpacing, windFrom } from '../js/lib/windarrows.js';
import { buildPressureFromGrid, smoothField, PRESSURE_GRID } from '../js/lib/isolines.js';

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} ≉ ${b}`);

function synthetic() {
  const nx = 360, ny = 181, n = nx * ny;
  const u = new Float32Array(n), v = new Float32Array(n), p = new Float32Array(n);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const lat = 90 - i, lon = -180 + j, k = i * nx + j;
    u[k] = lat > 30 ? 10 : -5; // ventos de oeste nas latitudes médias, alísios de leste
    v[k] = 0;
    p[k] = 1012 + 22 * Math.exp(-((lat - 36) ** 2 + (lon + 30) ** 2) / 200) - 35 * Math.exp(-((lat - 58) ** 2 + (lon + 20) ** 2) / 120);
  }
  return new MeteoGrid({ nx, ny, lon0: -180, lat0: 90, dx: 1, dy: 1, u, v, p });
}

test('amostragem bilinear dá a volta na linha de data', () => {
  const g = synthetic();
  near(g.wind(45, 179.5)[0], 10, 1e-6);
  near(g.wind(45, -180)[0], 10, 1e-6);
  near(g.wind(0, 10)[0], -5, 1e-6);
});

test('conversão vento ↔ componentes: vento de oeste tem u > 0 e vem de 270°', () => {
  const [u, v] = toUV(270, 36);
  near(u, 10, 1e-9); near(v, 0, 1e-9);
  near(windFrom(10, 0), 270, 1e-9);
  near(windFrom(0, -5), 0, 1e-9); // vento de norte
});

test('setas: mais juntas com zoom e número controlado', () => {
  assert.ok(arrowSpacing(1.5) > arrowSpacing(4));
  const g = synthetic();
  const global = windArrows(g, { zoom: 1.5 });
  assert.ok(global.features.length > 200 && global.features.length < 2500, String(global.features.length));
  const local = windArrows(g, { zoom: 5, west: -12, east: -5, south: 36, north: 43 });
  assert.ok(local.features.length >= 20);
  assert.ok(local.features.every((f) => Math.abs(f.properties.wd - 270) < 1e-6));
});

test('isóbaras do GFS: anticiclone e depressão encontrados', () => {
  const r = buildPressureFromGrid(synthetic());
  assert.ok(r.isobars.features.length > 5);
  assert.ok(r.centers.some((c) => c.kind === 'alta' && Math.abs(c.lat - 36) <= 2 && Math.abs(c.lon + 30) <= 2));
  assert.ok(r.centers.some((c) => c.kind === 'baixa' && Math.abs(c.lat - 58) <= 2 && Math.abs(c.lon + 20) <= 2));
});

test('suavização conserva a média de um campo constante', () => {
  const a = smoothField(new Float32Array(100).fill(1013), 10, 10, 2);
  assert.ok(a.every((x) => Math.abs(x - 1013) < 1e-3));
});

test('grelha de recurso da Open-Meteo (10° × 15°)', () => {
  const samples = [];
  for (const lat of PRESSURE_GRID.lats) for (const lon of PRESSURE_GRID.lons) samples.push({ lat, lon, p: 1010, ws: 36, wd: 270 });
  const g = gridFromSamples(samples, PRESSURE_GRID);
  near(g.wind(45, -7)[0], 10, 1e-6);
  near(g.wind(-55, 172)[0], 10, 1e-6);
});

test('ficheiro real do GFS (se existir) descodifica valores plausíveis', () => {
  const f = new URL('../data/meteo/gfs.json', import.meta.url);
  if (!existsSync(f)) return;
  const g = gridFromGFS(JSON.parse(readFileSync(f, 'utf8')));
  assert.equal(g.u.length, 360 * 181);
  const p = Array.from(g.p);
  assert.ok(Math.min(...p) > 900 && Math.max(...p) < 1090);
  const ws = Array.from(g.u, (x, k) => Math.hypot(x, g.v[k]));
  assert.ok(Math.max(...ws) < 70);
  assert.ok(g.rainGrid && g.rainGrid.l.length === g.rainGrid.nx * g.rainGrid.ny);
  const mm = (2 ** g.rainGrid.l.reduce((a, b) => Math.max(a, b), 0) - 1) / 10;
  assert.ok(mm > 1 && mm < 200, `${mm} mm/h`); // há sempre chuva forte em algum sítio
});

test('advect: partícula anda para leste com vento de oeste e mais devagar com mais zoom (em graus)', async () => {
  const { advect } = await import('../js/ui/windparticles.js');
  const [la1, lo1] = advect(40, -10, 10, 0, 2, 2);
  assert.equal(la1, 40);
  assert.ok(lo1 > -10);
  const [, lo2] = advect(40, -10, 10, 0, 5, 2);
  assert.ok(lo2 - -10 < lo1 - -10);
  const [, lo3] = advect(10, 179.99, 10, 0, 1, 20);
  assert.ok(lo3 < -170); // atravessa a linha de data
});

test('meias horas candidatas para a chuva por satélite', async () => {
  const { halfHours } = await import('../js/ui/radar.js');
  const now = Date.UTC(2026, 11, 19, 9, 17);
  const hs = halfHours(now, 3.5, 3);
  assert.deepEqual(hs.map((t) => new Date(t).toISOString().slice(11, 16)), ['05:30', '05:00', '04:30']);
});

test('chuva em tons frios: radar e satélite usam a mesma escala', async () => {
  const { dbzToRate, rampColor, RAIN_RAMP, SNOW_RAMP, recolorRadar, recolorImerg, imergLookup } = await import('../js/ui/raincolors.js');
  const { IMERG_LIQUID, IMERG_FROZEN } = await import('../js/data/imerg-palette.js');
  near(dbzToRate(20), 0.65, 0.05);
  near(dbzToRate(40), 11.5, 0.3);
  // as cores vão de verde (baixo) a violeta (alto): o azul cresce, o verde desce
  const low = rampColor(RAIN_RAMP, 0.2), high = rampColor(RAIN_RAMP, 40);
  assert.ok(low[1] > high[1] && high[2] > 200);
  assert.deepEqual(rampColor(RAIN_RAMP, 0), [0, 0, 0, 0]);
  // radar: a cor «Universal Blue» de 40 dBZ → cor da escala para ~11,5 mm/h; abaixo de 8 dBZ fica transparente
  const { RADAR_UNIVERSAL_BLUE } = await import('../js/data/radar-palette.js');
  const c40 = RADAR_UNIVERSAL_BLUE.find((e) => e[4] === 40), c5 = RADAR_UNIVERSAL_BLUE.find((e) => e[4] === 5);
  const px = new Uint8ClampedArray([...c40.slice(0, 4), ...c5.slice(0, 4), 0, 0, 0, 0]);
  recolorRadar(px);
  const expect = rampColor(RAIN_RAMP, dbzToRate(40));
  assert.deepEqual([...px.slice(0, 3)], expect.slice(0, 3).map(Math.round));
  assert.equal(px[7], 0);
  // satélite: uma cor exata da tabela da NASA dá a intensidade certa; neve usa a outra escala
  const [r, g, b, rate] = IMERG_LIQUID[60];
  assert.equal(imergLookup(r, g, b)[0], rate);
  const [sr, sg, sb] = IMERG_FROZEN[30];
  assert.equal(imergLookup(sr, sg, sb)[1], 1);
  const sp = new Uint8ClampedArray([sr, sg, sb, 255]);
  recolorImerg(sp);
  assert.deepEqual([...sp.slice(0, 3)], rampColor(SNOW_RAMP, IMERG_FROZEN[30][3]).slice(0, 3).map(Math.round));
  assert.equal(imergLookup(255, 0, 255), null); // cor estranha: ignorada
});

test('linhas de corrente: seguem o vento, ficam espaçadas e densas com zoom', async () => {
  const { streamlines } = await import('../js/lib/streamlines.js');
  const westerly = { wind: () => [10, 0] };
  const fc = streamlines(westerly, { zoom: 4, west: -12, east: -4, south: 36, north: 44 });
  assert.ok(fc.features.length > 10, String(fc.features.length));
  for (const f of fc.features) {
    const c = f.geometry.coordinates;
    assert.ok(c.at(-1)[0] > c[0][0], 'vento de oeste: a linha avança para leste');
    assert.ok(Math.abs(c.at(-1)[1] - c[0][1]) < 1e-6, 'linha horizontal');
    near(f.properties.ws, 36, 1e-6);
  }
  // várias linhas distintas a atravessar a região (latitudes diferentes, separadas)
  const lats = [...new Set(fc.features.map((f) => f.geometry.coordinates[0][1].toFixed(3)))].map(Number).sort((a, b) => a - b);
  assert.ok(lats.length >= 5, `só ${lats.length} linhas`);
  for (let i = 1; i < lats.length; i++) assert.ok(lats[i] - lats[i - 1] > 0.1, 'linhas demasiado juntas');
  // mais zoom → mais linhas na mesma região
  const few = streamlines(westerly, { zoom: 3, west: -12, east: -4, south: 36, north: 44 });
  const latsFew = new Set(few.features.map((f) => f.geometry.coordinates[0][1].toFixed(3)));
  assert.ok(lats.length > latsFew.size);
  // ar parado: nenhuma linha
  assert.equal(streamlines({ wind: () => [0, 0] }, { zoom: 3 }).features.length, 0);
});

test('linhas de corrente à volta de um remoinho ficam curvas e marcam setas alternadas', async () => {
  const { streamlines } = await import('../js/lib/streamlines.js');
  const vortex = { wind: (lat, lon) => [-(lat - 40) * 2, (lon + 20) * 2] }; // rotação em torno de (40N, 20W)
  const fc = streamlines(vortex, { zoom: 4, west: -30, east: -10, south: 32, north: 48 });
  assert.ok(fc.features.length > 10);
  assert.ok(fc.features.some((f) => f.properties.arrow) && fc.features.some((f) => !f.properties.arrow));
  const curved = fc.features.filter((f) => { const c = f.geometry.coordinates; return c.length > 3 && Math.abs(c.at(-1)[1] - c[0][1]) > 0.05; });
  assert.ok(curved.length > 3);
});

test('linhas de corrente globais com os dados reais do GFS: rápidas e em número razoável', async () => {
  const f = new URL('../data/meteo/gfs.json', import.meta.url);
  if (!existsSync(f)) return;
  const { streamlines } = await import('../js/lib/streamlines.js');
  const g = gridFromGFS(JSON.parse(readFileSync(f, 'utf8')));
  const t0 = performance.now();
  const fc = streamlines(g, { zoom: 1.6 });
  const ms = performance.now() - t0;
  assert.ok(fc.features.length > 300 && fc.features.length < 20000, String(fc.features.length));
  assert.ok(ms < 1500, `${ms.toFixed(0)} ms`);
});

test('campo de cores do vento: transparente com ar parado, colorido com vento forte', async () => {
  const { windFieldPixels } = await import('../js/ui/windfield.js');
  const calm = windFieldPixels({ wind: () => [0, 0] }, 2, 1, 1, 8);
  assert.ok(calm.every((v, i) => i % 4 !== 3 || v === 0));
  const storm = windFieldPixels({ wind: () => [20, 0] }, 2, 1, 1, 8); // 72 km/h
  assert.ok(storm[3] > 120, String(storm[3]));
  // o mosaico 0/0/0 cobre de ~85°N a ~85°S: o pixel de cima está no norte
  const lats = [];
  windFieldPixels({ wind: (lat) => { lats.push(lat); return [0, 0]; } }, 0, 0, 0, 4);
  assert.ok(lats[0] > 60 && lats.at(-1) < -60);
});

test('cores do vento: branco com vento fraco, quentes com vento forte, sem saltos', async () => {
  const { windRGB, PARTICLE_COLORS, PARTICLE_BREAKS_KMH, windColorExpr } = await import('../js/ui/windcolors.js');
  assert.deepEqual(windRGB(0), [203, 213, 225]);
  assert.deepEqual(windRGB(15), [248, 250, 252]);
  const [r, g, b] = windRGB(70); // entre laranja e vermelho
  assert.ok(r > 240 && g < 150 && b < 100, String([r, g, b]));
  assert.deepEqual(windRGB(500), windRGB(105));
  assert.equal(PARTICLE_COLORS.length, PARTICLE_BREAKS_KMH.length + 1);
  assert.deepEqual(windColorExpr().slice(0, 3), ['interpolate', ['linear'], ['get', 'ws']]);
});

test('ondas: grelha descodifica, ignora terra e dá linhas que param na costa', async () => {
  const { WaveGrid, waveGridFromJSON } = await import('../js/data/waves.js');
  const { streamlines } = await import('../js/lib/streamlines.js');
  const { waveFieldPixels } = await import('../js/ui/wavefield.js');
  // grelha sintética 1°: mar a oeste de 10°W com ondas de 4 m vindas de oeste (270°), terra a leste
  const nx = 360, ny = 181, n = nx * ny;
  const h = new Float32Array(n), dir = new Float32Array(n), t = new Float32Array(n);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const lon = -180 + j, k = i * nx + j;
    h[k] = lon < -10 ? 4 : NaN; dir[k] = 270; t[k] = 12;
  }
  const g = new WaveGrid({ nx, ny, lon0: -180, lat0: 90, d: 1, h, dir, t });
  const s = g.sampleAt(40, -20);
  near(s.h, 4, 1e-6); near(s.t, 12, 1e-6); near(s.dir, 270, 1e-6);
  assert.equal(g.sampleAt(40, 0), null); // terra
  const [u, v] = g.propagation(40, -20);
  assert.ok(u > 3.9 && Math.abs(v) < 1e-6, 'vindas de oeste, viajam para leste');
  const fc = streamlines({ wind: (la, lo) => g.propagation(la, lo) }, { zoom: 4, west: -25, east: 0, south: 35, north: 45 }, { scale: 1, minSpeed: 0.2 });
  assert.ok(fc.features.length > 5);
  for (const f of fc.features) for (const [lo] of f.geometry.coordinates) assert.ok(lo <= -9.4, `linha em terra: ${lo}`);
  near(fc.features[0].properties.ws, 4, 1e-6);
  // campo de cores: mar colorido, terra transparente
  const px = waveFieldPixels(g, 3, 3, 2, 8);
  assert.ok(px.some((val, i) => i % 4 === 3 && val > 0) && px.some((val, i) => i % 4 === 3 && val === 0));
  // ficheiro real (se existir)
  const f = new URL('../data/meteo/waves.json', import.meta.url);
  if (existsSync(f)) {
    const real = waveGridFromJSON(JSON.parse(readFileSync(f, 'utf8')));
    const pt = real.sampleAt(39.5, -10);
    assert.ok(pt && pt.h > 0 && pt.h < 20 && pt.t > 2);
    assert.equal(real.sampleAt(40, -4), null); // Madrid é terra
  }
});

test('nuvens: infravermelho → branco transparente; horas de 3 em 3; nebulosidade do GFS', async () => {
  const { cloudAlpha, recolorCloud, threeHours, coverAlpha, cloudFieldPixels } = await import('../js/ui/clouds.js');
  assert.equal(cloudAlpha(80), 0); // superfície quente: transparente
  assert.ok(cloudAlpha(160) > 60 && cloudAlpha(160) < 160);
  assert.equal(cloudAlpha(255), 235); // topo muito frio: quase opaco
  const px = new Uint8ClampedArray([200, 200, 200, 255, 50, 50, 50, 255]);
  recolorCloud(px);
  assert.deepEqual([...px.slice(0, 3)], [245, 247, 250]);
  assert.ok(px[3] > 150 && px[7] === 0);
  const t = threeHours(Date.parse('2026-12-22T08:31:00Z'), 3).map((x) => new Date(x).toISOString().slice(11, 16));
  assert.deepEqual(t, ['06:00', '03:00', '00:00']);
  assert.equal(coverAlpha(25), 0);
  assert.equal(coverAlpha(100), 150);
  const half = cloudFieldPixels({ cloud: () => 65 }, 1, 0, 0, 4);
  assert.ok(half[3] > 30 && half[3] < 80, String(half[3]));
  // a suavização tira os degraus: um ponto isolado espalha-se pelos vizinhos (e dá a volta em longitude)
  const { smoothCover } = await import('../js/ui/clouds.js');
  const c = new Float32Array(5 * 4); c[1 * 5 + 0] = 90;
  const s = smoothCover({ nx: 5, ny: 4, c });
  assert.ok(s[1 * 5 + 0] > 0 && s[1 * 5 + 0] < 90 && s[1 * 5 + 4] > 0);
});

test('cores do tracejado das ondas: da calma (cinzento-azulado) às ondas enormes (branco)', async () => {
  const { WAVE_LINE_COLORS, waveColorExpr } = await import('../js/ui/wavefield.js');
  assert.deepEqual(WAVE_LINE_COLORS[0], [0, '#94a3b8']);
  assert.deepEqual(WAVE_LINE_COLORS.at(-1), [11, '#ffffff']);
  assert.ok(WAVE_LINE_COLORS.every(([v], i) => i === 0 || v > WAVE_LINE_COLORS[i - 1][0]));
  assert.deepEqual(waveColorExpr().slice(0, 3), ['interpolate', ['linear'], ['get', 'ws']]);
});

test('temperatura do ar: descodifica, dá cores e isotérmicas de 5 em 5 graus', async () => {
  const { gridFromGFS } = await import('../js/data/gfs.js');
  const { tempRGB, tempFieldPixels, TEMP_LEGEND } = await import('../js/ui/tempfield.js');
  const { buildIsotherms } = await import('../js/lib/isolines.js');
  const nx = 360, ny = 181, b64 = (a) => Buffer.from(a.buffer).toString('base64');
  // quente no equador (30 °C), frio nos polos (−30 °C)
  const t = new Uint8Array(nx * ny).map((_, k) => Math.round((30 - (Math.abs(90 - Math.floor(k / nx)) / 90) * 60 + 90) * 1.7));
  const g = gridFromGFS({ nx, ny, lon0: -180, lat0: 90, d: 1, u: b64(new Int8Array(nx * ny)), v: b64(new Int8Array(nx * ny)), t: b64(t) });
  assert.ok(Math.abs(g.temp(0, 10) - 30) < 0.5 && Math.abs(g.temp(45, 10)) < 0.5);
  assert.ok(Number.isNaN(gridFromGFS({ nx: 1, ny: 1, d: 1, u: b64(new Int8Array(1)), v: b64(new Int8Array(1)) }).temp(0, 0)));
  assert.deepEqual(tempRGB(-99), tempRGB(-50));
  assert.deepEqual(tempRGB(99), tempRGB(50));
  assert.equal(TEMP_LEGEND.length, 7); // −20 a 40 °C: os rótulos −20, 0, 20 e 40 ficam no sítio certo da barra
  assert.equal(tempFieldPixels(g, 0, 0, 0, 4)[3], 190);
  const iso = buildIsotherms(g).features;
  assert.deepEqual([...new Set(iso.map((f) => f.properties.t))].sort((a, b) => a - b), [-20, -15, -10, -5, 0, 5, 10, 15, 20, 25]);
  const zero = iso.filter((f) => f.properties.t === 0).flatMap((f) => f.geometry.coordinates);
  assert.ok(zero.every(([, la]) => Math.abs(Math.abs(la) - 45) < 2)); // 0 °C a ~45° de latitude
});

test('chuva prevista: grelha de 0,5° com neve, cores do satélite e recurso à grelha de 1°', async () => {
  const { gridFromGFS } = await import('../js/data/gfs.js');
  const { rainFieldPixels, drizzleFade } = await import('../js/ui/rainfield.js');
  const { legendBlocks } = await import('../js/ui/legend.js');
  const b64 = (a) => Buffer.from(a.buffer).toString('base64');
  const n1 = 360 * 181, base = { nx: 360, ny: 181, lon0: -180, lat0: 90, d: 1, u: b64(new Int8Array(n1)), v: b64(new Int8Array(n1)) };
  const q = (mmh) => Math.round(Math.log2(1 + mmh * 10) * 12);
  // chuva de 10 mm/h a leste de 0°, neve de 2 mm/h a oeste, nada a sul do equador
  const v = new Uint8Array(720 * 361).map((_, k) => { const i = Math.floor(k / 720), j = k % 720; return i > 180 ? 0 : j >= 360 ? q(10) : q(2) | 128; });
  const g = gridFromGFS({ ...base, rain: { nx: 720, ny: 361, d: 0.5, v: b64(v) } });
  assert.ok(Math.abs(g.rain(45, 90) - 10) < 0.5 && g.snow(45, 90) === 0);
  assert.ok(Math.abs(g.rain(45, -90) - 2) < 0.2 && g.snow(45, -90) === 1);
  assert.equal(g.rain(-45, 90), 0);
  const px = rainFieldPixels(g, 0, 0, 0, 8), at = (j, i) => [...px.slice((j * 8 + i) * 4, (j * 8 + i) * 4 + 4)];
  const [r, gg, b, a] = at(2, 6);
  assert.ok(b > r && b > 200 && a > 200, `chuva forte azul: ${at(2, 6)}`);
  assert.ok(Math.min(...at(2, 1).slice(0, 3)) > 230, `neve branca: ${at(2, 1)}`);
  assert.equal(at(6, 6)[3], 0);
  assert.ok(gg > 0 && drizzleFade(1) === 0 && drizzleFade(3) === 1);
  // sem a grelha fina fica a de 1°, sem neve; sem nenhuma, não há valor
  const g1 = gridFromGFS({ ...base, r: b64(new Uint8Array(n1).fill(Math.round(Math.log2(1 + 50) * 25))) });
  assert.ok(Math.abs(g1.rain(10, 10) - 5) < 0.2 && g1.snow(10, 10) === 0);
  assert.ok(Number.isNaN(gridFromGFS(base).rain(0, 0)));
  const leg = (o) => legendBlocks({ on: new Set(), ctx: { chuva: true }, mode: { chuva: 'radar' }, ...o })[0].title;
  assert.equal(leg({ rainModel: true }), '🌧️ Chuva prevista');
  assert.equal(leg({}), '🌧️ Radar de chuva');
});

test('animação por satélite: desligada a meio do arranque não fica a correr, e escondida não descarrega', async () => {
  const { RasterLoop } = await import('../js/ui/radar.js');
  const layers = new Map();
  const map = {
    addSource() {}, removeSource() {}, getSource: () => true, addLayer: (l) => layers.set(l.id, { visibility: 'visible' }), removeLayer: (id) => layers.delete(id),
    getLayer: (id) => layers.get(id), setPaintProperty() {}, setLayoutProperty: (id, k, v) => { layers.get(id)[k] = v; },
  };
  let entrega;
  const loop = new RasterLoop(map, { prefix: 'x', interval: 1e6, loadFrames: () => new Promise((r) => { entrega = () => r([{ tiles: 'a', time: 1 }, { tiles: 'b', time: 2 }]); }) });
  const todas = (v) => layers.size === 2 && [...layers.values()].every((l) => l.visibility === v);
  let p = loop.start();
  loop.stop();
  entrega(); await p;
  assert.ok(!loop.timer && todas('none'));
  await loop.start(); // volta a ligar, já com as imagens
  assert.ok(loop.timer && todas('visible'));
  loop.stop();
  assert.ok(!loop.timer && todas('none'));
  // desligada e ligada outra vez durante o arranque: fica a correr
  loop.loadedAt = 0;
  p = loop.start(); loop.stop(); loop.start(); entrega(); await p;
  assert.ok(loop.timer && todas('visible'));
  loop.stop();
  // se a fonte falhar, pode voltar a ser ligada
  loop.loadedAt = 0;
  loop.loadFrames = async () => { throw new Error('fora do ar'); };
  await assert.rejects(loop.start(), /fora do ar/);
  assert.equal(loop.wanted, false);
});
