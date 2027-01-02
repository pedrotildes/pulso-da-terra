// Atualização automática com a app aberta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Refresher } from '../js/lib/refresher.js';

const MIN = 60e3;

test('cada fonte corre ao seu ritmo; escondida não corre nada e ao voltar recupera o atraso', async () => {
  let t = 0;
  const feitos = [];
  const r = new Refresher({ now: () => t })
    .add('sismos', 5 * MIN, () => { feitos.push('sismos'); })
    .add('noaa', 10 * MIN, () => { feitos.push('noaa'); });
  t = 4 * MIN; await r.tick();
  assert.deepEqual(feitos, []); // os dados do arranque ainda são recentes
  t = 5 * MIN; await r.tick();
  assert.deepEqual(feitos, ['sismos']);
  t = 60 * MIN; await r.tick(true);
  assert.equal(feitos.length, 1);
  await r.tick(false);
  assert.deepEqual(feitos, ['sismos', 'sismos', 'noaa']);
  await r.tick();
  assert.equal(feitos.length, 3); // uma vez só, não uma por cada intervalo perdido
});

test('se falhar tenta daí a um minuto; só corre se estiver em uso e nunca duas vezes ao mesmo tempo', async () => {
  let t = 0, n = 0, modo = 'erro', usada = false, solta;
  const r = new Refresher({ now: () => t }).add('ar', 60 * MIN, () => {
    n++;
    if (modo === 'erro') throw new Error('sem ligação');
    if (modo === 'espera') return new Promise((ok) => { solta = ok; });
    return modo !== 'false';
  }, () => usada);
  const warn = console.warn; console.warn = () => {};
  t = 90 * MIN; await r.tick();
  assert.equal(n, 0); // camada desligada
  usada = true; await r.tick();
  assert.equal(n, 1);
  t += 30e3; await r.tick();
  assert.equal(n, 1);
  t += 30e3; modo = 'false'; await r.tick();
  assert.equal(n, 2);
  t += MIN; modo = 'espera';
  const p = r.tick(); await r.tick();
  assert.equal(n, 3);
  solta(); await p;
  t += 59 * MIN; await r.tick();
  assert.equal(n, 3); // correu bem: volta ao ritmo normal
  t += MIN; r.touch('ar'); await r.tick();
  assert.equal(n, 3); // os dados acabaram de chegar por outra via
  console.warn = warn;
});

test('corrida nova da NOAA: a linha do tempo fica na hora mais próxima da que se estava a ver', async () => {
  const { Timeline } = await import('../js/ui/timeline.js');
  const H = 3600e3, horas = (de) => Array.from({ length: 13 }, (_, i) => ({ valid: de + i * 6 * H, fh: i * 6 }));
  const tl = Object.assign(Object.create(Timeline.prototype), { frames: horas(0), frame: 5 }); // +30 h
  tl.setForecastFrames(horas(6 * H));
  assert.equal(tl.frames[tl.frame].valid, 30 * H);
  tl.setForecastFrames(horas(9 * H)); // as horas já não coincidem
  assert.ok(Math.abs(tl.frames[tl.frame].valid - 30 * H) <= 3 * H);
  tl.setForecastFrames(horas(60 * H)); // a hora que se via já passou
  assert.equal(tl.frame, 0);
  tl.setForecastFrames(horas(66 * H)); // «agora» continua «agora»
  assert.equal(tl.frame, 0);
});

function mapaFalso() {
  const layers = new Map(), sources = new Map();
  return { layers, sources, carregadas: new Set(),
    addSource: (id, s) => sources.set(id, s), removeSource: (id) => sources.delete(id), getSource: (id) => sources.get(id),
    addLayer: (l) => layers.set(l.id, { visibility: 'visible', opacity: 0 }), removeLayer: (id) => layers.delete(id), getLayer: (id) => layers.get(id),
    setPaintProperty: (id, k, v) => { layers.get(id).opacity = v; }, setLayoutProperty: (id, k, v) => { layers.get(id)[k] = v; },
    isSourceLoaded(id) { return this.carregadas.has(id); } };
}

test('radar e satélite: juntam só as imagens novas, sem parar a animação', async () => {
  const { RasterLoop } = await import('../js/ui/radar.js');
  const map = mapaFalso(), img = (...ts) => ts.map((time) => ({ tiles: `t${time}`, time }));
  let lista = img(1, 2, 3), pedidos = 0;
  const loop = new RasterLoop(map, { prefix: 'x', interval: 1e6, refreshMs: 10 * MIN, opacity: 1, loadFrames: async () => { pedidos++; return lista; } });
  await loop.start();
  assert.equal(await loop.refresh(), true);
  assert.equal(pedidos, 1); // ainda recente: nem pergunta
  loop.show(loop.i = 1);
  const antiga = map.sources.get('x-2');
  lista = img(2, 3, 4);
  loop.loadedAt = 0;
  const p = loop.refresh();
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(loop.times, [1, 2, 3]); // a nova ainda está a descarregar
  assert.ok(map.sources.has('x-4') && map.layers.get('x-4').opacity === 0);
  map.carregadas.add('x-4');
  assert.equal(await p, true);
  assert.deepEqual(loop.times, [2, 3, 4]);
  assert.deepEqual([...map.layers.keys()].sort(), ['x-2', 'x-3', 'x-4']);
  assert.equal(map.sources.get('x-2'), antiga); // as que já tinha não voltam a descarregar
  assert.equal(loop.times[loop.i], 2); // continua na mesma imagem
  assert.ok(loop.timer);
  // a fonte falha: ficam as imagens que já havia
  const warn = console.warn; console.warn = () => {};
  loop.loadedAt = 0; loop.loadFrames = async () => { throw new Error('fora do ar'); };
  assert.equal(await loop.refresh(), false);
  assert.ok(loop.timer && loop.ids.length === 3);
  console.warn = warn;
  // desligada a meio de uma procura: fica tudo escondido
  lista = img(3, 4, 5); loop.loadFrames = async () => lista;
  const q = loop.refresh();
  await new Promise((r) => setTimeout(r, 30));
  loop.stop(); await q;
  assert.ok([...map.layers.values()].every((l) => l.visibility === 'none'));
  assert.equal(await loop.refresh(), true); // desligada não procura nada
});

test('os dados da NOAA levam a corrida no endereço e a temperatura do mar o dia', async () => {
  const { loadGFS } = await import('../js/data/gfs.js');
  const { refreshSeaTemperature } = await import('../js/ui/layers.js');
  const pedidos = [], fetchReal = globalThis.fetch;
  globalThis.fetch = async (u) => { pedidos.push(u); return { ok: false, status: 404 }; };
  await loadGFS(undefined, 1200e3);
  await loadGFS('x.json', 1200e3, '2027-01-02T06:00Z_2027-01-02T12_13');
  globalThis.fetch = fetchReal;
  assert.deepEqual(pedidos, ['./data/meteo/gfs.json?t=2', 'x.json?v=2027-01-02T06%3A00Z_2027-01-02T12_13']);
  const tiles = {};
  refreshSeaTemperature({ getSource: (id) => ({ setTiles: ([t]) => { tiles[id] = t; } }) }, '2027-01-02');
  assert.match(tiles.sst, /\.png\?d=2027-01-02$/);
  assert.match(tiles['sst-anom'], /\.png\?d=2027-01-02$/);
});
