/* global maplibregl */
import { CATS, CAT_ORDER, DEFAULT_ON, CREDITS } from './config.js';
import { loadQuakes, loadQuakeHistory, summarizeHistory } from './data/usgs.js';
import { loadEonet } from './data/eonet.js';
import { loadGdacs } from './data/gdacs.js';
import { isExtratropical, loadExtratropical, withoutTropical } from './data/etstorms.js';
import { loadWaves, loadAir, loadHeat, loadPointNow, nearestCity, loadPressure, oceanName } from './data/openmeteo.js';
import { buildPressure, buildPressureFromGrid, buildIsotherm, buildIsotherms, pressurePoints, PRESSURE_GRID } from './lib/isolines.js';
import { loadGFS, gridFromSamples } from './data/gfs.js';
import { windArrows } from './lib/windarrows.js';
import { streamlines } from './lib/streamlines.js';
import { registerWaveFieldProtocol, setWaveFieldGrid } from './ui/wavefield.js';
import { loadWaveGrid } from './data/waves.js';
import { WindParticles } from './ui/windparticles.js';
import { registerRainProtocols } from './ui/raincolors.js';
import { RasterLoop, radarFrames, imergFrames } from './ui/radar.js';
import { Refresher } from './lib/refresher.js';
import { loadIpmaWarnings } from './data/ipma.js';
import { fetchJSON } from './data/fetch.js';
import { loadStatic, volcanoesGeoJSON } from './data/static.js';
import { explain } from './explain/index.js';
import { inWindow, timeAgo, fmtDate, fmtDateTime, DAY } from './lib/time.js';
import { haversineKm } from './lib/geo.js';
import { createMap, startSpin } from './ui/map.js';
import {
  setupLayers, refreshSeaTemperature, setVisible, setPlatesVisible, setCategoryData, setFireDays, setSelection, setFeltRings, setArea,
  setNearCircle, StormMarkers, PulseMarkers, INTERACTIVE, onNearSide, setHistory, setAlerts, setContextVisible, setPressureData, setIsotherm, setWindArrows, setStreamlines, refreshWindField, refreshCloudField, refreshRainField, setTemperature, setTempFill, setWindFill, setWaveFill, setWaveLines, refreshWaveField,
} from './ui/layers.js';
import { renderSidebar, updateSidebar } from './ui/sidebar.js';
import { renderEventPanel, nowHTML, renderNearPanel, historyHTML } from './ui/panel.js';
import { Timeline } from './ui/timeline.js';
import { initGlossary, glossaryDrawerHTML, wireGlossarySearch, hideTerm } from './ui/glossary-ui.js';
import { locate, inPortugal, PRESETS, presetChooserHTML } from './ui/nearme.js';
import { initCapture } from './ui/capture.js';
import { renderLegend, legendBlocks, figureBlocks } from './ui/legend.js';
import { buildFicha, areaLabel, fontesFor, fontesLinha, descreverDados, PUBLIC_URL } from './lib/isoline.js';
import { StoryPlayer, storiesDrawerHTML } from './ui/story.js';
import { readHash, buildHash, writeHash, copyLink } from './ui/share.js';
import { buildToday, todayHTML, todayText, todayPNG } from './ui/today.js';
import { getItem, setItem } from './lib/store.js';
import { significant, headline, SeenAlerts } from './lib/alerts.js';
import { bannerHTML, alertsHTML } from './ui/alerts.js';
import { registerWindFieldProtocol, setFieldGrid } from './ui/windfield.js';
import { registerCloudProtocols, cloudFrames, setCloudGrid } from './ui/clouds.js';
import { registerTempFieldProtocol, setTempGrid } from './ui/tempfield.js';
import { registerRainFieldProtocol, setRainGrid } from './ui/rainfield.js';

const $ = (id) => document.getElementById(id);
const NEAR_KM = 300;

const state = {
  events: Object.fromEntries(CAT_ORDER.map((c) => [c, []])),
  status: Object.fromEntries(CAT_ORDER.map((c) => [c, 'idle'])),
  on: new Set(DEFAULT_ON),
  plates: false,
  platesAuto: false,
  start: Date.now() - 7 * DAY,
  cursor: Date.now(),
  selected: null,
  ringsOn: true,
  ctx: { pressao: false, vento: false, chuva: false, nuvens: false, temp: false, sst: false, fundo: false },
  cloudTime: null,
  ctxMode: { vento: 'linhas', chuva: 'sat', sst: 'temp' },
  meteo: null,
  tempFill: getItem('pulso-temp-mancha') !== '0', // temperatura do ar em mancha de cor (desligada: só isotérmicas coloridas)
  windFill: getItem('pulso-vento-mancha') === '1', // força do vento em mancha de cor (em vez da cor das linhas)
  waveFill: getItem('pulso-ondas-mancha') === '1', // altura das ondas em mancha de cor (em vez da cor do tracejado)
  waves: null, // grelha de ondas da NOAA (GFS-Wave)
  rainTime: null,
  rainSatDaily: false, // recurso: média diária se a animação por satélite falhar
  static: null,
  byId: new Map(),
};

let map, timeline, storms, pulses, stopSpin, capture, player, particles, radar, satRain, cloudSat;
const DEFAULT_MODE = { vento: 'linhas', chuva: 'sat', sst: 'temp' };
let hashReady = false;
let touched = false; // só escreve o #... depois de o utilizador mexer em algo (não durante a rotação inicial)
const bootLoads = {};

function loader(msg, done = false) {
  const el = $('loader');
  if (!el) return;
  if (msg) $('loader-msg').textContent = msg;
  if (done) { el.classList.add('done'); setTimeout(() => el.remove(), 700); }
}

function toast(msg, ms = 4500) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, ms);
}

// ───────────── Dados ─────────────
function putEvents(cat, list, sourceTag) {
  const keep = sourceTag ? state.events[cat].filter((e) => !e.id.startsWith(sourceTag)) : [];
  state.events[cat] = [...keep, ...list];
  for (const e of list) state.byId.set(e.id, e);
}

const failed = new Set(); // fontes cuja última tentativa falhou
const refresher = new Refresher(); // atualização automática (as fontes estão no fim do arranque)
/** quiet: atualização automática; se falhar, ficam os dados que já havia, sem aviso. Devolve false se falhou. */
async function loadSet(cats, fn, tag, quiet = false) {
  cats.forEach((c) => { if (state.status[c] !== 'ok') state.status[c] = 'loading'; });
  refreshSidebar();
  try {
    const evs = await fn();
    for (const c of cats) {
      putEvents(c, evs.filter((e) => e.cat === c), tag);
      state.status[c] = 'ok';
    }
    failed.delete(tag);
    refresher.touch(tag);
  } catch (err) {
    console.warn(err);
    failed.add(tag);
    for (const c of cats) if (state.status[c] !== 'ok') state.status[c] = state.events[c].length ? 'ok' : 'error';
    if (!quiet) toast(`⚠️ ${err.message}. As outras camadas continuam a funcionar.`);
  }
  render();
  checkAlerts();
  return !failed.has(tag);
}

const loaders = {
  et: (quiet) => loadSet(['tempestade'], loadExtratropical, 'et-', quiet),
  sismo: (quiet) => loadSet(['sismo'], () => loadQuakes('month'), 'us-', quiet),
  eonet: (quiet) => loadSet(['vulcao', 'tempestade', 'incendio', 'cheia', 'seca'], () => loadEonet(30), 'eo-', quiet),
  gdacs: (quiet) => loadSet(['vulcao', 'incendio', 'cheia', 'seca'], () => loadGdacs(30), 'gd-', quiet),
  calor: (quiet) => loadSet(['calor'], () => loadHeat(state.static.grid.land, state.static.cities), 'ht-', quiet),
  ar: (quiet) => loadSet(['ar'], () => loadAir(state.static.cities), 'aq-', quiet),
  ondulacao: (quiet) => loadSet(['ondulacao'], async () => {
    const g = await loadWaveGrid(undefined, undefined, noaaKey());
    if (g) {
      state.waves = g;
      state.wavesNow = g; // a hora atual (a previsão animada troca state.waves e volta a esta)
      setWaveFieldGrid(g);
      refreshWaveField(map);
      waveKey = '';
      return [];
    }
    return loadWaves(state.static.grid.ocean); // recurso: pontos da Open-Meteo (setas)
  }, 'wv-', quiet),
};
const lazyLoaded = new Map();
function ensureLoaded(cat) {
  if (!['calor', 'ar', 'ondulacao'].includes(cat)) return Promise.resolve();
  if (!lazyLoaded.has(cat)) lazyLoaded.set(cat, loaders[cat]());
  return lazyLoaded.get(cat);
}

// Camadas de contexto: pressão e vento; temperatura do mar
const ctxLoaded = new Map();
// Campo meteorológico (vento, pressão, chuva): NOAA GFS 1°; se não houver ficheiro, grelha grosseira da Open-Meteo.
let meteoPromise = null;
let meteoSamples = null; // só com a grelha grosseira da Open-Meteo
function ensureMeteo() {
  meteoPromise ??= (async () => {
    const gfs = await loadGFS(undefined, undefined, noaaKey());
    if (gfs) return { grid: gfs, samples: null };
    const samples = await loadPressure(pressurePoints());
    return { grid: gridFromSamples(samples, PRESSURE_GRID), samples };
  })().then((m) => { state.meteo = m.grid; meteoSamples = m.samples; return m; }).catch((e) => { meteoPromise = null; throw e; });
  return meteoPromise;
}

