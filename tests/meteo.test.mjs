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
  assert.ok(g.r && Math.max(...g.r) >= 0);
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
