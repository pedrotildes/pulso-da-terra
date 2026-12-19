import { CREDITS } from '../config.js';
import { getItem, setItem } from '../lib/store.js';

const FORMATS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] };
const $ = (id) => document.getElementById(id);

/**
 * Modo captura: moldura no ecrã + exportação de PNG com título, legenda e créditos.
 * @param opts.map MapLibre map
 * @param opts.getDefaults () => {title, sub}
 * @param opts.getLegend () => {icon, nome, color}[]
 * @param opts.getOverlays () => {lon, lat, emoji?, ring?, color, size}[] (marcadores HTML que não estão no canvas)
 */
export function initCapture({ map, getDefaults, getLegend, getOverlays, onEnter, getCanvases = () => [] }) {
  const ui = $('capture-ui'), frame = $('capture-frame');
  const fmtSel = $('cap-format'), tIn = $('cap-title'), sIn = $('cap-sub'), signIn = $('cap-sign'), legendChk = $('cap-legend');
  signIn.value = getItem('pulso-sign');

  const dims = () => FORMATS[fmtSel.value];
  function layout() {
    const [W, H] = dims();
    const availW = window.innerWidth * 0.92, availH = window.innerHeight - 200;
    const s = Math.min(availW / W, availH / H);
    frame.style.width = `${W * s}px`;
    frame.style.height = `${H * s}px`;
    const tp = $('cap-title-preview'), sp = $('cap-sub-preview');
    tp.textContent = tIn.value; sp.textContent = sIn.value;
    tp.style.fontSize = `${Math.min(W, H) * s * 0.06}px`;
    sp.style.fontSize = `${Math.min(W, H) * s * 0.028}px`;
  }

  function enter() {
    onEnter?.();
    const d = getDefaults();
    tIn.value = d.title; sIn.value = d.sub;
    document.body.classList.add('capture');
    ui.hidden = false;
    layout();
  }
  function exit() {
    document.body.classList.remove('capture');
    ui.hidden = true;
  }

  [fmtSel, tIn, sIn].forEach((el) => el.addEventListener('input', layout));
  window.addEventListener('resize', () => { if (!ui.hidden) layout(); });
  signIn.addEventListener('input', () => setItem('pulso-sign', signIn.value));
  $('cap-exit').addEventListener('click', exit);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ui.hidden) exit(); });

  $('cap-download').addEventListener('click', async () => {
    await document.fonts?.ready;
    // A imagem do mapa só pode ser lida no próprio momento em que é desenhada: copia-se nesse instante.
    const snap = await new Promise((resolve) => {
      map.once('render', () => {
        const c = map.getCanvas();
        const copy = document.createElement('canvas');
        copy.width = c.width; copy.height = c.height;
        copy.getContext('2d').drawImage(c, 0, 0);
        resolve(copy);
      });
      map.triggerRepaint();
    });
    const blob = await renderPNG(snap);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    a.download = `pulso-da-terra-${stamp}.png`;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  async function renderPNG(src) {
    const [W, H] = dims();
    const cr = map.getCanvas().getBoundingClientRect(), fr = frame.getBoundingClientRect();
    const k = src.width / cr.width;
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ctx = out.getContext('2d');
    // Fundo (espaço)
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.75);
    g.addColorStop(0, '#0b1f3a'); g.addColorStop(0.6, '#040a16'); g.addColorStop(1, '#010309');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(src, (fr.left - cr.left) * k, (fr.top - cr.top) * k, fr.width * k, fr.height * k, 0, 0, W, H);
    for (const extra of getCanvases()) {
      const kx = extra.width / cr.width;
      ctx.drawImage(extra, (fr.left - cr.left) * kx, (fr.top - cr.top) * kx, fr.width * kx, fr.height * kx, 0, 0, W, H);
    }

    // Marcadores HTML (tempestades, pulsos)
    const sx = W / fr.width;
    for (const o of getOverlays()) {
      const p = map.project([o.lon, o.lat]);
      const x = (p.x + cr.left - fr.left) * sx, y = (p.y + cr.top - fr.top) * sx;
      if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
      if (o.emoji) {
        ctx.font = `${o.size * sx}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = '#8be9fd'; ctx.shadowBlur = 18;
        ctx.fillText(o.emoji, x, y);
        ctx.shadowBlur = 0;
      } else if (o.ring) {
        ctx.strokeStyle = o.color; ctx.lineWidth = 2 * sx; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(x, y, o.size * sx, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }

    const pad = Math.round(W * 0.055);
    const base = Math.min(W, H);
    // Topo: marca e data
    const top = ctx.createLinearGradient(0, 0, 0, base * 0.2);
    top.addColorStop(0, 'rgba(2,6,13,0.75)'); top.addColorStop(1, 'rgba(2,6,13,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, base * 0.2);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd59a';
    ctx.font = `700 ${base * 0.03}px "Space Grotesk", sans-serif`;
    ctx.fillText('🌍 Pulso da Terra', pad, pad + base * 0.02);
    ctx.fillStyle = '#93a4bd';
    ctx.font = `500 ${base * 0.02}px Inter, sans-serif`;
    ctx.fillText(new Date().toLocaleString('pt-PT', { dateStyle: 'long', timeStyle: 'short' }), pad, pad + base * 0.052);
    if (signIn.value.trim()) {
      ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${base * 0.026}px "Space Grotesk", sans-serif`;
      ctx.fillText(signIn.value.trim(), W - pad, pad + base * 0.02);
      ctx.textAlign = 'left';
    }

    // Base: degradê, legenda, título, subtítulo, créditos
    const bh = H * 0.42;
    const bot = ctx.createLinearGradient(0, H - bh, 0, H);
    bot.addColorStop(0, 'rgba(2,6,13,0)'); bot.addColorStop(0.45, 'rgba(2,6,13,0.78)'); bot.addColorStop(1, 'rgba(2,6,13,0.95)');
    ctx.fillStyle = bot; ctx.fillRect(0, H - bh, W, bh);

    let y = H - pad;
    ctx.fillStyle = '#7d8ea8';
    ctx.font = `400 ${base * 0.0145}px Inter, sans-serif`;
    for (const line of wrap(ctx, CREDITS, W - 2 * pad).reverse()) { ctx.fillText(line, pad, y); y -= base * 0.02; }
    y -= base * 0.012;

    if (sIn.value.trim()) {
      ctx.fillStyle = '#cbd6e6';
      ctx.font = `500 ${base * 0.03}px Inter, sans-serif`;
      for (const line of wrap(ctx, sIn.value.trim(), W - 2 * pad).reverse()) { ctx.fillText(line, pad, y); y -= base * 0.04; }
      y -= base * 0.006;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${base * 0.062}px "Space Grotesk", sans-serif`;
    for (const line of wrap(ctx, tIn.value.trim(), W - 2 * pad).reverse()) { ctx.fillText(line, pad, y); y -= base * 0.07; }

    if (legendChk.checked) {
      // Fichas da legenda em uma ou mais linhas, de baixo para cima
      ctx.font = `600 ${base * 0.022}px Inter, sans-serif`;
      const hgt = base * 0.042, r = hgt / 2, gap = base * 0.012;
      const rows = [[]];
      let x = pad;
      for (const it of getLegend()) {
        const label = `${it.icon} ${it.nome}`;
        const w = ctx.measureText(label).width + hgt * 0.9;
        if (x + w > W - pad && rows.at(-1).length) { rows.push([]); x = pad; }
        rows.at(-1).push({ label, w, x, color: it.color });
        x += w + gap;
      }
      y -= base * 0.01;
      for (const row of rows.slice(0, 2).reverse()) {
        for (const c of row) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.strokeStyle = `${c.color}aa`; ctx.lineWidth = 1.5;
          roundRect(ctx, c.x, y - hgt + base * 0.01, c.w, hgt, r); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#e8f0fb';
          ctx.fillText(c.label, c.x + hgt * 0.45, y - hgt * 0.28 + base * 0.01);
        }
        y -= hgt + gap * 0.8;
      }
    }
    return new Promise((res) => out.toBlob(res, 'image/png'));
  }

  return { enter, exit };
}

export function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