function viewForArrows() {
  const z = map.getZoom();
  if (z < 2.6) return { zoom: z };
  const b = map.getBounds();
  return { zoom: z, west: b.getWest(), east: b.getEast(), south: Math.max(-80, b.getSouth()), north: Math.min(80, b.getNorth()) };
}
// Linhas de propagação das ondas para a vista atual (com cache, como o vento).
let waveKey = '';
function updateWaveLines() {
  if (!state.on.has('ondulacao') || !state.waves) return;
  const v = viewForArrows();
  const key = `${v.zoom.toFixed(2)}|${v.west?.toFixed(2)}|${v.south?.toFixed(2)}|${state.waves.meta.valid}`;
  if (key === waveKey) return;
  waveKey = key;
  const g = state.waves;
  setWaveLines(map, streamlines({ wind: (la, lo) => g.propagation(la, lo) }, v, { sepPx: 24, scale: 1, minSpeed: 0.2 }));
}

/** «Evento» de ondulação num ponto do mar, a partir da grelha da NOAA (para o painel «Porquê aqui?»). */
function waveEventAt(lat, lon) {
  const s = state.waves?.sampleAt(lat, lon);
  if (!s) return null;
  const ev = {
    id: `wg-${lat.toFixed(2)}_${lon.toFixed(2)}`, cat: 'ondulacao', lat, lon,
    title: `Ondulação de ${s.h.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} m — ${oceanName(lat, lon)}`,
    time: Date.parse(state.waves.meta.valid), mag: s.h, source: 'NOAA GFS-Wave (WaveWatch III)',
    extra: { dir: s.dir, period: s.t },
  };
  state.byId.set(ev.id, ev);
  return ev;
}

// Setas ou linhas de corrente para a vista atual; só recalcula quando a vista, o modo ou os dados mudam.
let windKey = '';
function updateWindArrows() {
  const mode = state.ctxMode.vento;
  if (!state.ctx.vento || !state.meteo || mode === 'anim') return;
  const v = viewForArrows();
  const key = `${mode}|${v.zoom.toFixed(2)}|${v.west?.toFixed(2)}|${v.south?.toFixed(2)}|${state.meteo.meta?.valid}`;
  if (key === windKey) return;
  windKey = key;
  if (mode === 'setas') setWindArrows(map, windArrows(state.meteo, v));
  else setStreamlines(map, streamlines(state.meteo, v));
}

const ctxLoaders = {
  async vento() {
    await ensureMeteo();
    setFieldGrid(state.meteo);
    refreshWindField(map);
    particles.setGrid(state.meteo);
    windKey = '';
    updateWindArrows();
  },
  async chuva() {
    // agora: satélite ou radar (animações próprias); a grelha do GFS serve a «Previsão» e as explicações
    await ensureMeteo().catch(() => null);
    syncMeteoLayers();
  },
  async pressao() {
    await ensureMeteo();
    syncMeteoLayers();
  },
  async temp() {
    const { grid } = await ensureMeteo();
    if (!grid.t) throw new Error('Temperatura do ar indisponível de momento');
    syncMeteoLayers();
  },
  async fundo() {}, // só mosaicos (EMODnet): nada para carregar
  async nuvens() {
    // o satélite é uma animação (cloudSat); a grelha do GFS serve a nebulosidade no modo «Previsão»
    await ensureMeteo().catch(() => null);
    syncMeteoLayers();
  },
  async sst() {
    const marine = await loadWaves(state.static.grid.ocean); // temperatura do mar nos pontos da Open-Meteo
    const pts = marine.filter((e) => e.extra?.sst != null).map((e) => ({ lat: e.lat, lon: e.lon, sst: e.extra.sst }));
    if (!pts.length) throw new Error('Temperatura do mar indisponível de momento');
    setIsotherm(map, buildIsotherm(pts, 26.5));
  },
};

/** Isóbaras e centros de pressão de uma grelha (a hora atual ou uma hora da previsão). */
function drawPressure(grid, samples = null) {
    const built = samples ? buildPressure(samples) : buildPressureFromGrid(grid);
    const centers = built.centers.map((c) => ({
      id: `pc-${c.lat}_${c.lon}`, cat: 'pressao', lat: c.lat, lon: c.lon, mag: c.value, time: Date.now(),
      title: c.kind === 'alta' ? `Anticiclone · ${Math.round(c.value)} hPa` : `Depressão · ${Math.round(c.value)} hPa`,
      source: grid.meta.coarse ? 'Open-Meteo (modelos meteorológicos)' : `NOAA GFS · ${grid.meta.valid?.slice(11, 16)} UTC`, extra: { kind: c.kind },
    }));
    centers.forEach((e) => state.byId.set(e.id, e));
    setPressureData(map, built, centers);
}

/**
 * Desenha as camadas do GFS com a grelha que está a ser mostrada (a hora atual ou uma hora da previsão).
 * Cada camada guarda a grelha com que foi desenhada: se for ligada depois de a hora mudar, é redesenhada.
 */
const drawnGrid = {};
function syncMeteoLayers() {
  const g = state.meteo;
  if (!g) return;
  const draw = {
    pressao: () => drawPressure(g, g.meta.coarse ? meteoSamples : null),
    temp: () => { if (g.t) { setTempGrid(g); setTemperature(map, buildIsotherms(g)); } },
    nuvens: () => { setCloudGrid(g); refreshCloudField(map); },
    chuva: () => { setRainGrid(g); refreshRainField(map); },
  };
  for (const [k, fn] of Object.entries(draw)) {
    if (state.ctx[k] && drawnGrid[k] !== g) { drawnGrid[k] = g; fn(); }
  }
}

// ───────────── Previsão animada (NOAA GFS e GFS-Wave, de 6 em 6 h até +72 h) ─────────────
const FORECAST_URL = './data/meteo/previsao/';
const fc = { index: null, cache: { gfs: new Map(), ondas: new Map() }, req: 0, shown: 0, avisado: false };

/** Identifica os dados da NOAA publicados no site: a corrida, a hora «agora» e quantas horas tem a previsão. */
const noaaKey = (idx = fc.index) => (idx ? `${idx.run}_${new Date(idx.frames[0].valid).toISOString().slice(0, 13)}_${idx.frames.length}` : null);

/** O índice da previsão (null se não servir). Dá erro se não houver ligação. */
async function fetchForecastIndex() {
  const idx = await fetchJSON(`${FORECAST_URL}index.json?t=${Math.floor(Date.now() / 300e3)}`, { source: 'NOAA GFS', timeoutMs: 15000 });
  const frames = (idx.frames ?? []).map((f) => ({ ...f, valid: Date.parse(f.valid) })).filter((f) => Number.isFinite(f.valid));
  return frames.length < 2 || Date.now() - frames[0].valid > 30 * 3600e3 ? null : { ...idx, frames };
}
function setForecastIndex(idx) {
  fc.index = idx;
  fc.cache = { gfs: new Map(), ondas: new Map() };
  timeline.setForecastFrames(idx.frames.map(({ valid, fh }) => ({ valid, fh })));
}

async function loadForecastIndex() {
  try {
    const idx = await fetchForecastIndex();
    if (!idx || fc.index) return;
    setForecastIndex(idx);
    render();
  } catch { /* sem previsão: fica só a hora atual */ }
}

/** Trocar os dados a meio de uma animação, de uma captura ou da exportação de uma história daria imagens misturadas. */
const mapInUse = () => timeline.playing || exporting || !$('capture-ui').hidden;

/**
 * Se o site já tem outra corrida da NOAA (ou outra hora «agora»), troca o vento, a pressão, a temperatura, a chuva prevista
 * e as ondas sem mudar a vista; na «Previsão» fica na hora mais próxima da que se estava a ver. false = tentar outra vez daqui a pouco.
 */
async function refreshNoaa() {
  const idx = await fetchForecastIndex();
  if (!idx || noaaKey(idx) === noaaKey() || (fc.index && idx.run < fc.index.run)) return true;
  const key = noaaKey(idx), now = idx.frames[0].valid;
  const wantMeteo = !!meteoPromise, wantWaves = !!state.wavesNow && !!idx.frames[0].ondas; // só o que já está em uso
  const [gfs, waves] = await Promise.all([
    wantMeteo ? loadGFS(undefined, undefined, key) : null,
    wantWaves ? loadWaveGrid(undefined, undefined, key) : null,
  ]);
  const current = (g) => g && Date.parse(g.meta.valid) === now && g.meta.run === idx.run;
  if ((wantMeteo && !current(gfs)) || (wantWaves && !current(waves)) || mapInUse()) return false;
  fc.req++; // um pedido da corrida anterior que chegue agora já não conta
  setForecastIndex(idx);
  if (gfs) { meteoPromise = Promise.resolve({ grid: gfs, samples: null }); meteoSamples = null; }
  if (waves) state.wavesNow = waves;
  const ahead = timeline.mode === 'forecast' && timeline.frame > 0;
  if (gfs && !(ahead && forecastMeteo())) applyMeteoGrid(gfs);
  if (waves && !(ahead && forecastWaves())) applyWaveGrid(waves);
  if (timeline.mode === 'forecast') await timeline.emitForecast();
  else fc.shown = 0;
  render();
  if (state.on.has('ondulacao') && !state.wavesNow) loaders.ondulacao(true); // estava com o recurso da Open-Meteo
  loaders.et(true); // as tempestades extratropicais vêm da mesma corrida
  return true;
}

