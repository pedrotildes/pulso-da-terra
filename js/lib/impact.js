// Comparador de impacto dos sismos.
export const J_PER_TNT_TON = 4.184e9;
export const J_HIROSHIMA = 6.3e13; // ~15 quilotoneladas
export const J_PT_ELECTRIC_HOUR = 2.1e13; // ~51 TWh/ano de consumo elétrico em Portugal ÷ 8760 h
export const J_HOUSEHOLD_YEAR = 9e9; // ~2500 kWh: uma casa portuguesa num ano
export const J_LIGHTNING = 1e9; // um relâmpago típico

/** Energia sísmica irradiada (Gutenberg–Richter): log10 E = 1.5 M + 4.8 */
export function quakeEnergyJ(M) {
  return 10 ** (1.5 * M + 4.8);
}

export function compareEnergy(M) {
  const E = quakeEnergyJ(M);
  return {
    joules: E,
    tntTons: E / J_PER_TNT_TON,
    hiroshimas: E / J_HIROSHIMA,
    ptElectricHours: E / J_PT_ELECTRIC_HOUR,
    householdYears: E / J_HOUSEHOLD_YEAR,
    lightnings: E / J_LIGHTNING,
    /** quantas vezes mais energia do que um sismo de magnitude m */
    vsM: (m) => 10 ** (1.5 * (M - m)),
  };
}

/**
 * Raios (km, à superfície) onde a intensidade estimada é III (sentido levemente),
 * V (sentido por todos) e VII (danos possíveis). Relação simplificada e didática:
 * I = 4.3 + M − 3·log10(R), com R = distância hipocentral (km).
 */
export function feltRadiiKm(M, depthKm = 10) {
  const radius = (I) => {
    const R = 10 ** ((4.3 + M - I) / 3);
    const h = Math.max(0, depthKm || 0);
    return R <= h ? 0 : Math.sqrt(R * R - h * h);
  };
  return { fraco: radius(3), forte: radius(5), danos: radius(7) };
}

/** Formata números grandes em português (ex.: 15 000, 2,3 mil milhões). */
export function fmtBig(n) {
  if (!isFinite(n)) return '—';
  const abs = Math.abs(n);
  const f = (v, d = 1) => v.toLocaleString('pt-PT', { maximumFractionDigits: d });
  if (abs >= 1e12) return `${f(n / 1e12)} biliões`;
  if (abs >= 1e9) return `${f(n / 1e9)} mil milhões`;
  if (abs >= 1e6) return `${f(n / 1e6)} milhões`;
  if (abs >= 1e4) return f(Math.round(n), 0);
  if (abs >= 10) return f(n, 0);
  if (abs >= 0.1) return f(n, 1);
  return f(n, 3);
}
