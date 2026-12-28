import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORIES, storyById } from '../js/stories.js';
import { CATS } from '../js/config.js';
import { termsIn, findTerm } from '../js/glossary.js';
import { readHash, buildHash } from '../js/ui/share.js';
import { buildToday, todayRows, todayText, CURIOSIDADES } from '../js/ui/today.js';

test('histórias: passos completos, camadas válidas e termos do glossário existentes', () => {
  assert.ok(STORIES.length >= 6);
  const ids = new Set();
  for (const s of STORIES) {
    assert.ok(!ids.has(s.id)); ids.add(s.id);
    assert.ok(s.title && s.summary && s.steps.length >= 4, s.id);
    for (const st of s.steps) {
      assert.ok(st.title && st.text, `${s.id}: ${st.title}`);
      assert.equal(st.view.center.length, 2);
      assert.ok(st.view.zoom > 0 && st.view.zoom < 11);
      for (const l of st.layers ?? []) assert.ok(CATS[l], `camada desconhecida ${l}`);
      for (const t of termsIn(st.text)) assert.ok(findTerm(t), `termo sem glossário: ${t}`);
    }
  }
  assert.equal(storyById('acores').steps[0].plates, true);
  assert.equal(storyById('nao-existe'), null);
});

test('links: o hash volta a dar o mesmo estado', () => {
  const h = buildHash({ eventId: 'us-abc', center: { lng: -28, lat: 38.6 }, zoom: 5.2, layers: ['sismo', 'vulcao'], ctx: ['pressao'], plates: true, range: '30d' });
  const r = readHash(h);
  assert.equal(r.e, 'us-abc');
  assert.deepEqual(r.m, { lon: -28, lat: 38.6, zoom: 5.2 });
  assert.deepEqual(r.l, ['sismo', 'vulcao']);
  assert.deepEqual(r.c, ['pressao']);
  assert.equal(r.p, true);
  assert.equal(r.t, '30d');
  assert.equal(readHash(buildHash({ center: { lng: 0, lat: 0 }, zoom: 2, layers: [], ctx: ['vento'], windFill: true })).vm, true);
  assert.equal(r.vm, false);
  assert.equal(readHash(buildHash({ center: { lng: 0, lat: 0 }, zoom: 2, layers: [], ctx: ['temp'], tempLines: true })).ti, true);
  assert.equal(readHash(buildHash({ center: { lng: 0, lat: 0 }, zoom: 2, layers: ['ondulacao'], ctx: [], waveFill: true })).om, true);
  const s = readHash(buildHash({ story: 'acores', step: 2 }));
  assert.equal(s.historia, 'acores');
  assert.equal(s.passo, 2);
  assert.equal(readHash('#m=lixo').m, null);
  assert.deepEqual(readHash('#l=&c=temp').l, []); // só a temperatura, sem fenómenos
  assert.equal(readHash('#c=temp').l, null);
});

test('Hoje no planeta: conta só as últimas 24 h e escolhe o sismo mais forte', () => {
  const now = Date.UTC(2026, 11, 19, 12);
  const q = (id, mag, hAgo) => ({ id, cat: 'sismo', title: id, mag, time: now - hAgo * 3600e3, lat: 0, lon: 0 });
  const events = {
    sismo: [q('a', 4.5, 2), q('b', 6.1, 10), q('c', 7.0, 30)],
    tempestade: [{ id: 's', title: 'Ciclone tropical X', mag: 100, time: now - 5 * 864e5, track: [{ time: now - 6 * 3600e3 }] }],
    vulcao: [], incendio: [], cheia: [], seca: [], calor: [], ar: [],
  };
  const s = buildToday(events, now);
  assert.equal(s.quakes, 2);
  assert.equal(s.quakes5, 1);
  assert.equal(s.strongest.id, 'b');
  assert.equal(s.storms.length, 1);
  assert.equal(s.heat, null);
  assert.equal(todayRows(s).length, 5);
  assert.match(todayText(s), /185 km\/h/);
  for (const c of CURIOSIDADES) for (const t of termsIn(c)) assert.ok(findTerm(t), t);
});