const forecastMeteo = () => ['pressao', 'vento', 'nuvens', 'temp', 'chuva'].some((k) => state.ctx[k]) && !state.meteo?.meta?.coarse;
const forecastWaves = () => state.on.has('ondulacao') && !!state.wavesNow;

/**
 * De onde vem a chuva que está no mapa: 'sat' | 'radar' | 'modelo' (null se a camada está desligada).
 * O satélite e o radar só veem a chuva que já caiu: na «Previsão» entra a do modelo, à hora mostrada.
 * O radar é mesmo «agora», por isso só dá lugar ao modelo quando se avança para uma hora futura.
 */
function rainSource() {
  if (!state.ctx.chuva) return null;
  const m = state.ctxMode.chuva;
  if (timeline.mode !== 'forecast' || !state.meteo?.rainGrid) return m;
  return m === 'radar' && !fc.shown ? m : 'modelo';
}
function syncRain() {
  const src = rainSource();
  if (src === 'radar' && !radar.wanted) {
    radar.start().catch((e) => { toast(`⚠️ ${e.message}`); state.ctxMode.chuva = 'sat'; render(); });
  }
  if (src !== 'radar' && radar.wanted) radar.stop();
  if (src === 'sat' && !state.rainSatDaily && !satRain.wanted) {
    satRain.start().catch(() => { state.rainSatDaily = true; render(); });
  }
  if (src !== 'sat' && satRain.wanted) satRain.stop();
  map.setLayoutProperty('rain-sat', 'visibility', src === 'sat' && state.rainSatDaily ? 'visible' : 'none');
  map.setLayoutProperty('rain-field', 'visibility', src === 'modelo' ? 'visible' : 'none');
  // na «Previsão» o primeiro botão passa a «Modelo»; fica aceso o que está mesmo no mapa
  const [bSat, bRadar] = ['sat', 'radar'].map((k) => $('sub-chuva').querySelector(`[data-mode="${k}"]`));
  bSat.textContent = timeline.mode === 'forecast' && state.meteo?.rainGrid ? 'Modelo' : 'Satélite';
  bSat.classList.toggle('on', src === 'sat' || src === 'modelo');
  bRadar.classList.toggle('on', src === 'radar');
}

function frameData(kind, i) {
  const file = fc.index?.frames[i]?.[kind];
  if (!file) return Promise.resolve(null);
  if (!fc.cache[kind].has(i)) fc.cache[kind].set(i, (kind === 'gfs' ? loadGFS : loadWaveGrid)(`${FORECAST_URL}${file}`, undefined, noaaKey()));
  return fc.cache[kind].get(i);
}

function applyMeteoGrid(grid) {
  state.meteo = grid;
  setFieldGrid(grid);
  refreshWindField(map);
  particles?.setGrid(grid);
  windKey = '';
  updateWindArrows();
  syncMeteoLayers();
}

function applyWaveGrid(g) {
  state.waves = g;
  setWaveFieldGrid(g);
  refreshWaveField(map);
  waveKey = '';
  updateWaveLines();
}

/** Mostra a hora i da previsão (0 ou null: a hora atual). Pedidos antigos que cheguem tarde são ignorados. */
async function showForecastFrame(i) {
  if (!fc.index) return;
  const req = ++fc.req;
  const target = i ?? 0;
  const wantMeteo = forecastMeteo(), wantWaves = forecastWaves();
  const [grid, waves] = await Promise.all([
    wantMeteo ? (target === 0 ? ensureMeteo().then((m) => m.grid) : frameData('gfs', target)) : null,
    wantWaves ? (target === 0 ? state.wavesNow : frameData('ondas', target)) : null,
  ]);
  if (req !== fc.req) return;
  if (grid && grid !== state.meteo) applyMeteoGrid(grid);
  if (waves && waves !== state.waves) applyWaveGrid(waves);
  fc.shown = target;
  renderStorms();
  syncRain();
  drawLegend();
  // a hora seguinte começa já a descarregar, para a animação não parar
  const next = target + 1;
  if (next < fc.index.frames.length) {
    if (wantMeteo) frameData('gfs', next);
    if (wantWaves) frameData('ondas', next);
  }
}

/** Ao ligar a pressão, o vento ou as ondas, a linha do tempo passa à previsão (se estiver «ao vivo»). */
function afterForecastLayer() {
  if (timeline.mode === 'forecast') return showForecastFrame(timeline.frame);
  if (!fc.index || !(forecastMeteo() || forecastWaves()) || !timeline.isLive || timeline.playing) return;
  timeline.setForecast();
  if (!fc.avisado) {
    fc.avisado = true;
    toast('⏩ Previsão da NOAA: carrega no ▶ para ver as próximas 72 horas. Para voltar aos sismos e aos outros fenómenos, escolhe 24 h, 7 dias ou 30 dias.', 9000);
  }
}
function toggleContext(name) {
  touched = true;
  const p = setContext(name, !state.ctx[name]);
  if (state.ctx[name] && ['pressao', 'vento', 'temp'].includes(name)) p.then(() => afterForecastLayer());
  // as nuvens e a chuva não mudam a linha do tempo (o satélite é «agora»); se já estiver na previsão, mostram a hora prevista
  if (state.ctx[name] && ['nuvens', 'chuva'].includes(name) && timeline.mode === 'forecast') p.then(() => showForecastFrame(timeline.frame));
  return p;
}
function setContext(name, on, mode) {
  state.ctx[name] = on;
  if (mode) state.ctxMode[name] = mode;
  if (on) stopSpin?.();
  if (state.ctx[name] && !ctxLoaded.has(name)) {
    const btn = $(`toggle-${name}`);
    btn.classList.add('loading');
    ctxLoaded.set(name, ctxLoaders[name]()
      .then(() => render())
      .then(() => { if (timeline.mode === 'forecast' && timeline.frame > 0) return showForecastFrame(timeline.frame); })
      .catch((err) => {
        console.warn(err);
        ctxLoaded.delete(name);
        state.ctx[name] = false;
        toast(`⚠️ ${err.message}. Tenta outra vez daqui a pouco.`);
        render();
      })
      .finally(() => btn.classList.remove('loading')));
  }
  render();
  return ctxLoaded.get(name) ?? Promise.resolve();
}

// ───────────── Ligações partilháveis (#...) ─────────────
function currentHash() {
  return buildHash({
      story: player?.active ? player.story.id : null,
      step: player?.i ?? 0,
      eventId: state.selected?.cat ? state.selected.id : null,
      center: map.getCenter(), zoom: map.getZoom(),
      layers: [...state.on],
      ctx: Object.keys(state.ctx).filter((k) => state.ctx[k]).map((k) => (state.ctxMode[k] && state.ctxMode[k] !== DEFAULT_MODE[k] ? `${k}:${state.ctxMode[k]}` : k)),
      plates: state.plates && !state.platesAuto,
      range: timeline.range,
      windFill: state.ctx.vento && state.windFill,
      tempLines: state.ctx.temp && !state.tempFill,
      waveFill: state.on.has('ondulacao') && state.waveFill,
  });
}

function syncHash() {
  clearTimeout(syncHash.t);
  syncHash.t = setTimeout(() => {
    if (!hashReady || !map || !touched) return;
    writeHash(currentHash());
  }, 250);
}

/** Partilha (telemóvel: folha de partilha do sistema) ou copia o link. Tem de correr dentro do toque. */
function shareLink(title) {
  const url = location.href;
  const mobile = window.matchMedia?.('(pointer: coarse)').matches;
  if (mobile && navigator.share) {
    navigator.share({ title: title || 'Pulso da Terra', url }).catch((e) => {
      if (e?.name !== 'AbortError') copyLink(url).then((ok) => toast(ok ? '🔗 Link copiado.' : 'Não foi possível partilhar o link.'));
    });
    return;
  }
  copyLink(url).then((ok) => toast(ok ? '🔗 Link copiado: quem o abrir vê exatamente isto.' : 'Não foi possível copiar o link.'));
}

async function openEventById(id) {
  if (id.startsWith('gvp-')) {
    const vnum = +id.slice(4);
    const row = state.static.volcanoes.rows.find((r) => r[8] === vnum);
    if (row) select(volcanoFromFeature({ properties: { name: row[0], country: row[1], vnum }, geometry: { coordinates: [row[3], row[2]] } }));
    return;
  }
  if (id.startsWith('wg-')) {
    await ensureLoaded('ondulacao');
    const [la, lo] = id.slice(3).split('_').map(Number);
    if (!state.on.has('ondulacao')) { state.on.add('ondulacao'); render(); }
    const ev = waveEventAt(la, lo);
    if (ev) select(ev);
    return;
  }
  const waitFor = {
    'us-': () => bootLoads.sismo, 'eo-': () => bootLoads.eonet, 'gd-': () => bootLoads.gdacs, 'et-': () => bootLoads.et,
    'ht-': () => ensureLoaded('calor'), 'aq-': () => ensureLoaded('ar'), 'wv-': () => ensureLoaded('ondulacao'),
    'pc-': () => setContext('pressao', true),
  };
  const key = Object.keys(waitFor).find((k) => id.startsWith(k));
  if (key) await waitFor[key]();
  const ev = state.byId.get(id);
  if (ev) {
    if (CAT_ORDER.includes(ev.cat) && !state.on.has(ev.cat)) { state.on.add(ev.cat); render(); }
    select(ev);
  } else toast('Este evento já não está nos dados recentes (os sismos ficam disponíveis durante 30 dias).', 6000);
}

