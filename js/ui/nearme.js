export const PRESETS = [
  ['Lisboa', 38.72, -9.14], ['Porto', 41.15, -8.61], ['Coimbra', 40.21, -8.43], ['Faro', 37.02, -7.93],
  ['Funchal (Madeira)', 32.65, -16.91], ['Ponta Delgada (São Miguel)', 37.74, -25.67],
  ['Angra do Heroísmo (Terceira)', 38.65, -27.22], ['Horta (Faial)', 38.53, -28.63],
];

export function inPortugal(lat, lon) {
  return (lat >= 36.8 && lat <= 42.3 && lon >= -9.7 && lon <= -6.0) ||
    (lat >= 32.3 && lat <= 33.3 && lon >= -17.4 && lon <= -16.2) ||
    (lat >= 36.8 && lat <= 39.9 && lon >= -31.5 && lon <= -24.8);
}

/** Pede a localização ao browser; devolve null se recusada ou indisponível. */
export function locate(timeoutMs = 9000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60e3 },
    );
  });
}

export function presetChooserHTML(msg) {
  return `<div style="--c:#4ade80">
    <div class="p-kicker"><span class="big">📍</span>Perto de mim</div>
    <h2 class="p-title">Escolhe um local</h2>
    <p class="muted">${msg}</p>
    <div class="chips" style="margin-top:12px">${PRESETS.map(([n], i) => `<button type="button" class="chip" data-preset="${i}">${n}</button>`).join('')}</div>
  </div>`;
}
