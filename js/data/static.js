import { fetchJSON } from './fetch.js';
import { countryPT } from '../lib/countries.js';

/** Dados de referência gerados por tools/build_static_data.py */
export async function loadStatic(base = './data/') {
  const [plates, volcanoes, grid, cities] = await Promise.all(
    ['plates', 'volcanoes', 'grid', 'cities'].map((n) => fetchJSON(`${base}${n}.json`, { source: `data/${n}.json` })),
  );
  return { plates, volcanoes, grid, cities: cities.rows };
}

/** Converte a lista de vulcões do Holocénico em GeoJSON. */
export function volcanoesGeoJSON(volcanoes) {
  return {
    type: 'FeatureCollection',
    features: volcanoes.rows.map(([name, country, lat, lon, type, elev, last, setting, vnum]) => ({
      type: 'Feature',
      properties: { name, country: countryPT(country), type, elev, last: last ?? null, setting, vnum },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    })),
  };
}