async function applyInitialHash() {
  const h = readHash();
  if (location.hash.length > 1) touched = true;
  if (h.historia && player.start(h.historia, h.passo)) { hashReady = true; return; }
  if (h.l) {
    state.on = new Set(h.l.filter((c) => CAT_ORDER.includes(c)));
    state.on.forEach((c) => ensureLoaded(c));
  }
  if (h.p) state.plates = true;
  if (h.t) timeline.setRange(h.t);
  if (h.vm) state.windFill = true;
  if (h.ti) state.tempFill = false;
  if (h.om) state.waveFill = true;
  for (const item of h.c ?? []) {
    const [c, mode] = item.split(':');
    if (c in state.ctx) setContext(c, true, mode && ['linhas', 'anim', 'setas', 'sat', 'radar', 'temp', 'anom'].includes(mode) ? mode : undefined);
  }
  if (h.m) { stopSpin?.(); map.jumpTo({ center: [h.m.lon, h.m.lat], zoom: h.m.zoom }); }
  render();
  if (h.e) await openEventById(h.e);
  hashReady = true;
  syncHash();
}

// ───────────── Histórias guiadas ─────────────
/** opts.frame (exportação para a isoline): salta sem animação, centra o passo na moldura e põe o vento em linhas. */
function applyStoryStep(story, step, opts = {}) {
  touched = true;
  stopSpin?.();
  if (!$('panel').hidden) closePanel();
  state.on = new Set(step.layers ?? DEFAULT_ON);
  state.on.forEach((c) => ensureLoaded(c));
  state.plates = !!step.plates;
  state.platesAuto = false;
  for (const name of Object.keys(state.ctx)) {
    const spec = step.ctx?.[name];
    const want = !!spec;
    let mode = typeof spec === 'string' ? spec : DEFAULT_MODE[name];
    if (opts.frame && name === 'vento' && mode === 'anim') mode = 'linhas'; // partículas não se leem numa imagem parada
    if (want !== state.ctx[name] || (want && mode && mode !== state.ctxMode[name])) setContext(name, want, mode);
  }
  if (step.range && timeline.range !== step.range) timeline.setRange(step.range);
  let center = step.view.center;
  if (step.focus === 'tempestade') {
    const latest = state.events.tempestade.filter((e) => !isExtratropical(e)).map((e) => e.track?.at(-1)).filter(Boolean).sort((a, b) => b.time - a.time)[0];
    if (latest) center = [latest.lon, latest.lat];
  }
  if (opts.frame) {
    // A moldura é mais pequena do que o ecrã: afasta o zoom na mesma proporção e põe o centro do passo no centro dela
    const fr = opts.frame.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2;
    const side = Math.min(fr.width, fr.height);
    // vistas do globo inteiro: o globo enche cerca de 90 % da figura (raio do globo ≈ 512·2^z / 2π píxeis)
    const fill = Math.log2((0.45 * side * 2 * Math.PI) / 512);
    map.jumpTo({
      center, zoom: Math.max(step.view.zoom - Math.log2(Math.min(W, H) / side), fill), pitch: step.view.pitch ?? 0, bearing: 0,
      padding: { left: Math.max(0, 2 * cx - W), right: Math.max(0, W - 2 * cx), top: Math.max(0, 2 * cy - H), bottom: Math.max(0, H - 2 * cy) },
    });
    render();
    return;
  }
  const small = window.innerWidth < 760;
  map.flyTo({
    center, zoom: step.view.zoom - (small ? 0.6 : 0), pitch: step.view.pitch ?? 0, bearing: 0, duration: 2400, essential: true,
    padding: small ? { bottom: window.innerHeight * 0.35 } : { bottom: 230, left: 260 },
  });
  render();
  syncHash();
}

// ───────────── Exportar uma história inteira para a isoline.earth ─────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera que os dados e os mosaicos do passo estejam carregados (no máximo ~20 s). */
async function settle(maxMs = 20000) {
  const t0 = Date.now();
  await sleep(300);
  const pend = [...state.on].map((c) => ensureLoaded(c))
    .concat(Object.keys(state.ctx).filter((k) => state.ctx[k]).map((k) => ctxLoaded.get(k)).filter(Boolean));
  await Promise.race([Promise.allSettled(pend), sleep(maxMs)]);
  render();
  while (Date.now() - t0 < maxMs) {
    const busy = [...state.on].some((c) => state.status[c] === 'loading');
    if (!busy && map.loaded() && map.areTilesLoaded()) break;
    await sleep(250);
  }
  await new Promise((r) => { map.once('idle', r); map.triggerRepaint(); setTimeout(r, 4000); });
  await sleep(500);
}

let exporting = false;
/** Um mapa por passo (os passos `isoline: false` são só para a aula), em 1:1, com a ficha da isoline. */
async function exportStoryIsoline() {
  if (exporting || !player.active) return;
  exporting = true;
  const story = player.story, back = player.i;
  if (timeline.mode === 'forecast') timeline.setRange(timeline.lastRange); // as histórias são «agora»
  const passos = story.steps.map((st, i) => ({ st, i })).filter(({ st }) => st.isoline !== false);
  const lote = `${story.id}.${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`;
  stopSpin?.();
  capture.enter({ isoline: true, format: '1:1' });
  let feitas = 0;
  try {
    for (const [k, { st, i }] of passos.entries()) {
      toast(`📤 A preparar o mapa ${k + 1} de ${passos.length}: ${st.title}…`, 30000);
      player.i = i;
      applyStoryStep(story, st, { frame: capture.frame });
      await settle();
      const opts = legendOpts();
      const sub = descreverDados({
        on: [...opts.on], ctx: opts.ctx, mode: opts.mode, plates: opts.plates, rangeLabel: RANGE_LABEL[timeline.range],
        meteoValid: state.meteo?.meta?.valid ? Date.parse(state.meteo.meta.valid) : null, waveGrid: !!state.waves,
        waveValid: state.waves ? Date.parse(state.waves.meta.valid) : null, extratropical: showsExtratropical(),
      });
      const titulo = st.isolineTitle ?? st.title;
      const fig = await capture.figure({ title: titulo, sub, defaults: { title: titulo, sub }, lote, exportCount: passos.length });
      capture.save(fig);
      feitas++;
      await sleep(500);
    }
    toast(`📤 ${feitas} mapas guardados nas transferências. No Mac: python3 tools/isoline.py preparar`, 12000);
  } catch (err) {
    console.error(err);
    toast(`⚠️ A exportação parou no mapa ${feitas + 1}: ${err.message}`, 9000);
  } finally {
    capture.exit();
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    exporting = false;
    player.go(back);
  }
}

// ───────────── Desenho ─────────────
const NOW_CATS = new Set(['calor', 'ar', 'ondulacao']);
/** Na «Previsão», as tempestades extratropicais andam com a hora mostrada, como as isóbaras. */
function stormTime() {
  const t = timeline.mode === 'forecast' ? +new Date(fc.index?.frames[fc.shown]?.valid ?? NaN) : NaN; // `valid` já vem em milissegundos
  return t > state.cursor ? t : state.cursor;
}

function visibleEvents(cat) {
  const evs = state.events[cat];
  if (NOW_CATS.has(cat)) return evs;
  if (cat === 'tempestade') {
    const tropicalOnly = player?.active && player.story.id === 'ciclones'; // a história explica só os tropicais
    return withoutTropical(evs).filter((e) => inWindow(e, state.start, stormTime()) && !(tropicalOnly && isExtratropical(e)));
  }
  return evs.filter((e) => inWindow(e, state.start, state.cursor));
}

function counts() {
  const out = {};
  for (const c of CAT_ORDER) {
    if (state.status[c] !== 'ok') continue;
    if (c === 'ondulacao' && state.waves) continue; // campo contínuo: sem contagem
    const v = visibleEvents(c);
    out[c] = c === 'calor' ? v.filter((e) => e.extra?.wave).length : v.length;
  }
  return out;
}

function refreshSidebar() {
  updateSidebar($('layer-list'), { on: state.on, counts: counts(), status: state.status });
}

function legendOpts() {
  return {
    on: state.on, plates: state.plates, ctx: state.ctx, mode: state.ctxMode, meteo: state.meteo?.meta,
    rainTime: state.rainTime, rainDaily: state.rainSatDaily, rainModel: rainSource() === 'modelo', windFill: state.windFill,
    cloudMode: timeline.mode === 'forecast' ? 'modelo' : 'sat', cloudTime: state.cloudTime,
    waveFill: state.waveFill, waveGrid: !!state.waves, tempFill: state.tempFill,
  };
}

function drawLegend() {
  renderLegend($('legend'), legendOpts());
}

// ───────────── isoline.earth: a ficha que vai dentro das figuras exportadas ─────────────
function isolineSources() {
  return fontesFor({
    on: state.on, plates: state.plates, ctx: state.ctx, mode: state.ctxMode, meteoCoarse: !!state.meteo?.meta?.coarse,
    waveGrid: !!state.waves, hist: state.hist?.length > 0, forecast: timeline.mode === 'forecast', rainModel: rainSource() === 'modelo',
    extratropical: showsExtratropical(),
  });
}
const showsExtratropical = () => state.on.has('tempestade') && visibleEvents('tempestade').some(isExtratropical);

const RANGE_LABEL = { '24h': 'últimas 24 horas', '7d': 'últimos 7 dias', '30d': 'últimos 30 dias' };

