// Vento animado: partículas que seguem o vento por cima do mapa (como no Windy / earth.nullschool).
// Desenho num <canvas> 2D sobreposto; cada partícula avança alguns píxeis por fotograma na direção do vento.

import { PARTICLE_BREAKS_KMH, PARTICLE_COLORS } from './windcolors.js';

// A cor de cada partícula mostra a força do vento (branco, fraco → amarelo, laranja, vermelho, magenta, forte).
// Com a opção «Mancha de cor» a força está nas cores por baixo e as partículas ficam brancas (mais opacas com vento forte).
const COLORS = PARTICLE_COLORS;
const WHITE = [0.35, 0.45, 0.55, 0.7, 0.8, 0.9, 1].map((a) => `rgba(255,255,255,${a})`);
const BREAKS = PARTICLE_BREAKS_KMH.map((k) => k / 3.6); // km/h → m/s (a grelha está em m/s)
const R = Math.PI / 180;

/** Passo de uma partícula: devolve a nova posição (graus) para um avanço de px píxeis no zoom dado. */
export function advect(lat, lon, u, v, zoom, pxPerFrame) {
  const speed = Math.hypot(u, v);
  if (speed < 1e-6) return [lat, lon];
  const degPerPx = 360 / (512 * 2 ** zoom);
  const step = pxPerFrame * degPerPx;
  const nlat = lat + (v / speed) * step;
  let nlon = lon + ((u / speed) * step) / Math.max(0.2, Math.cos(lat * R));
  if (nlon > 180) nlon -= 360;
  if (nlon < -180) nlon += 360;
  return [nlat, nlon];
}

export class WindParticles {
  constructor(map) {
    this.map = map;
    this.grid = null;
    this.on = false;
    this.moving = false;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'wind-canvas';
    const cc = map.getCanvasContainer();
    cc.insertBefore(this.canvas, map.getCanvas().nextSibling);
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    map.on('movestart', () => { this.moving = true; });
    map.on('moveend', () => { this.moving = false; this.clear(); this.respawnAll(); });
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  resize() {
    const c = this.map.getCanvas();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = c.clientWidth; this.h = c.clientHeight;
    this.canvas.width = this.w * this.dpr; this.canvas.height = this.h * this.dpr;
    this.canvas.style.width = `${this.w}px`; this.canvas.style.height = `${this.h}px`;
    this.count = Math.round(Math.min(3500, Math.max(700, (this.w * this.h) / 330)));
    if (this.particles) this.respawnAll();
  }

  setGrid(grid) { this.grid = grid; }

  setColored(colored) { this.colors = colored ? COLORS : WHITE; }

  start() {
    if (this.on || !this.grid) return;
    this.on = true;
    this.canvas.hidden = false;
    this.respawnAll();
    const loop = () => {
      if (!this.on) return;
      if (!document.hidden) this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.on = false;
    cancelAnimationFrame(this.raf);
    this.clear();
    this.canvas.hidden = true;
  }

  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  /** Vetor unitário do centro do mapa (para saber se um ponto está do lado visível do globo). */
  centerVec() {
    const c = this.map.getCenter();
    const la = c.lat * R, lo = c.lng * R;
    return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  }

  visible(lat, lon, cv) {
    if (this.map.getProjection?.()?.type === 'mercator') return true;
    const la = lat * R, lo = lon * R;
    return Math.cos(la) * Math.cos(lo) * cv[0] + Math.cos(la) * Math.sin(lo) * cv[1] + Math.sin(la) * cv[2] > 0.08;
  }

  spawn(p) {
    const z = this.map.getZoom();
    if (z < 2.6 && this.map.getProjection?.()?.type !== 'mercator') {
      // ponto ao acaso na calote visível do globo
      const c = this.map.getCenter();
      const ang = 85 * R * Math.sqrt(Math.random()), az = Math.random() * 2 * Math.PI;
      const la1 = c.lat * R, lo1 = c.lng * R;
      const la2 = Math.asin(Math.sin(la1) * Math.cos(ang) + Math.cos(la1) * Math.sin(ang) * Math.cos(az));
      const lo2 = lo1 + Math.atan2(Math.sin(az) * Math.sin(ang) * Math.cos(la1), Math.cos(ang) - Math.sin(la1) * Math.sin(la2));
      p.lat = la2 / R; p.lon = ((((lo2 / R) + 180) % 360) + 360) % 360 - 180;
    } else {
      const b = this.map.getBounds();
      p.lat = b.getSouth() + Math.random() * (b.getNorth() - b.getSouth());
      let w = b.getWest(), e = b.getEast();
      if (e < w) e += 360;
      p.lon = w + Math.random() * (e - w);
      if (p.lon > 180) p.lon -= 360;
    }
    p.lat = Math.max(-80, Math.min(80, p.lat));
    p.age = Math.floor(Math.random() * 80);
    p.max = 60 + Math.floor(Math.random() * 60);
  }

  respawnAll() {
    this.particles = Array.from({ length: this.count }, () => { const p = {}; this.spawn(p); return p; });
  }

  frame() {
    const { ctx, map, grid } = this;
    const z = map.getZoom();
    const cv = this.centerVec();
    const dpr = this.dpr;
    if (this.moving) {
      this.clear();
    } else {
      // apaga devagar o rasto anterior
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    const colors = this.colors ?? COLORS;
    const paths = colors.map(() => new Path2D());
    const pxBase = this.reduced ? 0.4 : 1;
    for (const p of this.particles) {
      if (++p.age > p.max) { this.spawn(p); continue; }
      const [u, v] = grid.wind(p.lat, p.lon);
      const speed = Math.hypot(u, v);
      const [nlat, nlon] = advect(p.lat, p.lon, u, v, z, pxBase * (0.35 + speed * 0.12));
      if (!this.visible(nlat, nlon, cv) || Math.abs(nlat) > 82) { this.spawn(p); continue; }
      const a = map.project([p.lon, p.lat]);
      const b = map.project([nlon, nlat]);
      p.lat = nlat; p.lon = nlon;
      if (Math.abs(a.x - b.x) > 60 || Math.abs(a.y - b.y) > 60) continue; // salto (linha de data)
      if (b.x < -5 || b.y < -5 || b.x > this.w + 5 || b.y > this.h + 5) { this.spawn(p); continue; }
      let k = 0;
      while (k < BREAKS.length && speed > BREAKS[k]) k++;
      paths[k].moveTo(a.x * dpr, a.y * dpr);
      paths[k].lineTo(b.x * dpr, b.y * dpr);
    }
    ctx.lineWidth = 1.5 * dpr;
    ctx.lineCap = 'round';
    paths.forEach((path, k) => { ctx.strokeStyle = colors[k]; ctx.stroke(path); });
  }
}
