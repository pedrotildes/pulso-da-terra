/* global maplibregl */
import { URLS } from '../config.js';
import { BOUNDARY } from '../explain/tectonics.js';
import { splitAtAntimeridian, circlePolygon, haversineKm } from '../lib/geo.js';
import { feltRadiiKm } from '../lib/impact.js';
import { ALERT_DAYS, MAG_MIN } from '../lib/alerts.js';
import { windColorExpr } from './windcolors.js';
import { fieldTiles } from './windfield.js';
import { cloudFieldTiles } from './clouds.js';
import { tempFieldTiles, tempColorExpr } from './tempfield.js';
import { FIELD_TILE } from './fieldtiles.js';
import { rainFieldTiles } from './rainfield.js';
import { waveFieldTiles, waveColorExpr } from './wavefield.js';

const EMPTY = { type: 'FeatureCollection', features: [] };
const fc = (features) => ({ type: 'FeatureCollection', features });
const pt = (ev, props = {}) => ({
  type: 'Feature',
  properties: { id: ev.id, title: ev.title, ...props },
  geometry: { type: 'Point', coordinates: [ev.lon, ev.lat] },
});

export const LAYERS = {
  sismo: ['sismo-glow', 'sismo'],
  vulcao: ['holo', 'vulcao-glow', 'vulcao'],
  tempestade: ['storm-track', 'storm-pts'],
  incendio: ['fires-d0', 'fires-d1', 'incendio-glow', 'incendio'],
  cheia: ['cheia-glow', 'cheia'],
  seca: ['seca-halo', 'seca'],
  calor: ['calor-field', 'calor-wave'],
  ar: ['ar-glow', 'ar'],
  ondulacao: ['wave-lines', 'wave-arrows', 'ondulacao'], // grelha NOAA (tracejado colorido; 'wave-field' é a opção «Mancha de cor») ou, em recurso, setas
};
/** No globo, esconde marcadores HTML que estão do lado de trás da Terra. */
export function onNearSide(map, lon, lat) {
  if (map.getProjection?.()?.type === 'mercator') return true;
  const c = map.getCenter();
  return haversineKm(c.lat, c.lng, lat, lon) < 9300;
}
function occlude(map, markers) {
  for (const m of markers) {
    const { lng, lat } = m.getLngLat();
    m.getElement().style.visibility = onNearSide(map, lng, lat) ? 'visible' : 'hidden';
  }
}

export const CONTEXT_LAYERS = {
  pressao: { _: ['isobars', 'isobars-label', 'pcenters'] },
  // Linhas de corrente + cores da velocidade; a animação é um <canvas> à parte (windparticles.js) sobre as cores.
  vento: { linhas: ['stream-lines', 'stream-arrows'], anim: [], setas: ['wind'] }, // a força está na cor das linhas e das partículas
  chuva: { sat: [], radar: [] }, // animações próprias (radar.js); 'rain-sat' (média diária) só como recurso
  sst: { temp: ['sst-raster', 'sst-iso', 'sst-iso-label'], anom: ['sst-anom'] },
  fundo: { _: ['fundo-raster'] },
  temp: { _: ['temp-iso', 'temp-iso-label'] }, // 'temp-field' é a mancha de cor (setTempFill)
  nuvens: { _: [] }, // satélite: animação própria; previsão: 'cloud-field' (main.js escolhe conforme a linha do tempo)
};

export const INTERACTIVE = ['alerta-nome', 'pcenters', 'sismo', 'holo', 'vulcao', 'storm-pts', 'storm-track', 'incendio', 'cheia', 'seca', 'calor-field', 'calor-wave', 'ar', 'ondulacao'];

const ALERT_COLOR = ['match', ['get', 'alert'], 'red', '#ff4d6d', 'orange', '#ff9f43', '#4f8cff'];

function emojiImage(emoji, size = 72) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(size * 0.78)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.fillText(emoji, size / 2, size / 2 + size * 0.05);
  return ctx.getImageData(0, 0, size, size);
}

function shapeImage(draw, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  return ctx.getImageData(0, 0, size, size);
}

function addImages(map) {
  const emojis = { vulcao: '🌋', incendio: '🔥', cheia: '🌊', seca: '🏜️', calor: '🥵', frio: '🥶' };
  for (const [k, e] of Object.entries(emojis)) map.addImage(`ico-${k}`, emojiImage(e), { pixelRatio: 2 });
  map.addImage('tri', shapeImage((ctx, s) => {
    ctx.beginPath(); ctx.moveTo(s / 2, s * 0.12); ctx.lineTo(s * 0.9, s * 0.85); ctx.lineTo(s * 0.1, s * 0.85); ctx.closePath();
    ctx.fillStyle = '#ff7a4a'; ctx.strokeStyle = '#2b0d05'; ctx.lineWidth = s * 0.07; ctx.fill(); ctx.stroke();
  }), { pixelRatio: 2 });
  map.addImage('arrow', shapeImage((ctx, s) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(s / 2, s * 0.05); ctx.lineTo(s * 0.82, s * 0.5); ctx.lineTo(s * 0.6, s * 0.5); ctx.lineTo(s * 0.6, s * 0.95);
    ctx.lineTo(s * 0.4, s * 0.95); ctx.lineTo(s * 0.4, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.closePath(); ctx.fill();
  }), { pixelRatio: 2, sdf: true });
  // Ponta de seta a apontar para a direita (segue a direção das linhas de corrente)
  map.addImage('chevron', shapeImage((ctx, s) => {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.32, s * 0.2); ctx.lineTo(s * 0.72, s * 0.5); ctx.lineTo(s * 0.32, s * 0.8); ctx.stroke();
  }), { pixelRatio: 2, sdf: true });
}

