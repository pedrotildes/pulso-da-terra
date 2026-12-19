// Deteção simplificada (didática) de vagas de calor e de frio.
// Critério: ≥ 3 dias seguidos com a temperatura média diária ≥ 5 °C acima (calor)
// ou abaixo (frio) do normal de 1991–2020 para essa altura do ano.
// (O IPMA, por exemplo, usa 6 dias e a temperatura máxima para definir vaga de calor.)
export const WAVE_ANOM = 5;
export const WAVE_DAYS = 3;
const MONTH = 30.4375;

/** Valor normal para uma data, interpolando entre os meios dos meses. */
export function normalForDate(monthly, date) {
  const d = date instanceof Date ? date : new Date(date);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const doy = (d.getTime() - start) / 86400e3; // 0 = 1 jan
  const pos = doy / MONTH - 0.5; // 0 = meio de janeiro
  const i0 = Math.floor(pos);
  const f = pos - i0;
  const a = monthly[(i0 + 12) % 12];
  const b = monthly[(i0 + 13) % 12];
  return a + (b - a) * f;
}

/**
 * @param days {date:string|number, tmean:number}[]
 * @param normals temperatura média mensal normal [12]
 * @returns {{kind:'calor'|'frio'|null, peak:number, run:number, anoms:number[], mean:number}}
 */
export function detectWave(days, normals) {
  const anoms = days.map((d) => {
    const date = new Date(typeof d.date === 'number' ? d.date : `${d.date}T12:00:00Z`);
    return d.tmean == null ? 0 : d.tmean - normalForDate(normals, date);
  });
  const longestRun = (pred) => {
    let best = { run: 0, peak: 0 }, run = 0, peak = 0;
    for (const a of anoms) {
      if (pred(a)) {
        run++;
        peak = Math.max(peak, Math.abs(a));
        if (run > best.run || (run === best.run && peak > best.peak)) best = { run, peak };
      } else {
        run = 0;
        peak = 0;
      }
    }
    return best;
  };
  const mean = anoms.length ? anoms.reduce((s, a) => s + a, 0) / anoms.length : 0;
  const hot = longestRun((a) => a >= WAVE_ANOM);
  const cold = longestRun((a) => a <= -WAVE_ANOM);
  const hotOk = hot.run >= WAVE_DAYS, coldOk = cold.run >= WAVE_DAYS;
  if (hotOk && (!coldOk || hot.peak >= cold.peak)) return { kind: 'calor', peak: hot.peak, run: hot.run, anoms, mean };
  if (coldOk) return { kind: 'frio', peak: -cold.peak, run: cold.run, anoms, mean };
  return { kind: null, peak: 0, run: 0, anoms, mean };
}
