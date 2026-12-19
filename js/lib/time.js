export const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;

export function timeAgo(ms, now = Date.now()) {
  const d = now - ms;
  if (d < 0) {
    const f = -d;
    if (f < HOUR) return `daqui a ${Math.round(f / MIN)} min`;
    if (f < DAY) return `daqui a ${Math.round(f / HOUR)} h`;
    const n = Math.round(f / DAY);
    return `daqui a ${n} ${n === 1 ? 'dia' : 'dias'}`;
  }
  if (d < MIN) return 'agora mesmo';
  if (d < HOUR) return `há ${Math.round(d / MIN)} min`;
  if (d < DAY) return `há ${Math.round(d / HOUR)} h`;
  const n = Math.round(d / DAY);
  return `há ${n} ${n === 1 ? 'dia' : 'dias'}`;
}

/** O evento está ativo em algum momento de [start, end]? */
export function inWindow(ev, start, end) {
  const s = ev.time;
  const e = ev.end ?? ev.time;
  return s <= end && e >= start;
}

const dtf = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const df = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });

export const fmtDateTime = (ms) => dtf.format(new Date(ms));
export const fmtDate = (ms) => df.format(new Date(ms));
export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