/** extra (exportação de uma história): lote, exportCount */
function isolineFicha({ title, sub, defaults, lote = null, exportCount = null }) {
  const center = map.getCenter(), zoom = map.getZoom();
  const city = nearestCity(center.lat, center.lng, state.static.cities, 150);
  const area = areaLabel({ center, zoom, city: city?.name, ocean: oceanName(center.lat, center.lng) });
  const ev = state.selected?.cat ? state.selected : null;
  const kind = player.active ? 'historia' : ev ? 'evento' : 'mapa';
  const counts = {};
  for (const c of state.on) if (state.status[c] === 'ok') counts[c] = visibleEvents(c).length;
  return buildFicha({
    title, sub, defaults, kind, lote, exportCount,
    story: player.active ? player.story : null, stepIndex: player.i, stepCount: player.story?.steps.length, step: player.active ? player.story.steps[player.i] : null,
    ev, catName: ev ? CATS[ev.cat].nome : null, catIcon: ev ? CATS[ev.cat].icon : null,
    explanation: ev && state.explanation?.ev === ev ? state.explanation.ex : null,
    on: [...state.on], extratropical: showsExtratropical(), plates: state.plates, ctx: { ...state.ctx }, mode: { ...state.ctxMode }, windFill: state.windFill, waveFill: state.waveFill,
    forecast: timeline.mode === 'forecast', cloudTime: state.cloudTime, rainModel: rainSource() === 'modelo',
    meteoValid: state.meteo?.meta?.valid ? Date.parse(state.meteo.meta.valid) : null, meteoCoarse: !!state.meteo?.meta?.coarse,
    waveGrid: !!state.waves, waveValid: state.waves ? Date.parse(state.waves.meta.valid) : null,
    rainTime: state.rainTime, hist: state.hist?.length > 0,
    center, zoom, area, rangeLabel: RANGE_LABEL[timeline.range], counts,
    link: `${PUBLIC_URL}${currentHash()}`,
  });
}

/** Tempestades e alertas no mapa: o que também anda com as horas da previsão. */
function renderStorms() {
  const t = stormTime(), list = visibleEvents('tempestade');
  setCategoryData(map, 'tempestade', list, t);
  storms.update(list, t, state.on.has('tempestade'));
  setAlerts(map, [...state.on].flatMap((c) => significant({ [c]: c === 'tempestade' ? list : visibleEvents(c) }, c === 'tempestade' ? t : state.cursor)));
}

function render() {
  if (!map) return;
  for (const c of CAT_ORDER) {
    setVisible(map, c, state.on.has(c));
    if (c !== 'tempestade') setCategoryData(map, c, visibleEvents(c), state.cursor);
  }
  renderStorms();
  pulses.update(visibleEvents('sismo'), state.cursor, state.on.has('sismo'));
  setFireDays(map, state.cursor);
  timeline.setForecastAvailable(!!fc.index && (forecastMeteo() || forecastWaves()));
  setPlatesVisible(map, state.plates);
  $('toggle-plates').classList.toggle('on', state.plates);
  $('toggle-plates').setAttribute('aria-pressed', state.plates);
  for (const name of Object.keys(state.ctx)) {
    const on = state.ctx[name], mode = state.ctxMode[name];
    setContextVisible(map, name, on, mode ?? '_');
    $(`toggle-${name}`).classList.toggle('on', on);
    $(`toggle-${name}`).setAttribute('aria-pressed', on);
    const sub = $(`sub-${name}`);
    if (sub) {
      sub.hidden = !on;
      sub.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    }
  }
  // força do vento: cor das linhas (por omissão) ou mancha de cor (opção); no modo «Setas» a cor está nas setas
  const fill = state.ctx.vento && state.windFill && state.ctxMode.vento !== 'setas';
  setWindFill(map, fill);
  particles?.setColored(!state.windFill);
  $('opt-vento').hidden = !state.ctx.vento || state.ctxMode.vento === 'setas';
  $('vento-mancha').checked = state.windFill;
  syncMeteoLayers();
  setTempFill(map, state.ctx.temp, state.tempFill);
  $('opt-temp').hidden = !state.ctx.temp;
  $('temp-mancha').checked = state.tempFill;
  // altura das ondas: cor do tracejado (por omissão) ou mancha de cor (opção); só com a grelha da NOAA
  const waveGridOn = state.on.has('ondulacao') && !!state.waves;
  setWaveFill(map, waveGridOn && state.waveFill);
  const optOndas = $('opt-ondas'); // aparece no menu depois do primeiro desenho do mapa
  if (optOndas) {
    optOndas.hidden = !waveGridOn;
    $('ondas-mancha').checked = state.waveFill;
  }
  updateWaveLines();
  const wantParticles = state.ctx.vento && state.ctxMode.vento === 'anim' && !!state.meteo;
  if (wantParticles && !particles.on) { particles.setGrid(state.meteo); particles.start(); }
  if (!wantParticles && particles.on) particles.stop();
  updateWindArrows();
  syncRain();
  // nuvens: satélite («agora», animação das últimas 24 h) ou nebulosidade do GFS (modo «Previsão»)
  const fcMode = timeline.mode === 'forecast';
  const wantCloudSat = state.ctx.nuvens && !fcMode;
  if (wantCloudSat && !cloudSat.wanted) cloudSat.start().catch((e) => toast(`⚠️ ${e.message}`));
  if (!wantCloudSat && cloudSat.wanted) cloudSat.stop();
  map.setLayoutProperty('cloud-field', 'visibility', state.ctx.nuvens && fcMode && state.meteo?.c ? 'visible' : 'none');
  // Com a chuva ligada, o fundo fica mais escuro e menos saturado para os tons frios se destacarem.
  map.setPaintProperty('bluemarble', 'raster-brightness-max', state.ctx.chuva ? 0.45 : 0.62);
  map.setPaintProperty('bluemarble', 'raster-saturation', state.ctx.chuva ? -0.4 : -0.12);
  refreshSidebar();
  drawLegend();
  timeline.setTimes([...state.events.sismo, ...state.events.tempestade, ...state.events.vulcao].map((e) => e.time));
  syncHash();
}

// ───────────── Seleção e painel ─────────────
function openPanel(html) {
  $('panel-body').innerHTML = html;
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  document.body.classList.add('panel-open');
}

function closePanel() {
  $('panel').hidden = true;
  document.body.classList.remove('panel-open');
  state.selected = null;
  setSelection(map, null);
  setFeltRings(map, null);
  setArea(map, null);
  setNearCircle(map, null);
  setHistory(map, null);
  if (state.platesAuto) { state.plates = false; state.platesAuto = false; render(); }
  hideTerm();
  syncHash();
}

function ctxFor(now) {
  return { plates: state.static.plates, volcanoes: state.static.volcanoes, quakes: state.events.sismo, now, meteo: state.meteo, cities: state.static.cities };
}

async function select(ev, { fly = true } = {}) {
  if (!ev) return;
  touched = true;
  stopSpin?.();
  state.selected = ev;
  setSelection(map, ev);
  setArea(map, null);
  setNearCircle(map, null);
  setHistory(map, null);
  state.hist = [];
  let ex = explain(ev, ctxFor(null));
  state.explanation = { ev, ex };
  openPanel(renderEventPanel(ev, ex));
  syncHash();
  if (ex.showPlates && !state.plates) { state.plates = true; state.platesAuto = true; render(); }
  if (ev.cat === 'sismo' && state.ringsOn) setFeltRings(map, ev); else setFeltRings(map, null);
  if (ev.extra?.polygon) setArea(map, ev.extra.polygon, CATS[ev.cat].color);
  if (fly) {
    const z = Math.max(map.getZoom(), ev.cat === 'sismo' ? 3.6 : 3.2);
    const pad = window.innerWidth > 760 ? { right: 440, left: 240, top: 60, bottom: 90 } : { bottom: window.innerHeight * 0.5 };
    map.flyTo({ center: [ev.lon, ev.lat], zoom: Math.min(z, 5.5), padding: pad, speed: 1.2 });
  }
  if (ev.cat === 'sismo') {
    if ($('hist-box')) $('hist-box').innerHTML = historyHTML(ev, undefined);
    loadQuakeHistory(ev.lat, ev.lon)
      .then((h) => {
        if (state.selected !== ev) return;
        const s = summarizeHistory(ev, h);
        state.hist = s.largest;
        if ($('hist-box')) $('hist-box').innerHTML = historyHTML(ev, s, h.radiusKm);
        setHistory(map, s.largest);
      })
      .catch(() => { if (state.selected === ev && $('hist-box')) $('hist-box').innerHTML = historyHTML(ev, null); });
  }
  // Dados "agora no local" + área GDACS
  const box = () => $('now-box');
  if (box()) box().innerHTML = nowHTML(null);
  const now = await loadPointNow(ev.lat, ev.lon).catch(() => null);
  if (state.selected !== ev) return;
  if (['tempestade', 'incendio', 'cheia'].includes(ev.cat) && now) {
    ex = explain(ev, ctxFor(now));
    state.explanation = { ev, ex };
    const scroll = $('panel').scrollTop;
    openPanel(renderEventPanel(ev, ex));
    $('panel').scrollTop = scroll;
  }
  if (box()) box().innerHTML = nowHTML(now);
  if (ev.extra?.geometryUrl && (ev.cat === 'seca' || ev.cat === 'cheia')) {
    fetchJSON(ev.extra.geometryUrl, { source: 'GDACS', ttlMs: 3600e3 })
      .then((gj) => { if (state.selected === ev) setArea(map, gj, CATS[ev.cat].color); })
      .catch(() => {});
  }
}