const z = (lo, hi) => ['interpolate', ['exponential', 1.5], ['zoom'], 1, lo, 7, hi];

export function setupLayers(map, { plates, volcanoesGJ }) {
  addImages(map);
  const src = (id, data = EMPTY) => map.addSource(id, { type: 'geojson', data });
  ['sismo', 'vulcao', 'storm-track', 'storm-pts', 'incendio', 'cheia', 'seca', 'calor', 'ar', 'ondulacao', 'sel', 'rings', 'area', 'near', 'hist', 'alerta', 'isobars', 'pcenters', 'wind', 'sst-iso', 'stream', 'wavelines', 'temp-iso'].forEach((s) => src(`src-${s}`));
  src('src-holo', volcanoesGJ);
  src('src-plates', plates.lines);
  const dayA = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
  const dayB = new Date().toISOString().slice(0, 10);
  map.addSource('fires-d0', { type: 'raster', tiles: [URLS.firesWms(dayA)], tileSize: 256, maxzoom: 9, attribution: 'Focos de incêndio: NASA FIRMS / VIIRS NOAA-20' });
  map.addSource('wind-field', { type: 'raster', tiles: [fieldTiles()], tileSize: FIELD_TILE, maxzoom: 7 });
  map.addSource('temp-field', { type: 'raster', tiles: [tempFieldTiles()], tileSize: FIELD_TILE, maxzoom: 6 });
  map.addSource('cloud-field', { type: 'raster', tiles: [cloudFieldTiles()], tileSize: FIELD_TILE, maxzoom: 6 });
  map.addSource('rain-field', { type: 'raster', tiles: [rainFieldTiles()], tileSize: FIELD_TILE, maxzoom: 6 });
  map.addSource('wave-field', { type: 'raster', tiles: [waveFieldTiles()], tileSize: FIELD_TILE, maxzoom: 7 });
  map.addSource('sst-anom', { type: 'raster', tiles: [URLS.sstAnom], tileSize: 256, maxzoom: 6, attribution: 'Anomalia da temperatura do mar: NASA GHRSST MUR25 (GIBS)' });
  map.addSource('rain-sat', { type: 'raster', tiles: [URLS.imerg.replace('https://', 'chuvasat://')], tileSize: 256, maxzoom: 6, attribution: 'Chuva por satélite: NASA GPM IMERG (GIBS)' });
  map.addSource('sst', { type: 'raster', tiles: [URLS.sst], tileSize: 256, maxzoom: 7, attribution: 'Temperatura do mar: NASA GHRSST MUR (GIBS)' });
  // Fundo do mar: batimetria do EMODnet (DTM 2020; fora da Europa, GEBCO), já com relevo sombreado
  map.addSource('fundo', { type: 'raster', tiles: [URLS.fundo], tileSize: 256, maxzoom: 12, attribution: 'Batimetria: EMODnet Bathymetry Consortium (2020)' });
  map.addSource('fires-d1', { type: 'raster', tiles: [URLS.firesWms(dayB)], tileSize: 256, maxzoom: 9 });

  const add = (l) => map.addLayer({ ...l, layout: { visibility: 'visible', ...(l.layout || {}) } });

  // Temperatura da superfície do mar (imagem de satélite)
  add({ id: 'fundo-raster', type: 'raster', source: 'fundo', layout: { visibility: 'none' }, paint: { 'raster-opacity': 1, 'raster-fade-duration': 0 } });
  // Temperatura do ar (terra e mar); a temperatura do mar, se estiver ligada, fica por cima, só no mar
  add({ id: 'temp-field', type: 'raster', source: 'temp-field', layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
  add({ id: 'sst-raster', type: 'raster', source: 'sst', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 0 } });
  add({ id: 'sst-anom', type: 'raster', source: 'sst-anom', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.85, 'raster-fade-duration': 0 } });
  // Calor e frio (campo de anomalias)
  add({
    id: 'calor-field', type: 'circle', source: 'src-calor', layout: { visibility: 'none' },
    paint: {
      'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 0, ['*', 7.5, ['get', 'k']], 3, ['*', 60, ['get', 'k']], 6, ['*', 480, ['get', 'k']]],
      'circle-color': ['interpolate', ['linear'], ['get', 'anom'], -10, '#3346ff', -5, '#4d9bff', -2, '#a9d4ff', 0, '#ffffff', 2, '#ffc2a8', 5, '#ff6b4a', 10, '#d7193f'],
      'circle-opacity': ['interpolate', ['linear'], ['abs', ['get', 'anom']], 0, 0, 1.5, 0.12, 4, 0.45, 8, 0.7],
      'circle-blur': 0.85,
      'circle-pitch-alignment': 'map',
    },
  });
  // Focos de incêndio por satélite
  add({ id: 'fires-d0', type: 'raster', source: 'fires-d0', paint: { 'raster-opacity': 0.75, 'raster-fade-duration': 0 } });
  add({ id: 'fires-d1', type: 'raster', source: 'fires-d1', paint: { 'raster-opacity': 0.95, 'raster-fade-duration': 0 } });
  // Cores da altura das ondas
  add({ id: 'wave-field', type: 'raster', source: 'wave-field', layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
  // Mancha de cor da velocidade do vento (opção «Mancha de cor»; por baixo da chuva)
  add({ id: 'wind-field', type: 'raster', source: 'wind-field', layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
  // Nebulosidade prevista (modelo GFS; no modo «Previsão»). As nuvens por satélite são uma animação (radar.js) aqui por baixo.
  add({ id: 'cloud-field', type: 'raster', source: 'cloud-field', layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
  // Chuva prevista (modelo GFS; no modo «Previsão»)
  add({ id: 'rain-field', type: 'raster', source: 'rain-field', layout: { visibility: 'none' },
    paint: { 'raster-opacity': 0.95, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
  // Chuva por satélite (GPM IMERG)
  add({ id: 'rain-sat', type: 'raster', source: 'rain-sat', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 } });

  // Placas tectónicas
  const clsColor = ['match', ['get', 'cls'], ...Object.entries(BOUNDARY).flatMap(([k, v]) => [k, v.color]), '#fff'];
  add({ id: 'plates-glow', type: 'line', source: 'src-plates', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': clsColor, 'line-width': z(5, 12), 'line-blur': 6, 'line-opacity': 0.45 } });
  add({ id: 'plates', type: 'line', source: 'src-plates', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': clsColor, 'line-width': z(1.2, 3), 'line-opacity': 0.95 } });

  // Áreas, anéis, perto de mim
  add({ id: 'area-fill', type: 'fill', source: 'src-area', paint: { 'fill-color': ['coalesce', ['get', 'color'], '#d9a45b'], 'fill-opacity': 0.22 } });
  add({ id: 'area-line', type: 'line', source: 'src-area', paint: { 'line-color': ['coalesce', ['get', 'color'], '#d9a45b'], 'line-width': 1.5 } });
  const ringColor = ['match', ['get', 'level'], 'danos', '#ff4d6d', 'forte', '#ffb547', '#8be9fd'];
  add({ id: 'rings-fill', type: 'fill', source: 'src-rings', paint: { 'fill-color': ringColor, 'fill-opacity': 0.07 } });
  add({ id: 'rings-line', type: 'line', source: 'src-rings', paint: { 'line-color': ringColor, 'line-width': 1.8, 'line-dasharray': [3, 2] } });
  add({ id: 'near-fill', type: 'fill', source: 'src-near', paint: { 'fill-color': '#4ade80', 'fill-opacity': 0.05 } });
  add({ id: 'near-line', type: 'line', source: 'src-near', paint: { 'line-color': '#4ade80', 'line-width': 1.5, 'line-dasharray': [2, 2] } });

  // Isotérmica dos 26,5 °C, isóbaras e vento
  add({ id: 'sst-iso', type: 'line', source: 'src-sst-iso', layout: { visibility: 'none', 'line-join': 'round' },
    paint: { 'line-color': '#ff2e63', 'line-width': z(2.2, 4), 'line-opacity': 0.95 } });
  add({ id: 'sst-iso-label', type: 'symbol', source: 'src-sst-iso', layout: {
    visibility: 'none', 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': '26,5 °C', 'text-font': ['Noto Sans Bold'], 'text-size': 12,
  }, paint: { 'text-color': '#ffe4ea', 'text-halo-color': '#3b0012', 'text-halo-width': 1.6 } });
  add({ id: 'temp-iso', type: 'line', source: 'src-temp-iso', layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': tempColorExpr(), 'line-width': ['case', ['==', ['get', 't'], 0], 2.2, 1.2], 'line-opacity': 0.95 } });
  add({ id: 'temp-iso-label', type: 'symbol', source: 'src-temp-iso', layout: {
    visibility: 'none', 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['concat', ['to-string', ['get', 't']], '°'], 'text-font': ['Noto Sans Bold'], 'text-size': 11,
  }, paint: { 'text-color': '#f8fafc', 'text-halo-color': '#0b1220', 'text-halo-width': 1.5 } });
  add({ id: 'isobars', type: 'line', source: 'src-isobars', layout: { visibility: 'none', 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': 'rgba(235,242,255,0.72)', 'line-width': ['case', ['get', 'major'], 1.7, 0.8] } });
  add({ id: 'isobars-label', type: 'symbol', source: 'src-isobars', filter: ['==', ['%', ['get', 'hpa'], 8], 0], layout: {
    visibility: 'none', 'symbol-placement': 'line', 'symbol-spacing': 280, 'text-field': ['to-string', ['get', 'hpa']], 'text-font': ['Noto Sans Regular'], 'text-size': 10,
  }, paint: { 'text-color': '#e2e8f0', 'text-halo-color': '#0b1220', 'text-halo-width': 1.3 } });
  // Linhas de corrente (brancas, mais grossas onde sopra mais) com pontas de seta
  add({ id: 'stream-lines', type: 'line', source: 'src-stream', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: {
    'line-color': windColorExpr(),
    'line-opacity': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.5, 30, 0.8, 60, 0.95],
    'line-width': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.8, 30, 1.3, 60, 1.9, 100, 2.6],
  } });
  add({ id: 'stream-arrows', type: 'symbol', source: 'src-stream', filter: ['get', 'arrow'], layout: {
    visibility: 'none', 'symbol-placement': 'line-center', 'icon-image': 'chevron', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'icon-rotation-alignment': 'map', 'icon-keep-upright': false,
    'icon-size': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.28, 40, 0.4, 90, 0.55],
  }, paint: { 'icon-color': windColorExpr(), 'icon-opacity': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.55, 40, 0.95] } });
  // Linhas de propagação das ondas (tracejado ciano, para não se confundir com o vento)
  add({ id: 'wave-lines', type: 'line', source: 'src-wavelines', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: {
    'line-color': waveColorExpr(), 'line-dasharray': [2.5, 1.5],
    'line-opacity': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.5, 3, 0.8, 6, 0.95],
    'line-width': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.7, 2, 1.1, 4, 1.7, 8, 2.6],
  } });
  add({ id: 'wave-arrows', type: 'symbol', source: 'src-wavelines', filter: ['get', 'arrow'], layout: {
    visibility: 'none', 'symbol-placement': 'line-center', 'icon-image': 'chevron', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'icon-rotation-alignment': 'map', 'icon-keep-upright': false,
    'icon-size': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.3, 3, 0.42, 8, 0.6],
  }, paint: { 'icon-color': waveColorExpr(), 'icon-opacity': 0.9 } });
  add({ id: 'wind', type: 'symbol', source: 'src-wind', layout: {
    visibility: 'none', 'icon-image': 'arrow', 'icon-allow-overlap': true, 'icon-rotation-alignment': 'map',
    'icon-rotate': ['+', ['get', 'wd'], 180], 'icon-size': ['interpolate', ['linear'], ['get', 'ws'], 0, 0.22, 30, 0.45, 80, 0.85],
  }, paint: { 'icon-color': ['interpolate', ['linear'], ['get', 'ws'], 0, '#e0f2fe', 20, '#8be9fd', 40, '#facc15', 60, '#fb923c', 90, '#ef4444'], 'icon-opacity': 0.8 } });
  // Secas
  add({ id: 'seca-halo', type: 'circle', source: 'src-seca',
    paint: { 'circle-radius': z(16, 60), 'circle-color': '#d9a45b', 'circle-opacity': 0.18, 'circle-blur': 0.7, 'circle-pitch-alignment': 'map' } });
  add({ id: 'seca', type: 'symbol', source: 'src-seca',
    layout: { 'icon-image': 'ico-seca', 'icon-size': z(0.45, 0.9), 'icon-allow-overlap': true } });
  // Cheias
  add({ id: 'cheia-glow', type: 'circle', source: 'src-cheia',
    paint: { 'circle-radius': z(9, 22), 'circle-color': ALERT_COLOR, 'circle-opacity': 0.35, 'circle-blur': 0.8 } });
  add({ id: 'cheia', type: 'symbol', source: 'src-cheia', layout: { 'icon-image': 'ico-cheia', 'icon-size': z(0.4, 0.8), 'icon-allow-overlap': true } });
  // Ondulação
  add({ id: 'ondulacao', type: 'symbol', source: 'src-ondulacao', layout: {
    visibility: 'none', 'icon-image': 'arrow', 'icon-allow-overlap': true, 'icon-rotation-alignment': 'map',
    'icon-rotate': ['+', ['coalesce', ['get', 'dir'], 0], 180],
    'icon-size': ['interpolate', ['linear'], ['get', 'h'], 0, 0.35, 3, 0.7, 8, 1.25],
  }, paint: { 'icon-color': ['interpolate', ['linear'], ['get', 'h'], 0, '#8ee3ff', 2, '#38bdf8', 4, '#6366f1', 6, '#c026d3', 9, '#f43f5e'], 'icon-opacity': 0.9 } });
  // Qualidade do ar
  const aqi = ['step', ['get', 'aqi'], '#4fd1c5', 20, '#7ed957', 40, '#f6e05e', 60, '#f6993f', 80, '#e3342f', 100, '#9f1f9b'];
  add({ id: 'ar-glow', type: 'circle', source: 'src-ar', layout: { visibility: 'none' },
    paint: { 'circle-radius': z(10, 26), 'circle-color': aqi, 'circle-opacity': 0.35, 'circle-blur': 0.9 } });
  add({ id: 'ar', type: 'circle', source: 'src-ar', layout: { visibility: 'none' },
    paint: { 'circle-radius': z(4, 9), 'circle-color': aqi, 'circle-stroke-color': '#0b1220', 'circle-stroke-width': 1.2 } });
  // Tempestades
  add({ id: 'storm-track', type: 'line', source: 'src-storm-track', layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#8be9fd', 'line-width': z(1.5, 3.5), 'line-opacity': 0.75, 'line-dasharray': [2, 1.6] } });
  add({ id: 'storm-pts', type: 'circle', source: 'src-storm-pts', paint: {
    'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'kt'], 30], 20, 2.5, 64, 4.5, 130, 7.5],
    'circle-color': ['step', ['coalesce', ['get', 'kt'], 0], '#9ae6ff', 34, '#5ad1ff', 64, '#ffd166', 96, '#ff9f43', 113, '#ff4d6d'],
    'circle-stroke-color': '#06121f', 'circle-stroke-width': 0.8,
  } });
  // Incêndios (eventos)
  add({ id: 'incendio-glow', type: 'circle', source: 'src-incendio',
    paint: { 'circle-radius': z(6, 16), 'circle-color': '#ff7a1a', 'circle-opacity': 0.3, 'circle-blur': 0.9 } });
  add({ id: 'incendio', type: 'symbol', source: 'src-incendio',
    layout: { 'icon-image': 'ico-incendio', 'icon-size': z(0.3, 0.7), 'icon-allow-overlap': true } });
  // Vulcões do Holocénico (contexto) e ativos
  add({ id: 'holo', type: 'symbol', source: 'src-holo', layout: { 'icon-image': 'tri', 'icon-size': z(0.22, 0.55), 'icon-allow-overlap': true },
    paint: { 'icon-opacity': 0.55 } });
  add({ id: 'vulcao-glow', type: 'circle', source: 'src-vulcao',
    paint: { 'circle-radius': z(12, 30), 'circle-color': '#ff3d1f', 'circle-opacity': 0.45, 'circle-blur': 0.9 } });
  add({ id: 'vulcao', type: 'symbol', source: 'src-vulcao', layout: { 'icon-image': 'ico-vulcao', 'icon-size': z(0.55, 1), 'icon-allow-overlap': true } });
  // Calor/frio: vagas assinaladas
  add({ id: 'calor-wave', type: 'symbol', source: 'src-calor', filter: ['!=', ['get', 'wave'], ''],
    layout: { visibility: 'none', 'icon-image': ['case', ['==', ['get', 'wave'], 'calor'], 'ico-calor', 'ico-frio'], 'icon-size': z(0.4, 0.8), 'icon-allow-overlap': true } });
  // Sismos
  const r = (k) => ['interpolate', ['exponential', 1.6], ['get', 'mag'], 2.5, 2.2 * k, 5, 6 * k, 7, 15 * k, 9, 30 * k];
  add({ id: 'sismo-glow', type: 'circle', source: 'src-sismo', layout: { 'circle-sort-key': ['get', 'mag'] }, paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, r(1.9), 7, r(4)],
    'circle-color': ['interpolate', ['linear'], ['get', 'depth'], 0, '#ffe08a', 35, '#ffb547', 70, '#ff6b6b', 300, '#c04cfd', 650, '#6d6bff'],
    'circle-blur': 1, 'circle-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.55, 48, 0.25, 720, 0.08],
  } });
  add({ id: 'sismo', type: 'circle', source: 'src-sismo', layout: { 'circle-sort-key': ['get', 'mag'] }, paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, r(0.75), 7, r(1.8)],
    'circle-color': ['interpolate', ['linear'], ['get', 'depth'], 0, '#ffe08a', 35, '#ffb547', 70, '#ff6b6b', 300, '#c04cfd', 650, '#6d6bff'],
    'circle-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 1, 24, 0.9, 168, 0.65, 720, 0.4],
    'circle-stroke-color': 'rgba(255,255,255,0.65)', 'circle-stroke-width': ['interpolate', ['linear'], ['get', 'mag'], 2.5, 0.3, 6, 1.2],
  } });
  // Fenómenos significativos (ver lib/alerts.js): anel e etiqueta sempre visíveis
  add({ id: 'alerta-anel', type: 'circle', source: 'src-alerta', paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['+', 6, ['*', 0.75, ['get', 'r']]], 7, ['+', 8, ['*', 1.8, ['get', 'r']]]],
    'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['case', ['==', ['get', 'level'], 3], '#ff4d6d', '#ffd166'], 'circle-stroke-width': 2.2,
  } });
  add({ id: 'alerta-nome', type: 'symbol', source: 'src-alerta', layout: {
    'symbol-sort-key': ['-', ['get', 'level']], 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': z(12, 15), 'text-anchor': 'left', 'text-justify': 'left',
    'text-offset': ['interpolate', ['linear'], ['get', 'r'], 8, ['literal', [1.8, 0]], 15, ['literal', [2.3, 0]], 30, ['literal', [3.4, 0]]], 'text-allow-overlap': true, 'text-line-height': 1.1,
  }, paint: { 'text-color': '#ffffff', 'text-halo-color': ['case', ['==', ['get', 'level'], 3], '#8f1230', '#5c3a00'], 'text-halo-width': 1.8 } });
  // Sismos históricos da região selecionada
  add({ id: 'hist-ring', type: 'circle', source: 'src-hist', paint: {
    'circle-radius': ['interpolate', ['exponential', 1.6], ['get', 'mag'], 5.5, 7, 7, 14, 9, 26],
    'circle-color': 'rgba(192,132,252,0.12)', 'circle-stroke-color': '#c084fc', 'circle-stroke-width': 1.8,
  } });
  add({ id: 'hist-label', type: 'symbol', source: 'src-hist', layout: {
    'text-field': ['get', 'year'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-offset': [0, 1.5], 'text-allow-overlap': false,
  }, paint: { 'text-color': '#e9d5ff', 'text-halo-color': '#1e0b33', 'text-halo-width': 1.4 } });
  // Centros de pressão (A = anticiclone, B = depressão)
  add({ id: 'pcenters', type: 'symbol', source: 'src-pcenters', layout: {
    visibility: 'none', 'text-field': ['format', ['get', 'letter'], {}, '\n', {}, ['to-string', ['get', 'hpa']], { 'font-scale': 0.42 }],
    'text-font': ['Noto Sans Bold'], 'text-size': z(22, 34), 'text-allow-overlap': true, 'text-line-height': 1,
  }, paint: { 'text-color': ['case', ['==', ['get', 'kind'], 'alta'], '#60a5fa', '#f87171'], 'text-halo-color': '#0b1220', 'text-halo-width': 2 } });
  // Seleção
  add({ id: 'sel-halo', type: 'circle', source: 'src-sel', paint: {
    'circle-radius': 20, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.9,
  } });
}

export function setVisible(map, cat, on) {
  for (const id of LAYERS[cat] ?? []) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
}

export function setPlatesVisible(map, on) {
  ['plates', 'plates-glow'].forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
}

/** Atualiza os dias dos focos de incêndio (dia anterior + dia do cursor). */
/** A NASA publica uma imagem por dia, sempre no mesmo endereço: o dia no fim obriga o mapa a ir buscar a nova. */
export function refreshSeaTemperature(map, day = new Date().toISOString().slice(0, 10)) {
  for (const [id, url] of [['sst', URLS.sst], ['sst-anom', URLS.sstAnom]]) {
    const s = map.getSource(id), tiles = `${url}?d=${day}`;
    if (s && s.tiles?.[0] !== tiles) s.setTiles([tiles]);
  }
}

export function setFireDays(map, cursorMs) {
  const d1 = new Date(Math.min(cursorMs, Date.now())).toISOString().slice(0, 10);
  const d0 = new Date(Math.min(cursorMs, Date.now()) - 86400e3).toISOString().slice(0, 10);
  const s0 = map.getSource('fires-d0'), s1 = map.getSource('fires-d1');
  if (s0?.tiles?.[0] !== URLS.firesWms(d0)) s0.setTiles([URLS.firesWms(d0)]);
  if (s1?.tiles?.[0] !== URLS.firesWms(d1)) s1.setTiles([URLS.firesWms(d1)]);
}

/** Coloca os eventos (já filtrados pelo tempo) nas fontes do mapa. */
export function setCategoryData(map, cat, events, cursor) {
  const H = 3600e3;
  switch (cat) {
    case 'sismo':
      map.getSource('src-sismo').setData(fc(events.map((e) => pt(e, { mag: e.mag, depth: e.depth, age: Math.max(0, (cursor - e.time) / H) }))));
      break;
    case 'tempestade': {
      const lines = [], pts = [];
      for (const e of events) {
        const tr = (e.track ?? []).filter((p) => p.time <= cursor);
        for (const part of splitAtAntimeridian(tr.map((p) => [p.lon, p.lat]))) {
          if (part.length > 1) lines.push({ type: 'Feature', properties: { id: e.id, title: e.title }, geometry: { type: 'LineString', coordinates: part } });
        }
        tr.forEach((p) => pts.push({ type: 'Feature', properties: { id: e.id, title: e.title, kt: p.value }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }));
      }
      map.getSource('src-storm-track').setData(fc(lines));
      map.getSource('src-storm-pts').setData(fc(pts));
      break;
    }
    case 'calor': {
      // Só mostra o ícone no ponto mais intenso de cada grupo de vagas vizinhas (evita encher o mapa).
      const waves = events.filter((e) => e.extra?.wave);
      const isPeak = (e) => !waves.some((o) => o !== e && o.extra.wave === e.extra.wave &&
        Math.abs(o.lat - e.lat) <= 12.5 && Math.abs(((o.lon - e.lon + 540) % 360) - 180) <= 12.5 / Math.max(0.3, Math.cos((e.lat * Math.PI) / 180)) &&
        (Math.abs(o.mag) > Math.abs(e.mag) || (Math.abs(o.mag) === Math.abs(e.mag) && o.id < e.id)));
      map.getSource('src-calor').setData(fc(events.map((e) => pt(e, {
        anom: e.extra?.mean ?? 0,
        wave: e.extra?.wave && isPeak(e) ? e.extra.wave : '',
        k: Math.min(3, 1 / Math.max(0.33, Math.cos((e.lat * Math.PI) / 180))),
      }))));
      break;
    }
    case 'ar':
      map.getSource('src-ar').setData(fc(events.map((e) => pt(e, { aqi: e.mag }))));
      break;
    case 'ondulacao':
      map.getSource('src-ondulacao').setData(fc(events.map((e) => pt(e, { h: e.mag, dir: e.extra?.dir }))));
      break;
    default:
      map.getSource(`src-${cat}`)?.setData(fc(events.map((e) => pt(e, { alert: e.alert ?? 'green' }))));
  }
}

/** Posição atual de cada tempestade: marcador HTML a rodar. */
export class StormMarkers {
  constructor(map, onClick) { this.map = map; this.onClick = onClick; this.markers = new Map(); }
  update(events, cursor, visible) {
    const keep = new Set();
    if (visible) {
      for (const e of events) {
        const tr = (e.track ?? []).filter((p) => p.time <= cursor);
        const last = tr.at(-1);
        if (!last || (e.extra?.extratropical && last === e.track.at(-1) && cursor - last.time > 9 * 3600e3)) continue; // já se dissipou: fica só o trajeto
        keep.add(e.id);
        let m = this.markers.get(e.id);
        if (!m) {
          const el = document.createElement('div');
          // A rotação fica num elemento interior: animar o próprio marcador apagaria a posição que o MapLibre lhe dá.
          el.className = 'storm-marker';
          const spin = document.createElement('span');
          spin.className = `storm-spin${last.lat < 0 ? ' south' : ''}`;
          spin.textContent = '🌀';
          el.appendChild(spin);
          el.title = e.title;
          el.addEventListener('click', (ev) => { ev.stopPropagation(); this.onClick(e); });
          m = new maplibregl.Marker({ element: el }).setLngLat([last.lon, last.lat]).addTo(this.map);
          this.markers.set(e.id, m);
        } else m.setLngLat([last.lon, last.lat]);
      }
    }
    for (const [id, m] of this.markers) if (!keep.has(id)) { m.remove(); this.markers.delete(id); }
    this.occlude();
  }
  occlude() { occlude(this.map, this.markers.values()); }
}

/** Anéis a pulsar nos sismos recentes e fortes. */
export class PulseMarkers {
  constructor(map) { this.map = map; this.markers = []; }
  update(quakes, cursor, visible) {
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    if (!visible) return;
    const recent = quakes.filter((q) => q.time <= cursor && ((cursor - q.time < 24 * 3600e3 && q.mag >= 4.5) || (cursor - q.time < ALERT_DAYS * 24 * 3600e3 && q.mag >= MAG_MIN)))
      .sort((a, b) => b.mag - a.mag).slice(0, 25);
    for (const q of recent) {
      const el = document.createElement('div');
      el.className = 'pulse';
      el.style.setProperty('--c', q.depth > 70 ? '#ff6b6b' : '#ffb547');
      const s = 10 + (q.mag - 4.5) * 8;
      el.style.width = el.style.height = `${s}px`;
      this.markers.push(new maplibregl.Marker({ element: el }).setLngLat([q.lon, q.lat]).addTo(this.map));
    }
    this.occlude();
  }
  occlude() { occlude(this.map, this.markers); }
}

export function setSelection(map, ev) {
  map.getSource('src-sel').setData(ev ? fc([pt(ev)]) : EMPTY);
}

export function setFeltRings(map, ev) {
  if (!ev) return map.getSource('src-rings').setData(EMPTY);
  const r = feltRadiiKm(ev.mag, ev.depth);
  const feats = [['fraco', r.fraco], ['forte', r.forte], ['danos', r.danos]]
    .filter(([, km]) => km > 1)
    .map(([level, km]) => ({ type: 'Feature', properties: { level }, geometry: circlePolygon(ev.lat, ev.lon, km) }));
  map.getSource('src-rings').setData(fc(feats));
}

export function setArea(map, geojson, color) {
  if (!geojson) return map.getSource('src-area').setData(EMPTY);
  const feats = (geojson.features ?? [geojson]).filter((f) => /Polygon/.test(f.geometry?.type))
    .map((f) => ({ ...f, properties: { ...(f.properties || {}), color } }));
  map.getSource('src-area').setData(fc(feats));
}

export function setNearCircle(map, lat, lon, km) {
  map.getSource('src-near').setData(lat == null ? EMPTY : fc([{ type: 'Feature', properties: {}, geometry: circlePolygon(lat, lon, km) }]));
}

/** Assinala os fenómenos significativos (lista de lib/alerts.js). */
export function setAlerts(map, alerts) {
  const r = (m) => [[2.5, 2.2], [5, 6], [7, 15], [9, 30]].reduce((a, [x, v], i, t) => (m >= x && t[i + 1] ? v + ((t[i + 1][1] - v) * (Math.min(m, t[i + 1][0]) - x)) / (t[i + 1][0] - x) : a), 6);
  map.getSource('src-alerta')?.setData(fc(alerts.map((a) => pt({ ...a.ev, lat: a.lat ?? a.ev.lat, lon: a.lon ?? a.ev.lon }, { label: a.label, level: a.level, r: a.ev.cat === 'sismo' ? r(a.ev.mag) : 12 }))));
}

export function setHistory(map, quakes) {
  map.getSource('src-hist')?.setData(fc((quakes ?? []).map((q) => pt(q, { mag: q.mag, year: String(new Date(q.time).getUTCFullYear()) }))));
}

export function setContextVisible(map, name, on, mode = '_') {
  const groups = CONTEXT_LAYERS[name] ?? {};
  const show = new Set(on ? [...(groups._ ?? []), ...(groups[mode] ?? [])] : []);
  for (const id of new Set(Object.values(groups).flat())) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', show.has(id) ? 'visible' : 'none');
  }
}

export function setStreamlines(map, fcLines) {
  map.getSource('src-stream').setData(fcLines);
}

/** Isotérmicas e mosaicos da temperatura do ar para a grelha atual. */
export function setTemperature(map, isotherms) {
  map.getSource('src-temp-iso').setData(isotherms);
  map.getSource('temp-field')?.setTiles([tempFieldTiles()]);
}

let tempFillShown = null;
/** Temperatura em mancha de cor com isotérmicas brancas (por omissão), ou só isotérmicas coloridas. */
export function setTempFill(map, on, fill) {
  const key = `${on}|${fill}`;
  if (key === tempFillShown) return;
  tempFillShown = key;
  map.setLayoutProperty('temp-field', 'visibility', on && fill ? 'visible' : 'none');
  map.setPaintProperty('temp-iso', 'line-color', fill ? 'rgba(255,255,255,0.7)' : tempColorExpr());
}

export function refreshRainField(map) {
  map.getSource('rain-field')?.setTiles([rainFieldTiles()]);
}

export function refreshCloudField(map) {
  map.getSource('cloud-field')?.setTiles([cloudFieldTiles()]);
}

export function refreshWindField(map) {
  map.getSource('wind-field')?.setTiles([fieldTiles()]);
}

let waveFillShown = null;
/** A altura das ondas: na cor do tracejado (por omissão) ou numa mancha de cor, com o tracejado ciano-claro (opção). */
export function setWaveFill(map, fill) {
  if (fill === waveFillShown) return;
  waveFillShown = fill;
  map.setLayoutProperty('wave-field', 'visibility', fill ? 'visible' : 'none');
  map.setPaintProperty('wave-lines', 'line-color', fill ? '#c7f9ff' : waveColorExpr());
  map.setPaintProperty('wave-arrows', 'icon-color', fill ? '#c7f9ff' : waveColorExpr());
}

let windFillShown = null;
/**
 * A força do vento: na cor das linhas e das setas de sentido (por omissão) ou numa mancha de cor por baixo,
 * com as linhas brancas (opção «Mancha de cor»).
 */
export function setWindFill(map, fill) {
  if (fill === windFillShown) return;
  windFillShown = fill;
  map.setLayoutProperty('wind-field', 'visibility', fill ? 'visible' : 'none');
  map.setPaintProperty('stream-lines', 'line-color', fill ? '#ffffff' : windColorExpr());
  map.setPaintProperty('stream-lines', 'line-opacity', fill
    ? ['interpolate', ['linear'], ['get', 'ws'], 0, 0.35, 30, 0.6, 70, 0.9]
    : ['interpolate', ['linear'], ['get', 'ws'], 0, 0.5, 30, 0.8, 60, 0.95]);
  map.setPaintProperty('stream-arrows', 'icon-color', fill ? '#ffffff' : windColorExpr());
}

export function setWaveLines(map, fcLines) {
  map.getSource('src-wavelines').setData(fcLines);
}

export function refreshWaveField(map) {
  map.getSource('wave-field')?.setTiles([waveFieldTiles()]);
}


export function setWindArrows(map, fcArrows) {
  map.getSource('src-wind').setData(fcArrows);
}

export function setPressureData(map, built, centers) {
  map.getSource('src-isobars').setData(built.isobars);
  map.getSource('src-pcenters').setData(fc(centers.map((e) => pt(e, { kind: e.extra.kind, letter: e.extra.kind === 'alta' ? 'A' : 'B', hpa: Math.round(e.mag) }))));
}

export function setIsotherm(map, fcIso) {
  map.getSource('src-sst-iso').setData(fcIso);
}
