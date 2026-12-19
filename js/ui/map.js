/* global maplibregl */
import { URLS } from '../config.js';

const LABEL_LAYERS = [
  {
    id: 'borders', type: 'line', source: 'ofm', 'source-layer': 'boundary', minzoom: 1,
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': 'rgba(220,235,255,0.28)', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.1] },
  },
  {
    id: 'ocean-names', type: 'symbol', source: 'ofm', 'source-layer': 'water_name', minzoom: 1.2,
    filter: ['match', ['get', 'class'], ['ocean'], true, false],
    layout: { 'text-field': ['coalesce', ['get', 'name:pt'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-letter-spacing': 0.25, 'text-max-width': 6 },
    paint: { 'text-color': 'rgba(143,184,222,0.8)', 'text-halo-color': 'rgba(2,6,13,0.6)', 'text-halo-width': 1 },
  },
  {
    id: 'country-names', type: 'symbol', source: 'ofm', 'source-layer': 'place', minzoom: 1.8,
    filter: ['==', ['get', 'class'], 'country'],
    layout: { 'text-field': ['coalesce', ['get', 'name:pt'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 5, 14], 'text-max-width': 7, 'text-letter-spacing': 0.04 },
    paint: { 'text-color': 'rgba(230,238,250,0.85)', 'text-halo-color': 'rgba(2,6,13,0.85)', 'text-halo-width': 1.3 },
  },
  {
    id: 'city-names', type: 'symbol', source: 'ofm', 'source-layer': 'place', minzoom: 3.6,
    filter: ['match', ['get', 'class'], ['city'], true, false],
    layout: { 'text-field': ['coalesce', ['get', 'name:pt'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 8, 13], 'text-max-width': 8 },
    paint: { 'text-color': 'rgba(200,214,232,0.85)', 'text-halo-color': 'rgba(2,6,13,0.85)', 'text-halo-width': 1.2 },
  },
];

async function loadTileJSON(url) {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export async function createMap(container) {
  // Pede o TileJSON antes de criar o mapa (evita pedidos de mosaicos antes de a fonte estar pronta).
  const tj = await loadTileJSON(URLS.openfreemap);
  const small = window.innerWidth < 760;
  const map = new maplibregl.Map({
    container,
    style: {
      version: 8,
      projection: { type: 'globe' },
      glyphs: URLS.glyphs,
      sky: {
        'sky-color': '#0a1a33',
        'horizon-color': '#3a86d1',
        'fog-color': '#0b1a2e',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.5,
        'fog-ground-blend': 0.6,
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
      },
      sources: {
        bluemarble: {
          type: 'raster', tiles: [URLS.gibsBlueMarble], tileSize: 256, maxzoom: 8,
          attribution: 'Imagem: NASA Blue Marble (GIBS)',
        },
        ...(tj?.tiles ? { ofm: { type: 'vector', tiles: tj.tiles, minzoom: tj.minzoom ?? 0, maxzoom: tj.maxzoom ?? 14, attribution: '© OpenStreetMap · OpenFreeMap' } } : {}),
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#061224' } },
        {
          id: 'bluemarble', type: 'raster', source: 'bluemarble',
          paint: { 'raster-brightness-max': 0.62, 'raster-saturation': -0.12, 'raster-contrast': 0.12, 'raster-fade-duration': 250 },
        },
        ...(tj?.tiles ? LABEL_LAYERS : []),
      ],
    },
    center: [-18, 26],
    zoom: small ? 0.6 : 1.55,
    minZoom: 0.3,
    maxZoom: 11,
    maxPitch: 60,
    attributionControl: { compact: true },
    // Nos iPhones (ecrãs 3×) o desenho a 3× gasta muita memória gráfica e o Safari pode fechar a página:
    // limitamos a 2×. A imagem do mapa para a Captura é lida no momento do desenho (ver capture.js).
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    canvasContextAttributes: { antialias: true },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  map.on('error', (e) => console.warn('Mapa:', e.error?.message || e));
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o mapa demorou demasiado a carregar')), 30000);
    map.once('load', () => { clearTimeout(t); resolve(map); });
  });
}

/** Rotação lenta do globo até o utilizador tocar no mapa. */
export function startSpin(map) {
  let spinning = true;
  const stop = () => { spinning = false; };
  ['mousedown', 'touchstart', 'wheel', 'dragstart'].forEach((t) => map.on(t, stop));
  const step = () => {
    if (!spinning) return;
    if (!map.isMoving() && map.getZoom() < 3) {
      const c = map.getCenter();
      map.easeTo({ center: [c.lng + 4, c.lat], duration: 1000, easing: (t) => t });
    }
  };
  map.on('moveend', step);
  step();
  return stop;
}
