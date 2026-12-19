import { fmtDateTime, DAY, HOUR } from '../lib/time.js';

const SPANS = { '24h': DAY, '7d': 7 * DAY, '30d': 30 * DAY };
const PLAY_MS = { '24h': 9000, '7d': 14000, '30d': 18000 };

export class Timeline {
  constructor(root, onChange) {
    this.root = root;
    this.onChange = onChange;
    this.range = '7d';
    this.end = Date.now();
    this.cursor = this.end;
    this.playing = false;
    this.times = [];
    this.slider = root.querySelector('#tl-slider');
    this.label = root.querySelector('#tl-date');
    this.live = root.querySelector('#tl-live');
    this.playBtn = root.querySelector('#tl-play');
    this.canvas = root.querySelector('#tl-hist');

    root.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => this.setRange(b.dataset.range)));
    this.slider.addEventListener('input', () => {
      this.stop();
      this.cursor = this.start + (this.slider.value / 1000) * this.span;
      this.emit();
    });
    this.playBtn.addEventListener('click', () => (this.playing ? this.stop() : this.play()));
    window.addEventListener('resize', () => this.drawHistogram());
    // Mantém o "ao vivo" a avançar
    setInterval(() => {
      const wasLive = this.isLive;
      this.end = Date.now();
      if (wasLive && !this.playing) { this.cursor = this.end; this.emit(); }
    }, 60e3);
  }

  get span() { return SPANS[this.range]; }
  get start() { return this.end - this.span; }
  get isLive() { return this.end - this.cursor < 2 * 60e3; }

  setRange(r) {
    this.range = r;
    this.root.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('on', b.dataset.range === r));
    this.stop();
    this.end = Date.now();
    this.cursor = this.end;
    this.emit();
  }

  setTimes(times) {
    this.times = times;
    this.drawHistogram();
  }

  play() {
    this.playing = true;
    this.playBtn.textContent = '❚❚';
    this.playBtn.setAttribute('aria-label', 'Pausa');
    if (this.isLive) this.cursor = this.start;
    let last = performance.now();
    const tick = (t) => {
      if (!this.playing) return;
      const dt = t - last;
      last = t;
      this.cursor = Math.min(this.end, this.cursor + (dt / PLAY_MS[this.range]) * this.span);
      this.emit();
      if (this.cursor >= this.end) return this.stop();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  stop() {
    this.playing = false;
    this.playBtn.textContent = '▶';
    this.playBtn.setAttribute('aria-label', 'Reproduzir');
  }

  emit() {
    this.slider.value = Math.round(((this.cursor - this.start) / this.span) * 1000);
    this.label.textContent = fmtDateTime(this.cursor);
    const ago = this.end - this.cursor;
    this.live.textContent = this.isLive ? '● AO VIVO'
      : ago < 48 * HOUR ? `◷ há ${Math.max(1, Math.round(ago / HOUR))} h` : `◷ há ${Math.round(ago / DAY)} dias`;
    this.live.classList.toggle('past', !this.isLive);
    this.drawHistogram();
    this.onChange({ start: this.start, cursor: this.cursor, range: this.range, live: this.isLive, playing: this.playing });
  }

  drawHistogram() {
    const c = this.canvas;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const bins = Math.max(24, Math.min(120, Math.floor(w / 5)));
    const counts = new Array(bins).fill(0);
    for (const t of this.times) {
      if (t < this.start || t > this.end) continue;
      counts[Math.min(bins - 1, Math.floor(((t - this.start) / this.span) * bins))]++;
    }
    const max = Math.max(1, ...counts);
    const bw = w / bins;
    const cur = ((this.cursor - this.start) / this.span) * w;
    counts.forEach((n, i) => {
      const bh = Math.max(n ? 2 : 0, (Math.sqrt(n) / Math.sqrt(max)) * (h - 2));
      ctx.fillStyle = i * bw <= cur ? 'rgba(255,181,71,0.85)' : 'rgba(147,164,189,0.35)';
      ctx.fillRect(i * bw + 0.5, h - bh, bw - 1, bh);
    });
  }
}
