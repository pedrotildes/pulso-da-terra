// Acesso seguro ao localStorage: no Safari com «Bloquear todos os cookies» (ou em modo privado antigo)
// simplesmente usar localStorage lança um erro.
export function getItem(key, fallback = '') {
  try {
    return globalThis.localStorage?.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function setItem(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch { /* sem armazenamento: ignora */ }
}
