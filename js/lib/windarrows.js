// Setas de vento com densidade que se adapta ao zoom (sempre um número parecido de setas no ecrã).
const SNAP = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12];

/** Espaçamento (graus) para ~gapPx píxeis entre setas no zoom indicado. */
export function arrowSpacing(zoom, gapPx = 42) {
  const degPerPx = 360 / (512 * 2 ** zoom);
  const want = gapPx * degPerPx;
  return SNAP.find((s) => s >= want) ?? SNAP.at(-1);
}

/** Direção de onde o vento sopra (graus, 0 = norte) a partir de u, v. */
export function windFrom(u, v) {
  return ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
}

/**
 * @param grid MeteoGrid com wind(lat, lon)
 * @param view { zoom, west, east, south, north } (graus); sem limites = globo inteiro
 * @returns GeoJSON FeatureCollection de pontos com ws (km/h) e wd (de onde sopra)
 */
export function windArrows(grid, { zoom, west = -180, east = 180, south = -75, north = 75 }, maxCount = 2500) {
  const sp = arrowSpacing(zoom);
  const feats = [];
  const s = Math.max(-80, Math.floor(south / sp) * sp), n = Math.min(80, north);
  for (let lat = s; lat <= n && feats.length < maxCount; lat += sp) {
    const lonStep = SNAP.find((x) => x >= sp / Math.max(0.3, Math.cos((lat * Math.PI) / 180))) ?? 12;
    const w0 = Math.floor(west / lonStep) * lonStep;
    const span = east >= west ? east - w0 : east + 360 - w0;
    for (let k = 0; k * lonStep <= span && feats.length < maxCount; k++) {
      let lon = w0 + k * lonStep;
      if (lon >= 180) lon -= 360;
      const [u, v] = grid.wind(lat, lon);
      const ws = Math.hypot(u, v) * 3.6;
      feats.push({ type: 'Feature', properties: { ws, wd: windFrom(u, v) }, geometry: { type: 'Point', coordinates: [lon, lat] } });
    }
  }
  return { type: 'FeatureCollection', features: feats };
}