function volcanoFromFeature(f) {
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  return {
    id: `gvp-${p.vnum}`, cat: 'vulcao', title: `${p.name} (${p.country})`, lat, lon,
    time: NaN, source: 'Smithsonian GVP', url: `https://volcano.si.edu/volcano.cfm?vn=${p.vnum}`, extra: { vnum: p.vnum },
  };
}

// ───────────── Perto de mim ─────────────
async function nearMe(preset) {
  stopSpin?.();
  let pos = preset;
  if (!pos) {
    openPanel(`<div class="p-kicker"><span class="big">📍</span>Perto de mim</div><h2 class="p-title">A procurar a tua localização…</h2><div class="loading-line"></div>`);
    pos = await locate();
    if (!pos) {
      openPanel(presetChooserHTML('Não foi possível obter a tua localização (permissão recusada ou indisponível). Escolhe um destes locais:'));
      return;
    }
  }
  const { lat, lon } = pos;
  state.selected = { id: 'near', lat, lon };
  setSelection(map, null);
  setFeltRings(map, null);
  setNearCircle(map, lat, lon, NEAR_KM);
  const city = pos.name ? { name: pos.name } : nearestCity(lat, lon, state.static.cities, 400);
  const place = city ? `Perto de ${city.name}` : `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
  const pt = inPortugal(lat, lon);
  const quakes = state.events.sismo.filter((q) => haversineKm(lat, lon, q.lat, q.lon) <= NEAR_KM).sort((a, b) => b.time - a.time);
  const others = CAT_ORDER.filter((c) => !['sismo', 'calor', 'ar', 'ondulacao'].includes(c))
    .flatMap((c) => visibleEvents(c))
    .filter((e) => haversineKm(lat, lon, e.lat, e.lon) <= 1500)
    .sort((a, b) => haversineKm(lat, lon, a.lat, a.lon) - haversineKm(lat, lon, b.lat, b.lon));
  let warnings = [];
  let warningsElsewhere = 0;
  if (pt) {
    const all = await loadIpmaWarnings().catch(() => { toast('⚠️ Avisos do IPMA indisponíveis de momento.'); return []; });
    warnings = all.filter((w) => haversineKm(lat, lon, w.lat, w.lon) <= 120);
    warningsElsewhere = new Set(all.filter((w) => !warnings.includes(w)).map((w) => w.area)).size;
  }
  openPanel(renderNearPanel({ place, quakes, warnings, warningsElsewhere, inPT: pt, others, radiusKm: NEAR_KM }));
  if (!state.on.has('sismo')) { state.on.add('sismo'); render(); }
  const pad = window.innerWidth > 760 ? { right: 440, left: 240 } : { bottom: window.innerHeight * 0.5 };
  map.flyTo({ center: [lon, lat], zoom: 5.4, padding: pad, speed: 1.2 });
  const now = await loadPointNow(lat, lon).catch(() => null);
  if (state.selected?.id === 'near' && $('now-box')) $('now-box').innerHTML = nowHTML(now, '🌤️ Agora aqui');
}

// ───────────── Alertas de fenómenos significativos ─────────────
const seenAlerts = new SeenAlerts(() => getItem('pulso-alertas-vistos'), (v) => setItem('pulso-alertas-vistos', v));
const currentAlerts = () => significant(state.events, Date.now(), { ahead: true });
let bannerAlert = null;

/** Atualiza o número no 🔔 e mostra o aviso se houver algo que este aparelho ainda não viu. */
function checkAlerts() {
  const novos = seenAlerts.unseen(currentAlerts());
  const n = $('alert-n');
  n.textContent = novos.length;
  n.hidden = !novos.length;
  $('btn-alerts').setAttribute('aria-label', novos.length ? `Alertas: ${novos.length} por ver` : 'Alertas');
  const a = headline(novos);
  if (!a) { bannerAlert = null; $('alerta').hidden = true; return; }
  if (!checkAlerts.ready) return;
  if (bannerAlert?.key === a.key && !$('alerta').hidden) return;
  bannerAlert = a;
  $('alerta').className = `l${a.level}`;
  $('alerta').innerHTML = bannerHTML(a, novos.length - 1);
  $('alerta').hidden = false;
}

function markAlertsSeen(alerts) {
  seenAlerts.mark(alerts);
  bannerAlert = null;
  $('alerta').hidden = true;
  checkAlerts();
}

/** Abre um fenómeno significativo, garantindo que está dentro da janela de tempo do mapa. */
function openAlert(id) {
  const ev = state.byId.get(id);
  if (!ev) return;
  if (timeline.mode === 'forecast' || !timeline.isLive || !inWindow(ev, state.start, state.cursor)) timeline.setRange(inWindow(ev, Date.now() - 7 * DAY, Date.now()) ? '7d' : '30d');
  openEventById(id);
}

async function openAlerts() {
  openDrawer('<h2>🔔 Fenómenos significativos</h2><p class="muted">A juntar os dados…</p><div class="loading-line"></div>');
  await Promise.allSettled([bootLoads.sismo, bootLoads.eonet, bootLoads.gdacs, bootLoads.et]);
  if ($('drawer').hidden) return;
  const alerts = currentAlerts();
  const novos = new Set(seenAlerts.unseen(alerts).map((a) => a.key));
  const falta = ['sismo', 'cheia', 'incendio', 'vulcao', 'seca'].filter((c) => state.status[c] === 'error').map((c) => CATS[c].nome.toLowerCase());
  if (failed.has('eo-')) falta.push('ciclones tropicais');
  if (failed.has('et-')) falta.push('tempestades extratropicais');
  $('drawer-body').innerHTML = alertsHTML(alerts, novos, falta);
  markAlertsSeen(alerts);
}

// ───────────── Hoje no planeta ─────────────
async function openToday() {
  openDrawer('<h2>📰 Hoje no planeta</h2><p class="muted">A juntar os dados das últimas 24 horas…</p><div class="loading-line"></div>');
  await Promise.allSettled([bootLoads.sismo, bootLoads.eonet, bootLoads.gdacs, bootLoads.et, ensureLoaded('calor'), ensureLoaded('ar')]);
  openToday.summary = buildToday(state.events);
  if (!$('drawer').hidden) $('drawer-body').innerHTML = todayHTML(openToday.summary);
}

// ───────────── Gaveta (glossário / sobre) ─────────────
function openDrawer(html) {
  $('drawer-body').innerHTML = html;
  $('drawer').hidden = false;
  wireGlossarySearch($('drawer-body'));
}

const ABOUT = `<div class="about"><h2>ℹ️ Sobre o Pulso da Terra</h2>
<p>Um mapa educativo que junta dados públicos e gratuitos sobre fenómenos naturais em todo o planeta e explica, em linguagem simples, <b>porque acontecem onde acontecem</b>.</p>
<ul>
<li><b>Sismos</b> — USGS (magnitude ≥ 2,5), atualizados a cada 5 minutos; <b>histórico da região</b> a partir do catálogo da USGS desde 1900.</li>
<li><b>Tempestades, vulcões, incêndios, cheias</b> — NASA EONET e GDACS (ONU/Comissão Europeia).</li>
<li><b>Focos de incêndio por satélite</b> — NASA FIRMS (VIIRS NOAA-20), via NASA GIBS.</li>
<li><b>Secas</b> — GDACS / Observatório Global de Secas (Copernicus).</li>
<li><b>Calor e frio</b> — previsões Open-Meteo comparadas com as normais 1991–2020 da NASA POWER (critério simplificado: 3 dias seguidos a ±5 °C do normal).</li>
<li><b>Qualidade do ar</b> — Open-Meteo / Copernicus CAMS (índice europeu EAQI) em 135 cidades.</li>
<li><b>Ondulação</b> — modelo de ondas GFS-Wave / WaveWatch III da NOAA (grelha de 0,5°, domínio público): altura, período e direção; toca no mar para ver o estado do mar nesse ponto.</li>
<li><b>Pressão e vento</b> — modelo GFS da NOAA (grelha global de 1°, domínio público), atualizado de 6 em 6 horas; isóbaras e partículas calculadas pela app.</li>
<li><b>Chuva</b> — satélites NASA GPM IMERG (meia em meia hora, com algumas horas de atraso) e radar RainViewer (uso pessoal e educativo).</li>
<li><b>Temperatura do mar e anomalias</b> — NASA GHRSST MUR (via GIBS) e Open-Meteo Marine (linha dos 26,5 °C).</li>
<li><b>Avisos meteorológicos em Portugal</b> — IPMA.</li>
<li><b>Placas tectónicas</b> — modelo PB2002 (Bird, 2003). <b>Vulcões do Holocénico</b> — Smithsonian Global Volcanism Program.</li>
<li><b>Mapa</b> — NASA Blue Marble; nomes © OpenStreetMap (OpenFreeMap); MapLibre GL.</li>
</ul>
<p>As explicações são geradas por regras geográficas (proximidade a fronteiras de placas, latitude, estação do ano, condições meteorológicas atuais) e são simplificações para fins educativos. Para avisos e decisões de segurança, consulta sempre as autoridades oficiais (Proteção Civil, IPMA).</p>
<p class="muted">${CREDITS}</p></div>`;

// ───────────── Arranque ─────────────
async function boot() {
  window.pulsoBooted = true;
  if (window.innerWidth < 760) $('sidebar').classList.add('collapsed');
  initGlossary();
  renderSidebar($('layer-list'), {
    on: state.on,
    onToggle: (cat) => {
      touched = true;
      if (state.on.has(cat)) state.on.delete(cat);
      else {
        state.on.add(cat);
        const p = ensureLoaded(cat);
        if (cat === 'ondulacao') p.then(() => afterForecastLayer());
      }
      render();
    },
  });
  timeline = new Timeline($('timeline'), ({ start, cursor }) => {
    state.start = start;
    state.cursor = cursor;
    render();
  }, { onForecast: (i) => showForecastFrame(i) });
  const clock = () => { $('live-clock').textContent = new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }); };
  clock(); setInterval(clock, 30e3);

  registerRainProtocols();
  registerWindFieldProtocol();
  registerCloudProtocols();
  registerTempFieldProtocol();
  registerRainFieldProtocol();
  registerWaveFieldProtocol();
  loader('A preparar o globo e as placas tectónicas…');
  try {
    [map, state.static] = await Promise.all([createMap('map'), loadStatic()]);
  } catch (e) {
    console.error(e);
    loader('Não foi possível iniciar o mapa. Verifica a ligação à Internet e recarrega a página.');
    return;
  }
  window.pulsoReady = true;
  loader('A recolher sismos, vulcões, tempestades e incêndios…');
  setTimeout(() => loader(null, true), 9000);
  setupLayers(map, { plates: state.static.plates, volcanoesGJ: volcanoesGeoJSON(state.static.volcanoes) });
  particles = new WindParticles(map);
  const onRainFrame = (t) => { state.rainTime = t; drawLegend(); };
  // O radar é regional: só aparece a partir do zoom 3 (evita pedir imagens de zonas sem radares).
  radar = new RasterLoop(map, { prefix: 'radar', loadFrames: () => radarFrames(6), onFrame: onRainFrame, maxzoom: 7, minzoom: 3, opacity: 1,
    attribution: '<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">Weather data by RainViewer</a>' });
  satRain = new RasterLoop(map, { prefix: 'imerg', loadFrames: () => imergFrames(6), onFrame: onRainFrame, maxzoom: 8, interval: 800, opacity: 1,
    refreshMs: 30 * 60e3, attribution: 'Chuva por satélite: NASA GPM IMERG (GIBS)' });
  cloudSat = new RasterLoop(map, { prefix: 'nuvens', loadFrames: () => cloudFrames(6), onFrame: (t) => { state.cloudTime = t; drawLegend(); },
    maxzoom: 7, interval: 750, opacity: 1, refreshMs: 30 * 60e3, before: 'cloud-field', attribution: 'Nuvens por satélite: © EUMETSAT' });
  map.on('moveend', updateWindArrows);
  map.on('moveend', updateWaveLines);
  storms = new StormMarkers(map, (e) => select(e));
  pulses = new PulseMarkers(map);
  stopSpin = startSpin(map);
  map.on('move', () => { storms.occlude(); pulses.occlude(); });
  render();

  // Interação com o mapa
  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
  map.on('mousemove', INTERACTIVE, (e) => {
    map.getCanvas().style.cursor = 'pointer';
    const f = e.features[0];
    const ev = state.byId.get(f.properties.id);
    let sub = '';
    if (ev?.cat === 'sismo') sub = `M${ev.mag.toFixed(1)} · ${ev.depth.toFixed(0)} km · ${timeAgo(ev.time)}`;
    else if (ev?.cat === 'calor') sub = `${ev.extra.mean > 0 ? '+' : ''}${ev.extra.mean.toFixed(1)} °C face ao normal`;
    else if (ev?.cat === 'ar') sub = `Índice ${ev.mag}`;
    else if (ev?.cat === 'ondulacao') sub = `${ev.mag.toFixed(1)} m · ${ev.extra.period?.toFixed(0)} s`;
    else if (ev?.cat === 'pressao') sub = 'Clica para saber porque está aqui';
    else if (ev) sub = Number.isFinite(ev.time) ? `desde ${fmtDate(ev.time)}` : '';
    else if (f.layer.id === 'holo') sub = `Vulcão do Holocénico${f.properties.last ? ` · última erupção ${f.properties.last > 0 ? f.properties.last : `${-f.properties.last} a.C.`}` : ''}`;
    const title = ev?.title ?? `${f.properties.name ?? f.properties.title} ${f.properties.country ? `(${f.properties.country})` : ''}`;
    popup.setLngLat(e.lngLat).setHTML(`<div class="pop-title"></div><div class="pop-sub"></div>`).addTo(map);
    const el = popup.getElement();
    el.querySelector('.pop-title').textContent = title;
    el.querySelector('.pop-sub').textContent = sub;
  });
  map.on('mouseleave', INTERACTIVE, () => { map.getCanvas().style.cursor = ''; popup.remove(); });
  map.on('click', (e) => {
    const feats = map.queryRenderedFeatures(e.point, { layers: INTERACTIVE.filter((l) => map.getLayoutProperty(l, 'visibility') !== 'none') });
    if (!feats.length) {
      // Com a ondulação ligada, tocar em qualquer ponto do mar abre o estado do mar nesse ponto
      if (state.on.has('ondulacao') && state.waves) {
        const ev = waveEventAt(e.lngLat.lat, e.lngLat.lng);
        if (ev) select(ev, { fly: false });
      }
      return;
    }
    // Preferir eventos reais aos vulcões de contexto e ao campo de temperatura
    const rank = (f) => (f.layer.id === 'calor-field' ? 3 : f.layer.id === 'holo' ? 2 : 0);
    const f = feats.sort((a, b) => rank(a) - rank(b))[0];
    popup.remove();
    if (f.layer.id === 'holo') return select(volcanoFromFeature(f));
    select(state.byId.get(f.properties.id));
  });

  // Botões
  $('panel-close').addEventListener('click', closePanel);
  $('panel-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ev]');
    if (b) return select(state.byId.get(b.dataset.ev));
    if (e.target.closest('[data-share]')) {
      hashReady = true;
      touched = true;
      clearTimeout(syncHash.t);
      writeHash(currentHash());
      shareLink(state.selected?.title);
      return;
    }
    const h = e.target.closest('[data-hist]');
    if (h) {
      const q = state.hist?.[+h.dataset.hist];
      if (q) map.flyTo({ center: [q.lon, q.lat], zoom: Math.max(map.getZoom(), 5.5), speed: 1.2 });
      return;
    }
    const p = e.target.closest('[data-preset]');
    if (p) { const [name, lat, lon] = PRESETS[+p.dataset.preset]; nearMe({ name, lat, lon }); }
  });
  $('panel-body').addEventListener('change', (e) => {
    if (e.target.id === 'rings-toggle') {
      state.ringsOn = e.target.checked;
      setFeltRings(map, state.ringsOn && state.selected?.cat === 'sismo' ? state.selected : null);
    }
  });
  $('toggle-plates').addEventListener('click', () => { touched = true; state.plates = !state.plates; state.platesAuto = false; render(); });
  for (const name of Object.keys(state.ctx)) $(`toggle-${name}`).addEventListener('click', () => toggleContext(name));
  // opção «Mancha de cor» da ondulação, logo a seguir ao botão da camada no menu
  $('layer-list').querySelector('[data-cat="ondulacao"]').insertAdjacentHTML('afterend',
    '<label class="ctx-opt" id="opt-ondas" hidden title="A altura das ondas numa mancha de cor por baixo (o tracejado fica ciano-claro)"><input type="checkbox" id="ondas-mancha"> Mancha de cor</label>');
  $('ondas-mancha').addEventListener('change', (e) => {
    touched = true;
    state.waveFill = e.target.checked;
    setItem('pulso-ondas-mancha', state.waveFill ? '1' : '');
    render();
    syncHash();
  });
  $('temp-mancha').addEventListener('change', (e) => {
    touched = true;
    state.tempFill = e.target.checked;
    setItem('pulso-temp-mancha', state.tempFill ? '1' : '0');
    render();
    syncHash();
  });
  $('vento-mancha').addEventListener('change', (e) => {
    touched = true;
    state.windFill = e.target.checked;
    setItem('pulso-vento-mancha', state.windFill ? '1' : '');
    render();
    syncHash();
  });
  $('sidebar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ctx][data-mode]');
    if (!b) return;
    touched = true;
    setContext(b.dataset.ctx, true, b.dataset.mode);
  });
  $('toggle-projection').addEventListener('click', (e) => {
    const globe = map.getProjection()?.type !== 'mercator';
    map.setProjection({ type: globe ? 'mercator' : 'globe' });
    e.currentTarget.querySelector('.name').textContent = globe ? 'Ver globo 3D' : 'Ver mapa plano';
    e.currentTarget.querySelector('.ico').textContent = globe ? '🌐' : '🗺️';
  });
  $('side-collapse').addEventListener('click', () => $('sidebar').classList.toggle('collapsed'));
  $('btn-near').addEventListener('click', () => nearMe());
  $('btn-glossary').addEventListener('click', () => openDrawer(glossaryDrawerHTML()));
  $('btn-stories').addEventListener('click', () => openDrawer(storiesDrawerHTML()));
  $('btn-today').addEventListener('click', openToday);
  $('btn-alerts').addEventListener('click', openAlerts);
  $('alerta').addEventListener('click', (e) => {
    const what = e.target.closest('[data-al]')?.dataset.al;
    if (what === 'lista') openAlerts();
    else if (what === 'fechar') markAlertsSeen(currentAlerts());
    else if (what === 'ver' && bannerAlert) { const a = bannerAlert; markAlertsSeen([a]); openAlert(a.ev.id); }
  });
  $('drawer-body').addEventListener('click', async (e) => {
    const st = e.target.closest('[data-story]');
    if (st) { $('drawer').hidden = true; player.start(st.dataset.story); return; }
    const al = e.target.closest('[data-alert]');
    if (al) { $('drawer').hidden = true; openAlert(al.dataset.alert); return; }
    const ev = e.target.closest('[data-ev]');
    if (ev) { $('drawer').hidden = true; select(state.byId.get(ev.dataset.ev)); return; }
    const td = e.target.closest('[data-today]');
    if (td && openToday.summary) {
      if (td.dataset.today === 'text') toast((await copyLink(todayText(openToday.summary))) ? '📋 Resumo copiado.' : 'Não foi possível copiar.');
      else {
        const blob = await todayPNG(openToday.summary, getItem('pulso-sign'));
        const a = document.createElement('a');
        a.download = `hoje-no-planeta-${new Date().toISOString().slice(0, 10)}.png`;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    }
  });
  $('btn-about').addEventListener('click', () => openDrawer(ABOUT));
  $('drawer-close').addEventListener('click', () => { $('drawer').hidden = true; });
  $('drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') $('drawer').hidden = true; });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('drawer').hidden) $('drawer').hidden = true;
    else if (!$('panel').hidden && !document.body.classList.contains('capture')) closePanel();
    else if (player.active) player.exit();
  });

  capture = initCapture({
    map,
    onEnter: () => stopSpin?.(),
    getDefaults: () => {
      if (player.active) return { title: player.story.steps[player.i].title, sub: `${player.story.icon} ${player.story.title}` };
      const ev = state.selected;
      const prev = timeline.mode === 'forecast' && timeline.frame > 0 ? `previsão para ${fmtDateTime(timeline.frames[timeline.frame].valid)}` : null;
      const span = timeline.mode === 'forecast' ? (prev ?? 'agora') : timeline.range === '24h' ? 'últimas 24 horas' : timeline.range === '7d' ? 'últimos 7 dias' : 'últimos 30 dias';
      if (ev && ev.cat) return { title: ev.title, sub: `${CATS[ev.cat].nome} · ${Number.isFinite(ev.time) ? fmtDate(ev.time) : ''}` };
      const ctxOn = Object.keys(state.ctx).filter((k) => state.ctx[k]);
      if (ctxOn.length && state.on.size <= 1) {
        const T = {
          vento: [prev ? 'O vento previsto' : 'O vento agora', 'Vento a 10 m · modelo GFS da NOAA'],
          chuva: rainSource() === 'modelo' ? [prev ? 'A chuva prevista' : 'A chuva agora, segundo o modelo', 'Precipitação · modelo GFS da NOAA'] : state.ctxMode.chuva === 'radar' ? ['Chuva agora', 'Radar de precipitação · RainViewer'] : ['A chuva vista do espaço', 'Satélites GPM · NASA'],
          pressao: ['Anticiclones e depressões', 'Pressão ao nível do mar · modelo GFS da NOAA'],
          sst: state.ctxMode.sst === 'anom' ? ['O mar mais quente (e mais frio) do que o normal', 'Anomalia da temperatura do mar · NASA'] : ['A temperatura do mar', 'Satélites · NASA GHRSST'],
          temp: [prev ? 'A temperatura prevista' : 'A temperatura do ar agora', 'Temperatura a 2 m · modelo GFS da NOAA'],
          fundo: ['O fundo do mar', 'Profundidade e relevo submarino · EMODnet Bathymetry'],
          nuvens: prev ? ['As nuvens previstas', 'Nebulosidade · modelo GFS da NOAA'] : ['As nuvens vistas do espaço', 'Satélites geoestacionários · EUMETSAT'],
        };
        const [title, sub] = T[ctxOn[0]];
        const quando = (['vento', 'pressao', 'nuvens', 'temp'].includes(ctxOn[0]) || (ctxOn[0] === 'chuva' && rainSource() === 'modelo')) && prev ? prev : new Date().toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' });
        return { title, sub: `${sub} · ${quando}` };
      }
      const names = [...state.on].map((c) => CATS[c].nome.toLowerCase());
      return { title: state.on.size === 1 ? `${CATS[[...state.on][0]].nome} no mundo` : 'O planeta em movimento', sub: `${names.join(', ')} · ${span}` };
    },
    getLegend: () => [...state.on].map((c) => CATS[c])
      .concat(state.plates ? [{ icon: '🧩', nome: 'Placas tectónicas', color: '#2ee6c5' }] : [])
      .concat(state.ctx.pressao ? [{ icon: '〽️', nome: 'Pressão', color: '#93c5fd' }] : [])
      .concat(state.ctx.vento ? [{ icon: '🌬️', nome: 'Vento', color: '#8be9fd' }] : [])
      .concat(state.ctx.chuva ? [{ icon: '🌧️', nome: { modelo: 'Chuva prevista', radar: 'Radar de chuva', sat: 'Chuva (satélite)' }[rainSource()], color: '#60a5fa' }] : [])
      .concat(state.ctx.nuvens ? [{ icon: '☁️', nome: 'Nuvens', color: '#e2e8f0' }] : [])
      .concat(state.ctx.temp ? [{ icon: '🌤️', nome: 'Temperatura do ar', color: '#fde047' }] : [])
      .concat(state.ctx.fundo ? [{ icon: '⚓', nome: 'Fundo do mar', color: '#90bef4' }] : [])
      .concat(state.ctx.sst ? [{ icon: '🐠', nome: state.ctxMode.sst === 'anom' ? 'Anomalia da temp. do mar' : 'Temperatura do mar', color: '#ff2e63' }] : []),
    getCanvases: () => (particles?.on ? [particles.canvas] : []),
    getFigureLegend: () => figureBlocks(legendBlocks(legendOpts())),
    getIsoline: isolineFicha,
    getIsolineCredits: () => `Dados: ${fontesLinha(isolineSources(), ' · ')}`,
    notify: (msg) => toast(msg, 9000),
    getOverlays: () => {
      const o = [];
      if (state.on.has('tempestade')) {
        for (const e of visibleEvents('tempestade')) {
          const last = (e.track ?? []).filter((p) => p.time <= stormTime()).at(-1);
          const ended = isExtratropical(e) && stormTime() - e.end > 9 * 3600e3;
          if (last && !ended && onNearSide(map, last.lon, last.lat)) o.push({ lon: last.lon, lat: last.lat, emoji: '🌀', size: 30 });
        }
      }
      return o;
    },
  });
  $('btn-capture').addEventListener('click', () => capture.enter());

  player = new StoryPlayer($('story'), {
    onStep: (story, step) => applyStoryStep(story, step),
    onExit: () => syncHash(),
    onShare: () => {
      clearTimeout(syncHash.t);
      writeHash(buildHash({ story: player.story.id, step: player.i }));
      shareLink(`${player.story.title} — Pulso da Terra`);
    },
    onIsoline: () => exportStoryIsoline(),
  });
  ['mousedown', 'touchstart', 'wheel'].forEach((t) => map.on(t, () => { touched = true; }));
  map.on('moveend', syncHash);

  // Acesso para depuração na consola do browser
  window.pulso = { state, refresher, timeline, loops: { radar, satRain, cloudSat }, get map() { return map; }, select: (id) => select(state.byId.get(id)), nearMe };

  // Dados
  bootLoads.sismo = loaders.sismo();
  bootLoads.eonet = loaders.eonet();
  bootLoads.gdacs = loaders.gdacs();
  bootLoads.et = loaders.et();
  bootLoads.sismo.then(() => loader(null, true));
  loadForecastIndex();
  applyInitialHash();
  // O aviso só aparece depois de todas as fontes responderem, para mostrar primeiro o mais grave
  Promise.allSettled(Object.values(bootLoads)).then(() => { checkAlerts.ready = true; checkAlerts(); });
  // Atualização automática: cada fonte ao ritmo a que publica (e nunca antes de a memória de fetchJSON expirar).
  // As que descarregam mais só se atualizam com a camada ligada.
  const MIN = 60e3;
  const shown = (cat) => () => state.on.has(cat) && state.status[cat] === 'ok';
  refresher
    .add('us-', 5 * MIN, () => loaders.sismo(true))
    .add('eo-', 31 * MIN, () => loaders.eonet(true))
    .add('gd-', 31 * MIN, () => loaders.gdacs(true))
    .add('et-', 31 * MIN, () => loaders.et(true))
    .add('noaa', 10 * MIN, refreshNoaa, () => !mapInUse())
    .add('aq-', 61 * MIN, () => loaders.ar(true), shown('ar'))
    .add('ht-', 181 * MIN, () => loaders.calor(true), shown('calor'))
    // o radar (10 min), a chuva e as nuvens por satélite (30 min): cada animação sabe quando está em atraso
    .add('imagens', MIN, async () => (await Promise.all([radar, satRain, cloudSat].map((l) => l.refresh()))).every(Boolean), () => !mapInUse())
    // a temperatura do mar é uma imagem por dia
    .add('sst', 6 * 60 * MIN, () => { refreshSeaTemperature(map); return ctxLoaders.sst(); }, () => state.ctx.sst && ctxLoaded.has('sst'));
  const refresh = () => refresher.tick(document.hidden);
  setInterval(refresh, 30e3);
  document.addEventListener('visibilitychange', refresh); // ao voltar à app atualiza logo o que estiver em atraso
}

boot();
