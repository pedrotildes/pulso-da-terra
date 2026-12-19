import { CREDITS } from '../config.js';
import { getItem, setItem } from '../lib/store.js';
import { pngWithText, PNG_KEYWORD } from '../lib/isoline.js';

const FORMATS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] };
const $ = (id) => document.getElementById(id);

/**
 * Modo captura: moldura no ecrã + exportação de PNG com título, legenda e créditos.
 * @param opts.map MapLibre map
 * @param opts.getDefaults () => {title, sub}
 * @param opts.getLegend () => {icon, nome, color}[]
 * @param opts.getOverlays () => {lon, lat, emoji?, ring?, color, size}[] (marcadores HTML que não estão no canvas)
 * @param opts.getFigureLegend () => blocos da legenda para as imagens da isoline (legend.js → figureBlocks)
 * @param opts.getIsoline ({title, sub}) => ficha da figura para a isoline (sem formato nem data)
 * @param opts.getIsolineCredits () => linha de créditos dos dados (sem o nome da app)
 */
export function initCapture({ map, getDefaults, getLegend, getOverlays, onEnter, getCanvases = () => [],
  getFigureLegend = () => [], getIsoline = null, getIsolineCredits = () => CREDITS, notify = () => {} }) {
  const ui = $('capture-ui'), frame = $('capture-frame');
  const fmtSel = $('cap-format'), tIn = $('cap-title'), sIn = $('cap-sub'), signIn = $('cap-sign'), legendChk = $('cap-legend');
  const isoChk = $('cap-isoline');
  signIn.value = getItem('pulso-sign');
  isoChk.checked = getItem('pulso-isoline') === '1';
  const isoline = () => isoChk.checked;
  function applyMode() {
    ui.classList.toggle('isoline', isoline());
    fmtSel.querySelector('option[value="16:9"]').hidden = isoline();
    if (isoline() && fmtSel.value === '16:9') fmtSel.value = '1:1';
    $('cap-title-label').textContent = isoline() ? 'Título do diapositivo' : 'Título';
    $('cap-sub-label').textContent = isoline() ? 'Subtítulo do diapositivo' : 'Subtítulo';
    $('cap-download').textContent = isoline() ? '⬇ Figura para a isoline' : '⬇ Descarregar PNG';
  }
  // No modo isoline o formato por omissão é 1:1 (o melhor para o cartão do publicador); lembra-se a última escolha
  const isoFormat = () => { fmtSel.value = getItem('pulso-isoline-fmt') || '1:1'; };
  isoChk.addEventListener('change', () => {
    setItem('pulso-isoline', isoline() ? '1' : '');
    if (isoline()) isoFormat(); else fmtSel.value = '4:5';
    applyMode(); layout();
  });
  fmtSel.addEventListener('change', () => { if (isoline()) setItem('pulso-isoline-fmt', fmtSel.value); });
  if (isoline()) isoFormat();
  applyMode();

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

  let defaults = null;
  /** opts.isoline / opts.format: para a exportação de uma história (força o modo isoline e o formato). */
  function enter(opts = {}) {
    onEnter?.();
    const d = getDefaults();
    defaults = d;
    tIn.value = d.title; sIn.value = d.sub;
    if (opts.isoline !== undefined) { isoChk.checked = opts.isoline; applyMode(); }
    if (opts.format) fmtSel.value = opts.format;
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
    const f = await figure();
    save(f);
    if (isoline()) {
      notify(fmtSel.value === '9:16'
        ? 'Figura 9:16 guardada: é para pores à mão nas stories (o publicador ainda não as publica).'
        : 'Figura guardada. Para a propor à isoline, corre no Mac: python3 tools/isoline.py preparar');
    }
  });

  function save({ blob, name }) {
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /** A figura da vista atual: { blob, name, ficha }. `extra` junta-se à ficha da isoline (título, passo, lote…). */
  async function figure(extra = {}) {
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
    const now = new Date();
    const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, '');
    let blob = await renderPNG(snap);
    let name = `pulso-da-terra-${stamp}.png`;
    let ficha = null;
    if (isoline() && getIsoline) {
      // A ficha vai dentro da PNG: o tools/isoline.py lê-a para montar a proposta
      ficha = { ...getIsoline({ title: tIn.value.trim(), sub: sIn.value.trim(), defaults, ...extra }), formato: fmtSel.value, criada: now.toISOString() };
      blob = new Blob([pngWithText(new Uint8Array(await blob.arrayBuffer()), PNG_KEYWORD, JSON.stringify(ficha))], { type: 'image/png' });
      // com segundos e o passo da história: duas figuras seguidas não podem ter o mesmo nome
      const seg = now.toISOString().slice(17, 19);
      name = `isoline-${ficha.serie}-${stamp}${seg}${ficha.passos > 1 ? `-p${String(ficha.passo).padStart(2, '0')}` : ''}${fmtSel.value === '9:16' ? '-story' : ''}.png`;
    }
    return { blob, name, ficha };
  }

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

    if (isoline()) {
      drawIsolineLegend(ctx, W, H, legendChk.checked ? getFigureLegend() : [], getIsolineCredits());
      return new Promise((res) => out.toBlob(res, 'image/png'));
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

  return { enter, exit, figure, save, frame };
}

