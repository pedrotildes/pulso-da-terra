import { fmtDateTime, DAY, HOUR } from '../lib/time.js';

const SPANS = { '24h': DAY, '7d': 7 * DAY, '30d': 30 * DAY };
const PLAY_MS = { '24h': 9000, '7d': 14000, '30d': 18000 };
const FRAME_MS = 900; // previsão: tempo mínimo por hora mostrada

/**
 * Linha do tempo. Dois modos:
 * - passado (24 h / 7 dias / 30 dias): o cursor recua no tempo e o ▶ anima os fenómenos com data;
 * - previsão: o cursor avança pelas horas da previsão da NOAA (agora → +72 h) e o ▶ anima a pressão, o vento e as ondas.
 * opts.onForecast(i) → Promise: desenha a hora i da previsão (null = voltar à hora atual).
 */
export class Timeline {
  constructor(root, onChange, opts = {}) {
    this.root = root;
    this.onChange = onChange;
    this.onForecast = opts.onForecast ?? (() => Promise.resolve());
    this.mode = 'past';
    this.frames = []; // [{ valid: ms, fh }]
    this.frame = 0;
    this.lastRange = '7d';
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

    this.forecastBtn = root.querySelector('[data-range="prev"]');
    root.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => (b.dataset.range === 'prev' ? this.setForecast() : this.setRange(b.dataset.range))));
    this.slider.addEventListener('input', () => {
      this.stop();
      if (this.mode === 'forecast') {
        const i = Math.round((this.slider.value / 1000) * Math.max(0, this.frames.length - 1));
        if (i !== this.frame) { this.frame = i; this.emitForecast(); }
        return;
      }
      this.cursor = this.start + (this.slider.value / 1000) * this.span;
      this.emit();
    });
    this.playBtn.addEventListener('click', () => (this.playing ? this.stop() : this.play()));
    window.addEventListener('resize', () => this.drawHistogram());
    // Mantém o "ao vivo" a avançar
    setInterval(() => {
      const wasLive = this.isLive;
      this.end = Date.now();
      if (wasLive && !this.playing && this.mode === 'past') { this.cursor = this.end; this.emit(); }
    }, 60e3);
  }

  /** As horas da previsão ([{ valid, fh }]); a primeira é a hora atual. */
  setForecastFrames(frames) {
    // uma corrida nova a meio da previsão: fica na hora mais próxima da que se estava a ver («agora» continua «agora»)
    const at = this.frame > 0 ? this.frames[this.frame]?.valid : null;
    this.frames = frames;
    this.frame = at == null ? 0 : frames.reduce((best, f, i) => (Math.abs(f.valid - at) < Math.abs(frames[best].valid - at) ? i : best), 0);
  }

  /** O botão «Previsão» só aparece quando há uma camada que a use (pressão, vento, ondas). */
  setForecastAvailable(on) {
    const ok = on && this.frames.length > 1;
    this.forecastBtn.hidden = !ok;
    if (!ok && this.mode === 'forecast') this.setRange(this.lastRange);
  }

  setForecast() {
    if (this.frames.length < 2) return;
    this.stop();
    this.mode = 'forecast';
    this.root.classList.add('forecast');
    this.root.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('on', b.dataset.range === 'prev'));
    this.slider.setAttribute('aria-label', 'Hora da previsão');
    // os fenómenos ficam «ao vivo» enquanto se vê a previsão
    this.end = Date.now();
    this.cursor = this.end;
    this.onChange({ start: this.start, cursor: this.cursor, range: this.range, live: true, playing: false });
    this.frame = 0;
    this.emitForecast();
  }

  get span() { return SPANS[this.range]; }
  get start() { return this.end - this.span; }
  get isLive() { return this.end - this.cursor < 2 * 60e3; }

  setRange(r) {
    const wasForecast = this.mode === 'forecast';
    this.mode = 'past';
    this.root.classList.remove('forecast');
    this.slider.setAttribute('aria-label', 'Momento no tempo');
    this.lastRange = r;
    if (wasForecast) { this.frame = 0; this.onForecast(null); }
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
    if (this.mode === 'forecast') return this.playForecast();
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

  /** Avança hora a hora; cada passo espera que o mapa esteja desenhado (no mínimo FRAME_MS). */
  async playForecast() {
    if (this.frame >= this.frames.length - 1) { this.frame = 0; await this.emitForecast(); }
    while (this.playing && this.mode === 'forecast' && this.frame < this.frames.length - 1) {
      const t0 = performance.now();
      this.frame++;
      await this.emitForecast();
      const wait = FRAME_MS - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    this.stop();
  }

  stop() {
    this.playing = false;
    this.playBtn.textContent = '▶';
    this.playBtn.setAttribute('aria-label', 'Reproduzir');
  }

  emitForecast() {
    const n = this.frames.length, f = this.frames[this.frame];
    if (!f) return Promise.resolve();
    this.slider.value = n > 1 ? Math.round((this.frame / (n - 1)) * 1000) : 0;
    this.label.textContent = fmtDateTime(f.valid);
    const ahead = Math.round((f.valid - this.frames[0].valid) / HOUR);
    this.live.textContent = this.frame === 0 ? '● AGORA' : `⏩ +${ahead} h`;
    this.live.title = this.frame === 0 ? 'Previsão da NOAA: hora atual' : `Previsão da NOAA para daqui a ${ahead} horas`;
    this.live.classList.remove('past');
    this.live.classList.add('future');
    this.drawHistogram();
    return this.onForecast(this.frame);
  }

  emit() {
    if (this.mode === 'forecast') return this.emitForecast();
    this.live.classList.remove('future');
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
    if (this.mode === 'forecast') {
      // uma marca por hora da previsão; as já mostradas a ciano; um traço mais alto a cada meia-noite
      const n = this.frames.length;
      this.frames.forEach((f, i) => {
        const x = n > 1 ? (i / (n - 1)) * (w - 4) + 2 : w / 2;
        const midnight = new Date(f.valid).getHours() === 0;
        const bh = midnight ? h - 2 : (h - 2) * 0.55;
        ctx.fillStyle = i <= this.frame ? 'rgba(139,233,253,0.9)' : 'rgba(147,164,189,0.4)';
        ctx.fillRect(x - 1.5, h - bh, 3, bh);
      });
      return;
    }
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
