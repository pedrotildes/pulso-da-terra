export class SourceError extends Error {
  constructor(source, message) {
    super(`${source}: ${message}`);
    this.source = source;
  }
}

const memo = new Map();

/**
 * fetch + JSON com limite de tempo e cache (memória + localStorage) por ttlMs.
 * Lança SourceError se a fonte falhar.
 */
export async function fetchJSON(url, { source = 'fonte', timeoutMs = 25000, ttlMs = 0 } = {}) {
  const key = `fn-cache:${url}`;
  if (ttlMs) {
    const m = memo.get(key);
    if (m && Date.now() - m.t < ttlMs) return m.data;
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.t < ttlMs) {
          memo.set(key, c);
          return c.data;
        }
      }
    } catch { /* cache indisponível */ }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch (e) {
    throw new SourceError(source, e.name === 'AbortError' ? 'sem resposta (tempo esgotado)' : 'sem ligação');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new SourceError(source, `erro ${res.status}`);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new SourceError(source, 'resposta inválida');
  }
  if (ttlMs) {
    const entry = { t: Date.now(), data };
    memo.set(key, entry);
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(entry));
    } catch { /* quota excedida: fica só em memória */ }
  }
  return data;
}

/** Divide uma lista em pedaços de n elementos. */
export const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
