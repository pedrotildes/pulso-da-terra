// Animações de chuva por imagens sucessivas:
// - Radar (RainViewer): últimos ~80 min, a cada 10 min, só onde há radares. Uso pessoal/educativo, com crédito.
// - Satélite (NASA GPM IMERG, meia em meia hora): últimas 3 horas disponíveis (~6 h de atraso), no mundo inteiro.
import { URLS } from '../config.js';
import { fetchJSON } from '../data/fetch.js';

const IMERG_WMS = (iso, size = 256, bbox = '{bbox-epsg-3857}') =>
  'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0' +
  `&LAYERS=IMERG_Precipitation_Rate_30min&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&WIDTH=${size}&HEIGHT=${size}&BBOX=${bbox}&TIME=${iso}`;
const WORLD = '-20037508,-20037508,20037508,20037508';

/** Frames do radar RainViewer: [{tiles, time}] */
export async function radarFrames(n = 6) {
  const meta = await fetchJSON(URLS.rainviewer, { source: 'RainViewer', ttlMs: 5 * 60e3 });
  const past = (meta.radar?.past ?? []).slice(-n);
  if (!past.length) throw new Error('Radar indisponível de momento');
  // O RainViewer envia sempre o esquema «Universal Blue»; raincolors.js repinta-o em tons frios.
  const host = meta.host.replace(/^https?:\/\//, '');
  // Mosaicos de 512 px: 4 vezes menos pedidos (o RainViewer limita os pedidos por minuto e por rede).
  return past.map((f) => ({ tiles: `chuvaradar://${host}${f.path}/512/{z}/{x}/{y}/2/1_0.png`, tileSize: 512, time: f.time * 1000 }));
}

/** Meias horas candidatas (mais recente primeiro), a partir de `lagH` horas atrás. */
export function halfHours(now, lagH, count) {
  const start = Math.floor((now - lagH * 3600e3) / 1800e3) * 1800e3;
  return Array.from({ length: count }, (_, k) => start - k * 1800e3);
}

/** Frames da chuva por satélite: procura a meia hora mais recente já publicada e usa as 6 anteriores. */
export async function imergFrames(n = 6, now = Date.now()) {
  for (const t of halfHours(now, 3.5, 14)) {
    const iso = new Date(t).toISOString().slice(0, 19) + 'Z';
    try {
      const r = await fetch(IMERG_WMS(iso, 256, WORLD));
      const b = r.ok ? await r.blob() : null;
      if (b && b.size > 1500) { // uma imagem vazia (ainda não publicada) tem poucas centenas de bytes
        return Array.from({ length: n }, (_, k) => t - (n - 1 - k) * 1800e3)
          .map((time) => ({ tiles: IMERG_WMS(new Date(time).toISOString().slice(0, 19) + 'Z').replace('https://', 'chuvasat://'), time }));
      }
    } catch { /* tenta a meia hora anterior */ }
  }
  throw new Error('Chuva por satélite indisponível de momento');
}

export class RasterLoop {
  constructor(map, { prefix, loadFrames, attribution, interval = 650, opacity = 0.85, onFrame, maxzoom = 7, minzoom = 0, refreshMs = 10 * 60e3, before = 'plates-glow' }) {
    Object.assign(this, { map, prefix, loadFrames, attribution, interval, opacity, onFrame, maxzoom, minzoom, refreshMs, before });
    this.ids = [];
    this.times = [];
    this.pending = []; // imagens novas a descarregar, ainda fora da animação
    this.timer = null;
    this.starting = false;
    this.loadedAt = 0;
  }

  addFrame(f) {
    const id = `${this.prefix}-${f.time}`;
    this.map.addSource(id, { type: 'raster', tiles: [f.tiles], tileSize: f.tileSize ?? 256, maxzoom: this.maxzoom, attribution: this.attribution });
    this.map.addLayer({ id, type: 'raster', source: id, minzoom: this.minzoom, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 250 }, 'raster-fade-duration': 0 } }, this.before);
    return id;
  }

  removeFrame(id) {
    if (this.map.getLayer(id)) this.map.removeLayer(id);
    if (this.map.getSource(id)) this.map.removeSource(id);
  }

  /** Junta só as imagens que ainda não tem e tira as que saíram da lista; as outras ficam como estão. */
  async load({ waitMs = 0 } = {}) {
    const frames = await this.loadFrames();
    const have = new Map(this.times.map((t, k) => [t, this.ids[k]]));
    const added = frames.filter((f) => !have.has(f.time));
    this.pending = added.map((f) => { const id = this.addFrame(f); have.set(f.time, id); return id; });
    // com a animação a correr, as novas só entram depois de descarregadas (ou ao fim de waitMs)
    for (let t = 0; t < waitMs && this.wanted && this.pending.some((id) => !this.map.isSourceLoaded(id)); t += 250) await new Promise((r) => setTimeout(r, 250));
    const shown = this.times[this.i], keep = new Set(frames.map((f) => f.time));
    this.ids.filter((id, k) => !keep.has(this.times[k])).forEach((id) => this.removeFrame(id));
    this.times = frames.map((f) => f.time);
    this.ids = this.times.map((t) => have.get(t));
    this.pending = [];
    this.i = Math.max(0, this.times.indexOf(shown));
    this.loadedAt = Date.now();
    return added.length;
  }

  /** Procura imagens novas sem parar a animação. Devolve false se a fonte falhou (ficam as que já havia). */
  async refresh() {
    if (!this.timer || this.starting || this.refreshing || Date.now() - this.loadedAt < this.refreshMs) return true;
    this.refreshing = true;
    try {
      const n = await this.load({ waitMs: 10e3 });
      this.setVisible(!!this.timer);
      if (n && this.timer) this.show(this.i);
      return true;
    } catch (e) {
      console.warn(e);
      return false;
    } finally {
      this.refreshing = false;
    }
  }

  async start() {
    this.wanted = true;
    if (this.timer || this.starting) return;
    if (this.refreshing) { // desligada e ligada a meio de uma procura: espera que acabe
      while (this.refreshing) await new Promise((r) => setTimeout(r, 100));
      return this.wanted ? this.start() : undefined;
    }
    this.starting = true;
    try {
      if (!this.ids.length || Date.now() - this.loadedAt > this.refreshMs) await this.load();
      if (!this.wanted) return this.setVisible(false); // desligada enquanto descarregava
      this.setVisible(true);
      this.i = this.ids.length - 1;
      this.show(this.i);
      let pause = 0;
      this.timer = setInterval(() => {
        if (pause-- > 0) return;
        this.i = (this.i + 1) % this.ids.length;
        if (this.i === this.ids.length - 1) pause = 2; // fica um pouco mais na imagem mais recente
        this.show(this.i);
      }, this.interval);
    } catch (e) {
      this.wanted = false; // pode voltar a ser ligada
      throw e;
    } finally {
      this.starting = false;
    }
  }

  show(k) {
    this.ids.forEach((id, n) => this.map.getLayer(id) && this.map.setPaintProperty(id, 'raster-opacity', n === k ? this.opacity : 0));
    this.onFrame?.(this.times[k], k === this.ids.length - 1);
  }

  /** Escondidas, as imagens deixam mesmo de descarregar (com opacidade 0 continuavam, e atrasavam as outras camadas). */
  setVisible(on) {
    [...this.ids, ...this.pending].forEach((id) => this.map.getLayer(id) && this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  }

  stop() {
    this.wanted = false;
    clearInterval(this.timer);
    this.timer = null;
    this.setVisible(false);
  }
}
