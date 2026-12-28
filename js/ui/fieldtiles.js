// Mosaicos gerados na app a partir das grelhas da NOAA (temperatura, vento, ondas, nebulosidade, chuva).
// Na previsão são todos refeitos a cada hora: por isso são grandes (512 px no mapa, 4 vezes menos mosaicos, para
// caberem nos 16 pedidos simultâneos do MapLibre) e seguem já como ImageBitmap, sem passar por PNG.

export const FIELD_TILE = 512; // tamanho no mapa (tileSize da fonte)
export const FIELD_PX = 128; // píxeis calculados por mosaico (as grelhas têm 0,5° ou 1°; o MapLibre suaviza ao ampliar)

/** Regista `nome://versão/z/x/y`. `pixels(z, x, y)` devolve os píxeis RGBA (size²) ou null (mosaico vazio). */
export function registerFieldProtocol(name, pixels, size = FIELD_PX) {
  const re = new RegExp(`^${name}://\\d+/(\\d+)/(\\d+)/(\\d+)`);
  maplibregl.addProtocol(name, async (params) => {
    const m = params.url.match(re);
    const px = m && pixels(...m.slice(1).map(Number));
    return { data: await createImageBitmap(px ? new ImageData(px, size, size) : new ImageData(1, 1)) };
  });
}
