// Ligações partilháveis: o estado essencial vai no fim do endereço (#...).
// Exemplos: #e=us-abc123 · #historia=acores&passo=2 · #m=-28.00,38.60,5.2&l=sismo,vulcao&c=pressao&p=1&t=30d

export function readHash(hash = location.hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const list = (k) => (q.get(k) ? q.get(k).split(',').filter(Boolean) : null);
  const m = q.get('m')?.split(',').map(Number);
  return {
    e: q.get('e'),
    historia: q.get('historia'),
    passo: q.has('passo') ? Math.max(0, (parseInt(q.get('passo'), 10) || 1) - 1) : 0,
    m: m && m.length === 3 && m.every(Number.isFinite) ? { lon: m[0], lat: m[1], zoom: m[2] } : null,
    l: q.has('l') ? (list('l') ?? []) : null, // `l=` vazio: nenhum fenómeno ligado
    c: list('c'),
    p: q.get('p') === '1',
    t: ['24h', '7d', '30d'].includes(q.get('t')) ? q.get('t') : null,
    vm: q.get('vm') === '1', // vento com mancha de cor
    om: q.get('om') === '1', // ondas com mancha de cor
    ti: q.get('ti') === '1', // temperatura do ar só com isotérmicas
  };
}

/** Constrói o #... a partir do estado atual. */
export function buildHash({ story, step, eventId, center, zoom, layers, ctx, plates, range, windFill, waveFill, tempLines }) {
  const q = new URLSearchParams();
  if (story) {
    q.set('historia', story);
    q.set('passo', String(step + 1));
  } else {
    if (eventId) q.set('e', eventId);
    if (center) q.set('m', `${center.lng.toFixed(2)},${center.lat.toFixed(2)},${zoom.toFixed(1)}`);
    if (layers) q.set('l', layers.join(','));
    if (ctx?.length) q.set('c', ctx.join(','));
    if (plates) q.set('p', '1');
    if (range && range !== '7d') q.set('t', range);
    if (windFill) q.set('vm', '1');
    if (waveFill) q.set('om', '1');
    if (tempLines) q.set('ti', '1');
  }
  return `#${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}

export function writeHash(hash) {
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

/** Copia o endereço atual; devolve true se conseguiu. */
// A cópia começa logo (de forma síncrona) para o Safari a aceitar como parte do toque.
export function copyLink(text = location.href) {
  const legacy = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* sem suporte */ }
    ta.remove();
    return ok;
  };
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true, () => legacy());
  }
  return Promise.resolve(legacy());
}
