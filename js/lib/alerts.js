// Fenómenos significativos: o que merece ser assinalado no mapa e avisado a quem usa a app.
//
// Critérios:
// - Sismos de magnitude 6,0 ou mais, ou com alerta PAGER laranja/vermelho da USGS (danos ou vítimas prováveis).
// - Ciclones com força de furacão agora (vento ≥ 64 nós, cerca de 119 km/h).
// - Cheias, incêndios e vulcões com alerta laranja ou vermelho do GDACS.
// - Secas só com alerta vermelho: as laranja duram meses e seriam um aviso permanente.
import { DAY, HOUR } from './time.js';

export const ALERT_DAYS = 7;
export const MAG_MIN = 6;
export const WIND_MIN_KT = 64; // categoria 1
const WIND_MAJOR_KT = 96; // categoria 3
const KEEP = 300; // alertas vistos que ficam guardados

const NIVEL = { orange: 'laranja', red: 'vermelho' };
const mag1 = (m) => Math.round(m * 10) / 10;
const fmt1 = (m) => mag1(m).toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kmh = (kt) => Math.round((kt * 1.852) / 5) * 5;
const dia = (t) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' }).replace('.', '');
const ICO = { sismo: '🫨', tempestade: '🌀', cheia: '🌊', incendio: '🔥', vulcao: '🌋', seca: '🏜️' };

/**
 * Alerta de um evento, ou null se não for significativo na data `now`.
 * `key` muda quando o nível sobe, para voltar a avisar. `level`: 2 = significativo, 3 = muito grave.
 */
export function alertOf(ev, now = Date.now()) {
  const base = { ev, icon: ICO[ev.cat] };
  const gdacs = NIVEL[ev.alert];
  if (ev.cat === 'sismo') {
    if (ev.time > now || now - ev.time > ALERT_DAYS * DAY) return null;
    if (!(mag1(ev.mag) >= MAG_MIN) && !gdacs) return null;
    const M = fmt1(ev.mag);
    return { ...base, key: gdacs ? `${ev.id}:${ev.alert}` : ev.id, time: ev.time, level: ev.alert === 'red' || mag1(ev.mag) >= 7 ? 3 : 2,
      value: `M ${M}`, title: `Sismo de magnitude ${M}`, detail: ev.title, note: gdacs ? `alerta ${gdacs} da USGS: danos prováveis` : '', label: `M ${M}\n${dia(ev.time)}` };
  }
  if (ev.cat === 'tempestade') {
    const last = (ev.track ?? []).filter((p) => p.time <= now && p.value != null).at(-1);
    if (!last || now - last.time > 48 * HOUR || last.value < WIND_MIN_KT) return null;
    const major = last.value >= WIND_MAJOR_KT;
    return { ...base, key: major ? `${ev.id}:3` : ev.id, time: last.time, level: major ? 3 : 2, lat: last.lat, lon: last.lon,
      value: `${kmh(last.value)} km/h`, title: ev.title, detail: `Ventos de cerca de ${kmh(last.value)} km/h`, note: 'força de furacão', label: `${kmh(last.value)} km/h` };
  }
  if (!ICO[ev.cat] || !gdacs || (ev.cat === 'seca' && ev.alert !== 'red')) return null;
  if (ev.time > now || (ev.end ?? ev.time) < now - ALERT_DAYS * DAY) return null;
  return { ...base, key: `${ev.id}:${ev.alert}`, time: ev.time, level: ev.alert === 'red' ? 3 : 2,
    value: '', title: ev.title, detail: ev.extra?.severity ?? '', note: `alerta ${gdacs} do GDACS`, label: `Alerta ${gdacs}` };
}

/** Alertas em vigor, do mais recente para o mais antigo. */
export function significant(events, now = Date.now()) {
  return Object.values(events).flat().map((e) => alertOf(e, now)).filter(Boolean).sort((a, b) => b.time - a.time);
}

/** O alerta a mostrar primeiro: o mais grave e, entre iguais, o mais recente. */
export const headline = (alerts) => [...alerts].sort((a, b) => b.level - a.level || b.time - a.time)[0] ?? null;

/** Registo dos alertas já vistos neste aparelho. */
export class SeenAlerts {
  constructor(get, set) {
    this.set = set;
    let ids = [];
    try { ids = JSON.parse(get() || '[]'); } catch { /* registo estragado: recomeça */ }
    this.ids = new Set(Array.isArray(ids) ? ids : []);
  }
  unseen(alerts) { return alerts.filter((a) => !this.ids.has(a.key)); }
  mark(alerts) {
    for (const a of alerts) { this.ids.delete(a.key); this.ids.add(a.key); }
    this.ids = new Set([...this.ids].slice(-KEEP));
    this.set(JSON.stringify([...this.ids]));
  }
}
