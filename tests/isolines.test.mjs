import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, contour, extrema, upsampleBilinear, upsampleBicubic, wrapLon, normalizeLine } from '../js/lib/contour.js';
import { buildPressure, buildIsotherm, pressurePoints } from '../js/lib/isolines.js';

const range = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);

test('contour de uma "taça" dá um anel do raio certo', () => {
  const g = makeGrid(range(-20, 20, 2), range(-20, 20, 2), (la, lo) => la * la + lo * lo);
  const lines = contour(g, 100);
  assert.equal(lines.length, 1);
  for (const [x, y] of lines[0]) assert.ok(Math.abs(Math.hypot(x, y) - 10) < 0.6, `${x},${y}`);
  assert.equal(lines[0][0].join(), lines[0].at(-1).join()); // anel fechado
});

test('extrema encontra o mínimo e o máximo', () => {
  const g = makeGrid(range(-20, 20, 5), range(-30, 30, 5), (la, lo) => (lo < 0 ? -1 : 1) * Math.exp(-((la) ** 2 + (Math.abs(lo) - 15) ** 2) / 50));
  const mins = extrema(g, 1, 'min', false), maxs = extrema(g, 1, 'max', false);
  assert.ok(mins.some((m) => m.lat === 0 && m.lon === -15));
  assert.ok(maxs.some((m) => m.lat === 0 && m.lon === 15));
});

test('interpolação bilinear ignora NaN e a bicúbica conserva os nós', () => {
  const g = makeGrid([0, 10], [0, 10], (la, lo) => (la === 10 && lo === 10 ? NaN : la + lo));
  const u = upsampleBilinear(g, 2);
  assert.equal(u.v[0][1], 5);
  assert.ok(Number.isFinite(u.v[1][1]));
  const b = upsampleBicubic(makeGrid([0, 10, 20], [0, 10, 20], (la, lo) => la * 2 + lo), 2);
  assert.equal(b.v[2][2], 30);
});

test('wrapLon e normalizeLine tratam a linha de data', () => {
  const g = wrapLon(makeGrid([0, 10], range(-180, 170, 10), () => 1));
  assert.equal(g.lons.at(-1), 180);
  const parts = normalizeLine([[170, 0], [179, 1], [181, 2], [190, 3]]);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[1][0], [-179, 2]);
});

test('buildPressure: isóbaras de 4 em 4 hPa, anticiclone e depressão', () => {
  const pts = pressurePoints();
  const samples = pts.map(([lat, lon]) => {
    const high = 25 * Math.exp(-((lat - 35) ** 2 + (lon + 30) ** 2) / 300);
    const low = -30 * Math.exp(-((lat - 60) ** 2 + (lon + 15) ** 2) / 200);
    return { lat, lon, p: 1012 + high + low, ws: 20, wd: 270 };
  });
  const r = buildPressure(samples);
  assert.ok(r.isobars.features.length > 5);
  assert.ok(r.isobars.features.every((f) => f.properties.hpa % 4 === 0));
  assert.ok(r.centers.some((c) => c.kind === 'alta' && c.lat === 30 && c.lon === -30));
  assert.ok(r.centers.some((c) => c.kind === 'baixa' && c.lat === 60 && c.lon === -15));
  assert.equal(r.wind.features.length, pts.length);
});

test('buildIsotherm: linha dos 26,5 °C entre trópicos quentes e latitudes frias', () => {
  const samples = [];
  for (const lat of range(-60, 70, 10)) for (const lon of range(-180, 170, 10)) samples.push({ lat, lon, sst: 30 - Math.abs(lat) * 0.4 });
  const fc = buildIsotherm(samples, 26.5);
  assert.ok(fc.features.length >= 2);
  for (const f of fc.features) for (const [, y] of f.geometry.coordinates) assert.ok(Math.abs(Math.abs(y) - 8.75) < 1.5, `lat ${y}`);
});
