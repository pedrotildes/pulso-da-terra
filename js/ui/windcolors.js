// A força do vento na cor das linhas de corrente, das setas de sentido e das partículas animadas (km/h).
// Branco com vento fraco e cores quentes com vento forte: lê-se sem mancha de cor por baixo e
// distingue-se das cores frias da chuva (verdes, azuis e violetas).

export const WIND_COLORS = [
  [0, '#cbd5e1'], // calmo: branco acinzentado
  [15, '#f8fafc'], // fraco: branco
  [30, '#fde68a'], // moderado: amarelo-claro
  [45, '#facc15'], // fresco: amarelo
  [60, '#fb923c'], // forte: laranja
  [80, '#ef4444'], // muito forte: vermelho
  [105, '#e879f9'], // tempestade: magenta
];

/** Expressão do MapLibre: a cor pela propriedade `prop` (km/h). */
export const windColorExpr = (prop = 'ws') => ['interpolate', ['linear'], ['get', prop], ...WIND_COLORS.flat()];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** A cor (r, g, b) para uma velocidade em km/h, interpolada entre as paragens. */
export function windRGB(kmh) {
  const S = WIND_COLORS;
  if (!(kmh > S[0][0])) return hex(S[0][1]);
  for (let i = 1; i < S.length; i++) {
    if (kmh <= S[i][0]) {
      const t = (kmh - S[i - 1][0]) / (S[i][0] - S[i - 1][0]);
      const a = hex(S[i - 1][1]), b = hex(S[i][1]);
      return a.map((v, k) => Math.round(v + (b[k] - v) * t));
    }
  }
  return hex(S.at(-1)[1]);
}

/** Classes das partículas: limites em km/h e uma cor (com opacidade) por classe; o vento fraco fica mais discreto. */
export const PARTICLE_BREAKS_KMH = [10, 22, 37, 52, 70, 92];
const MIDDLE = [5, 16, 30, 45, 61, 81, 105];
const ALPHA = [0.45, 0.6, 0.75, 0.85, 0.9, 0.95, 1];
export const PARTICLE_COLORS = MIDDLE.map((v, i) => `rgba(${windRGB(v).join(',')},${ALPHA[i]})`);