/**
 * Figura para a isoline: o mapa, a marca pequena do Pulso no canto, a legenda das cores e os créditos dos dados.
 * Sem título, subtítulo nem assinatura (o publicador põe o cabeçalho, a sua marca e o rodapé).
 * Letra grande: a figura sai reduzida a cerca de 90 % no diapositivo.
 */
export function drawIsolineLegend(ctx, W, H, blocks, credits) {
  const base = Math.min(W, H);
  const pad = Math.round(base * 0.045);

  // Marca pequena no canto (decisão do Pedro, 19 dez 2026: o Pulso é público)
  const mark = ctx.createLinearGradient(0, 0, 0, base * 0.12);
  mark.addColorStop(0, 'rgba(2,6,13,0.55)'); mark.addColorStop(1, 'rgba(2,6,13,0)');
  ctx.fillStyle = mark; ctx.fillRect(0, 0, W, base * 0.12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${base * 0.024}px "Space Grotesk", Inter, sans-serif`;
  ctx.fillStyle = '#ffd59a';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = base * 0.006;
  ctx.fillText('🌍 Pulso da Terra', pad * 0.8, pad * 0.8 + base * 0.018);
  ctx.shadowBlur = 0;
  const S = { title: base * 0.032, text: base * 0.026, ends: base * 0.025, bar: base * 0.024, credits: base * 0.02, gap: base * 0.012 };
  const usable = W - 2 * pad;
  const colGap = base * 0.04;
  const cols = blocks.length > 1 ? 2 : 1;
  const colW = cols === 2 ? (usable - colGap) / 2 : Math.min(usable, base * 0.6);

  // Créditos (de baixo para cima)
  ctx.font = `400 ${S.credits}px Inter, sans-serif`;
  const credLines = wrap(ctx, credits, usable);
  const credH = credLines.length * S.credits * 1.3;

  // Medir os blocos e arrumá-los em linhas de duas colunas
  const heights = blocks.map((b) => drawBlock(ctx, b, 0, 0, colW, S, true));
  const rows = [];
  for (let i = 0; i < blocks.length; i += cols) rows.push(blocks.slice(i, i + cols).map((b, j) => ({ b, h: heights[i + j] })));
  const rowGap = base * 0.03;
  const legendH = rows.reduce((s, r) => s + Math.max(...r.map((c) => c.h)), 0) + Math.max(0, rows.length - 1) * rowGap;

  // Fundo escuro em degradê por trás da legenda, para se ler sobre qualquer mapa
  const area = legendH + credH + pad * 2.2 + (blocks.length ? base * 0.03 : 0);
  const g = ctx.createLinearGradient(0, H - area - base * 0.08, 0, H);
  g.addColorStop(0, 'rgba(2,6,13,0)'); g.addColorStop(0.3, 'rgba(2,6,13,0.72)'); g.addColorStop(1, 'rgba(2,6,13,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, H - area - base * 0.08, W, area + base * 0.08);

  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#93a4bd';
  ctx.font = `400 ${S.credits}px Inter, sans-serif`;
  let y = H - pad * 0.8;
  for (const line of [...credLines].reverse()) { ctx.fillText(line, pad, y); y -= S.credits * 1.3; }

  let top = H - pad * 0.8 - credH - base * 0.03 - legendH;
  for (const r of rows) {
    r.forEach((c, j) => drawBlock(ctx, c.b, pad + j * (colW + colGap), top, colW, S, false));
    top += Math.max(...r.map((c) => c.h)) + rowGap;
  }
}

/** Desenha (ou só mede, com dry) um bloco da legenda; devolve a altura usada. */
function drawBlock(ctx, b, x, y0, w, S, dry) {
  let y = y0;
  const text = (str, font, color, lh = 1.3) => {
    ctx.font = font;
    for (const line of wrap(ctx, str, w)) {
      y += S.text * lh;
      if (!dry) { ctx.fillStyle = color; ctx.fillText(line, x, y - S.text * 0.28); }
    }
  };
  const inline = (items, font, drawItem) => {
    // itens lado a lado, a passar para a linha seguinte quando não cabem
    ctx.font = font;
    let cx = x, lineY = y + S.text * 1.35;
    for (const it of items) {
      const iw = drawItem(it, 0, 0, true);
      if (cx + iw > x + w && cx > x) { cx = x; lineY += S.text * 1.35; }
      if (!dry) drawItem(it, cx, lineY, false);
      cx += iw + S.gap * 1.4;
    }
    y = lineY;
  };
  if (b.title) {
    ctx.font = `700 ${S.title}px Inter, sans-serif`;
    for (const line of wrap(ctx, b.title, w)) {
      y += S.title * 1.25;
      if (!dry) { ctx.fillStyle = '#ffffff'; ctx.fillText(line, x, y - S.title * 0.25); }
    }
  }
  if (b.text || b.time) text([b.text, b.time].filter(Boolean).join(' · '), `500 ${S.text}px Inter, sans-serif`, '#d5deeb');
  const keyW = ([, k, t]) => {
    ctx.font = `800 ${S.text}px Inter, sans-serif`;
    const kw = ctx.measureText(k).width;
    ctx.font = `500 ${S.text}px Inter, sans-serif`;
    return kw + ctx.measureText(` ${t}`).width;
  };
  if (b.keys && b.keys.some((it) => keyW(it) > w)) {
    // uma chave comprida (ex.: «━ 26,5 °C: mínimo para…»): cada uma na sua linha, com o texto a partir dentro da coluna
    for (const [c, k, t] of b.keys) {
      ctx.font = `800 ${S.text}px Inter, sans-serif`;
      const kw = ctx.measureText(`${k} `).width;
      ctx.font = `500 ${S.text}px Inter, sans-serif`;
      wrap(ctx, t, w - kw).forEach((line, j) => {
        y += S.text * 1.3;
        if (dry) return;
        if (j === 0) { ctx.font = `800 ${S.text}px Inter, sans-serif`; ctx.fillStyle = c; ctx.fillText(k, x, y - S.text * 0.28); }
        ctx.font = `500 ${S.text}px Inter, sans-serif`; ctx.fillStyle = '#d5deeb'; ctx.fillText(line, x + kw, y - S.text * 0.28);
      });
    }
  } else if (b.keys) {
    inline(b.keys, `600 ${S.text}px Inter, sans-serif`, ([c, k, t], ix, iy, measure) => {
      ctx.font = `800 ${S.text}px Inter, sans-serif`;
      const kw = ctx.measureText(k).width;
      ctx.font = `500 ${S.text}px Inter, sans-serif`;
      const tw = ctx.measureText(` ${t}`).width;
      if (measure) return kw + tw;
      ctx.font = `800 ${S.text}px Inter, sans-serif`; ctx.fillStyle = c; ctx.fillText(k, ix, iy - S.text * 0.28);
      ctx.font = `500 ${S.text}px Inter, sans-serif`; ctx.fillStyle = '#d5deeb'; ctx.fillText(` ${t}`, ix + kw, iy - S.text * 0.28);
      return kw + tw;
    });
  }
  for (const bar of b.bars ?? []) {
    y += S.gap * 0.8;
    if (!dry) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      bar.colors.forEach((c, i) => g.addColorStop(bar.colors.length > 1 ? i / (bar.colors.length - 1) : 0, c));
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      roundRect(ctx, x, y, w, S.bar, S.bar / 2); ctx.fill();
      ctx.fillStyle = g;
      roundRect(ctx, x, y, w, S.bar, S.bar / 2); ctx.fill();
    }
    y += S.bar + S.ends * 1.25;
    if (!dry) {
      ctx.font = `500 ${S.ends}px Inter, sans-serif`; ctx.fillStyle = '#d5deeb';
      // rótulos nas pontas e no meio; um rótulo que chocaria com o anterior (ou com o último) não se escreve
      const n = bar.ends.length;
      const boxes = bar.ends.map((e, i) => {
        const tw = ctx.measureText(e).width, px = x + (n > 1 ? (i / (n - 1)) * w : 0);
        const left = i === 0 ? px : i === n - 1 ? px - tw : px - tw / 2;
        return { e, i, left, right: left + tw };
      });
      const gap = S.ends * 0.6;
      let lastRight = -Infinity;
      const last = boxes[n - 1];
      for (const bx of boxes) {
        const isLast = bx.i === n - 1;
        if (!isLast && (bx.left < lastRight + gap || (n > 1 && bx.right > last.left - gap))) continue;
        ctx.textAlign = 'left';
        ctx.fillText(bx.e, bx.left, y - S.ends * 0.15);
        lastRight = bx.right;
      }
      ctx.textAlign = 'left';
    }
  }
  if (b.swatches) {
    inline(b.swatches, `500 ${S.text}px Inter, sans-serif`, ([c, t], ix, iy, measure) => {
      const sq = S.text * 0.85;
      const tw = ctx.measureText(t).width;
      if (measure) return sq + S.gap * 0.6 + tw;
      ctx.fillStyle = c; roundRect(ctx, ix, iy - S.text * 0.28 - sq * 0.82, sq, sq, sq * 0.2); ctx.fill();
      ctx.fillStyle = '#d5deeb'; ctx.fillText(t, ix + sq + S.gap * 0.6, iy - S.text * 0.28);
      return sq + S.gap * 0.6 + tw;
    });
  }
  if (b.chips) {
    inline(b.chips, `600 ${S.text}px Inter, sans-serif`, (t, ix, iy, measure) => {
      const tw = ctx.measureText(t).width + S.text * 1.1;
      if (measure) return tw;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
      roundRect(ctx, ix, iy - S.text * 1.15, tw, S.text * 1.35, S.text * 0.6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillText(t, ix + S.text * 0.55, iy - S.text * 0.28);
      return tw;
    });
  }
  if (b.note) text(b.note, `400 ${S.text * 0.95}px Inter, sans-serif`, '#a9b8cc');
  return y - y0;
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
