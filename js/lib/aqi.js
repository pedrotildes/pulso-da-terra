// Índice Europeu de Qualidade do Ar (EAQI), escalas da Agência Europeia do Ambiente.
const LEVELS = [
  { max: 20, label: 'Bom', color: '#4fd1c5' },
  { max: 40, label: 'Razoável', color: '#7ed957' },
  { max: 60, label: 'Moderado', color: '#f6e05e' },
  { max: 80, label: 'Mau', color: '#f6993f' },
  { max: 100, label: 'Muito mau', color: '#e3342f' },
  { max: Infinity, label: 'Extremamente mau', color: '#9f1f9b' },
];

export function eaqiCategory(v) {
  if (v == null || Number.isNaN(v)) return { label: 'Sem dados', color: '#718096' };
  return LEVELS.find((l) => v <= l.max);
}

export const EAQI_LEVELS = LEVELS;
