import { URLS } from '../config.js';
import { fetchJSON } from './fetch.js';

// Áreas de aviso do IPMA (distritos e grupos de ilhas), com um ponto de referência.
export const IPMA_AREAS = {
  AVR: ['Aveiro', 40.64, -8.65], BJA: ['Beja', 38.02, -7.86], BRG: ['Braga', 41.55, -8.42],
  BGC: ['Bragança', 41.81, -6.76], CBO: ['Castelo Branco', 39.82, -7.49], CBR: ['Coimbra', 40.21, -8.43],
  EVR: ['Évora', 38.57, -7.91], FAR: ['Faro', 37.02, -7.93], GDA: ['Guarda', 40.54, -7.27],
  LRA: ['Leiria', 39.74, -8.81], LSB: ['Lisboa', 38.72, -9.14], PTG: ['Portalegre', 39.29, -7.43],
  PTO: ['Porto', 41.15, -8.61], STM: ['Santarém', 39.24, -8.69], STB: ['Setúbal', 38.52, -8.89],
  VCT: ['Viana do Castelo', 41.69, -8.83], VRL: ['Vila Real', 41.3, -7.74], VIS: ['Viseu', 40.66, -7.91],
  MCN: ['Madeira — costa norte', 32.83, -17.0], MCS: ['Madeira — costa sul', 32.65, -16.95],
  MRM: ['Madeira — regiões montanhosas', 32.75, -16.95], MPS: ['Porto Santo', 33.07, -16.34],
  AOR: ['Açores — grupo oriental', 37.75, -25.5], ACE: ['Açores — grupo central', 38.6, -27.8],
  AOC: ['Açores — grupo ocidental', 39.45, -31.15],
};

export const LEVEL_PT = { yellow: 'Amarelo', orange: 'Laranja', red: 'Vermelho', green: 'Verde' };
const LEVEL_RANK = { green: 0, yellow: 1, orange: 2, red: 3 };

export function normalizeIpma(list, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .filter((w) => w.awarenessLevelID && w.awarenessLevelID !== 'green' && IPMA_AREAS[w.idAreaAviso])
    .filter((w) => Date.parse(w.endTime) >= now)
    .map((w) => {
      const [name, lat, lon] = IPMA_AREAS[w.idAreaAviso];
      return {
        area: w.idAreaAviso, name, lat, lon,
        type: w.awarenessTypeName,
        level: w.awarenessLevelID,
        levelPT: LEVEL_PT[w.awarenessLevelID] || w.awarenessLevelID,
        rank: LEVEL_RANK[w.awarenessLevelID] ?? 0,
        start: Date.parse(w.startTime), end: Date.parse(w.endTime),
        text: w.text || '',
      };
    })
    .sort((a, b) => b.rank - a.rank || a.start - b.start);
}

export async function loadIpmaWarnings() {
  return normalizeIpma(await fetchJSON(URLS.ipma, { source: 'IPMA', ttlMs: 10 * 60e3 }));
}
