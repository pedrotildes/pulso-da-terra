import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, distToSegmentKm, splitAtAntimeridian, circlePolygon } from '../js/lib/geo.js';
import { quakeEnergyJ, compareEnergy, feltRadiiKm } from '../js/lib/impact.js';
import { timeAgo, inWindow } from '../js/lib/time.js';
import { eaqiCategory } from '../js/lib/aqi.js';
import { normalForDate, detectWave } from '../js/lib/heat.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b} ± ${tol}`);

test('haversine Lisboa–Porto ≈ 274 km', () => {
  near(haversineKm(38.72, -9.14, 41.15, -8.61), 274, 5);
});

test('distância a segmento: ponto sobre o segmento é 0, ao lado é a distância perpendicular', () => {
  near(distToSegmentKm(0, 5, [0, 0, 10, 0]), 0, 0.5);
  near(distToSegmentKm(1, 5, [0, 0, 10, 0]), 111, 2);
  near(distToSegmentKm(0, 15, [0, 0, 10, 0]), 556, 5); // além da ponta → distância à ponta
});

test('splitAtAntimeridian parte trajetórias que cruzam ±180°', () => {
  const parts = splitAtAntimeridian([[178, 0], [179, 0.5], [-179, 1], [-178, 1.5]]);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0].at(0), [178, 0]);
  assert.deepEqual(parts[1].at(-1), [-178, 1.5]);
  assert.equal(splitAtAntimeridian([[0, 0], [1, 1]]).length, 1);
});

test('circlePolygon fecha o anel e tem o raio pedido', () => {
  const poly = circlePolygon(38, -9, 100, 32);
  const ring = poly.coordinates[0];
  assert.equal(ring.length, 33);
  assert.deepEqual(ring[0], ring.at(-1));
  near(haversineKm(38, -9, ring[5][1], ring[5][0]), 100, 1);
});

test('energia de um sismo M6 ≈ 6.3e13 J e ≈ 3 h de eletricidade de Portugal', () => {
  near(quakeEnergyJ(6) / 1e13, 6.31, 0.05);
  const c = compareEnergy(6);
  near(c.ptElectricHours, 3, 0.1);
  near(c.hiroshimas, 1, 0.05);
  near(c.tntTons, 15000, 200);
  near(compareEnergy(7).vsM(6), 31.6, 0.2);
});

test('raios de perceção aproximados', () => {
  const r6 = feltRadiiKm(6, 10);
  near(r6.fraco, 300, 40);
  assert.ok(r6.forte < r6.fraco && r6.danos < r6.forte);
  const r4 = feltRadiiKm(4, 10);
  near(r4.fraco, 63, 10);
  assert.equal(feltRadiiKm(3, 30).danos, 0); // hipocentro mais fundo do que o raio → 0
});

test('timeAgo em português', () => {
  const now = Date.UTC(2026, 11, 18, 12);
  assert.equal(timeAgo(now - 30e3, now), 'agora mesmo');
  assert.equal(timeAgo(now - 5 * 60e3, now), 'há 5 min');
  assert.equal(timeAgo(now - 3 * 3600e3, now), 'há 3 h');
  assert.equal(timeAgo(now - 1 * 86400e3, now), 'há 1 dia');
  assert.equal(timeAgo(now - 4 * 86400e3, now), 'há 4 dias');
});

test('inWindow usa o intervalo [time, end]', () => {
  assert.equal(inWindow({ time: 10 }, 5, 20), true);
  assert.equal(inWindow({ time: 25 }, 5, 20), false);
  assert.equal(inWindow({ time: 1, end: 8 }, 5, 20), true); // evento longo ainda ativo
  assert.equal(inWindow({ time: 1, end: 3 }, 5, 20), false);
});

test('categorias do índice europeu de qualidade do ar', () => {
  assert.equal(eaqiCategory(10).label, 'Bom');
  assert.equal(eaqiCategory(55).label, 'Moderado');
  assert.equal(eaqiCategory(130).label, 'Extremamente mau');
  assert.equal(eaqiCategory(null).label, 'Sem dados');
});

test('normal interpolada entre meses', () => {
  const m = [10, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  near(normalForDate(m, new Date(Date.UTC(2026, 0, 15))), 10, 0.6);
  near(normalForDate(m, new Date(Date.UTC(2026, 0, 31))), 15, 1.2);
});

test('detectWave: 3 dias seguidos ≥ +5 °C é vaga de calor; 2 não; frio simétrico', () => {
  const normals = Array(12).fill(20);
  const mk = (arr) => arr.map((t, i) => ({ date: `2026-07-0${i + 1}`, tmean: t }));
  const w = detectWave(mk([21, 26, 27, 28, 22]), normals);
  assert.equal(w.kind, 'calor');
  assert.equal(w.run, 3);
  near(w.peak, 8, 0.6);
  assert.equal(detectWave(mk([21, 26, 27, 22, 22]), normals).kind, null);
  const cold = detectWave(mk([14, 13, 12, 14, 20]), normals);
  assert.equal(cold.kind, 'frio');
  assert.equal(cold.run, 4);
  near(cold.peak, -8, 0.6);
});

test('armazenamento seguro: não rebenta quando o Safari bloqueia o localStorage', async () => {
  const { getItem, setItem } = await import('../js/lib/store.js');
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    assert.equal(getItem('x', 'padrão'), 'padrão');
    assert.doesNotThrow(() => setItem('x', '1'));
  } finally {
    if (desc) Object.defineProperty(globalThis, 'localStorage', desc); else delete globalThis.localStorage;
  }
});
