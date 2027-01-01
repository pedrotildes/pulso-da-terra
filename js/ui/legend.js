import { BOUNDARY } from '../explain/tectonics.js';
import { EAQI_LEVELS } from '../lib/aqi.js';
import { RAIN_RAMP, SNOW_RAMP } from './raincolors.js';
import { WIND_COLORS } from './windcolors.js';
import { WIND_RAMP } from './windfield.js';
import { TEMP_LEGEND } from './tempfield.js';
import { WAVE_RAMP, WAVE_LINE_COLORS } from './wavefield.js';

const rampColors = (ramp) => ramp.map(([, [r, g, b]]) => `rgb(${r | 0},${g | 0},${b | 0})`);
const fmtUTC = (t) => new Date(t).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
const fmtShort = (t) => new Date(t).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * A legenda como dados, para o ecrã (HTML) e para as imagens exportadas (canvas).
 * Cada bloco: { title, text?, time?, keys?: [cor, letra, rótulo][], bars?: {colors, ends}[], swatches?: [cor, rótulo][],
 *   note?: também nas imagens, tip?: só no ecrã (instruções de toque), figOnly?: só nas imagens, simple?: sem escala de cores }
 */
export function legendBlocks({ on, plates, ctx = {}, mode = {}, rainTime = null, rainDaily = false, rainModel = false, meteo = null, windFill = false, cloudMode = 'sat', cloudTime = null, waveFill = false, waveGrid = true, tempFill = true }) {
  const B = [];
  const gfs = meteo && !meteo.coarse ? `NOAA GFS, ${fmtShort(meteo.valid)}` : '';
  if (ctx.pressao) {
    B.push({ title: '〽️ Pressão ao nível do mar', text: 'Linhas = isóbaras (de 4 em 4 hPa)',
      keys: [['#60a5fa', 'A', 'anticiclone'], ['#f87171', 'B', 'depressão']], note: gfs || undefined });
  }
  if (ctx.vento) {
    if (mode.vento === 'setas') {
      B.push({ title: '🌬️ Vento a 10 m', text: 'Setas = para onde sopra · cor = velocidade',
        bars: [{ colors: ['#e0f2fe', '#8be9fd', '#facc15', '#fb923c', '#ef4444', '#d946ef'], ends: ['0', '40', '90+ km/h'] }] });
    } else if (windFill) {
      B.push({ title: '🌬️ Vento a 10 m',
        text: `${mode.vento === 'anim' ? 'Partículas brancas a seguir o vento' : 'Linhas = caminho do vento (› indica o sentido)'} · cores de fundo = força`,
        bars: [{ colors: rampColors(WIND_RAMP), ends: ['calmo', '35', '65', '110 km/h'] }] });
    } else {
      B.push({ title: '🌬️ Vento a 10 m',
        text: `${mode.vento === 'anim' ? 'Partículas a seguir o vento' : 'Linhas = caminho do vento (› indica o sentido)'} · cor = força`,
        bars: [{ colors: WIND_COLORS.map(([, c]) => c), ends: ['calmo', '30', '60', '105 km/h'] }] });
    }
  }
  if (ctx.chuva) {
    if (rainModel) {
      B.push({ title: '🌧️ Chuva prevista', text: 'Intensidade à hora mostrada, segundo o modelo',
        bars: [{ colors: rampColors(RAIN_RAMP), ends: ['chuva fraca', '1', '10', '60 mm/h'] }, { colors: rampColors(SNOW_RAMP), ends: ['neve fraca', 'forte'] }],
        note: gfs || undefined, tip: 'O satélite e o radar só veem a chuva que já caiu.' });
    } else if (mode.chuva === 'radar') {
      B.push({ title: '🌧️ Radar de chuva', text: 'Última hora, a cada 10 min', time: rainTime ? fmtUTC(rainTime) : undefined,
        bars: [{ colors: rampColors(RAIN_RAMP), ends: ['fraca', '1', '10', '60 mm/h'] }],
        tip: 'Só onde há radares — aproxima o mapa para o ver · RainViewer (não funciona em localhost)' });
    } else {
      B.push({ title: '🌧️ Chuva por satélite', text: rainDaily ? 'Média do último dia disponível' : 'NASA GPM IMERG, de meia em meia hora',
        time: !rainDaily && rainTime ? fmtShort(rainTime) : undefined,
        bars: [{ colors: rampColors(RAIN_RAMP), ends: ['chuva fraca', '1', '10', '60 mm/h'] }, { colors: rampColors(SNOW_RAMP), ends: ['neve fraca', 'forte'] }],
        tip: 'Os satélites demoram algumas horas a publicar os dados.' });
    }
  }
  if (ctx.temp) {
    B.push({ title: '🌤️ Temperatura do ar', text: `A 2 m do chão · ${tempFill ? 'isotérmicas' : 'cor das linhas = temperatura,'} de 5 em 5 °C`,
      bars: [{ colors: TEMP_LEGEND, ends: ['−20 °C', '0', '20', '40 °C'] }], note: gfs || undefined });
  }
  if (ctx.nuvens) {
    B.push(cloudMode === 'modelo'
      ? { title: '☁️ Nebulosidade prevista', text: 'Modelo GFS da NOAA',
        bars: [{ colors: ['rgba(245,247,250,0)', 'rgba(245,247,250,0.21)', 'rgba(245,247,250,0.59)'], ends: ['30 %', '65', '100 %'] }],
        note: 'Céu muito nublado mais branco' }
      : { title: '☁️ Nuvens por satélite', text: 'Infravermelho · EUMETSAT', time: cloudTime ? fmtShort(cloudTime) : undefined,
        bars: [{ colors: ['rgba(245,247,250,0)', 'rgba(245,247,250,0.5)', 'rgba(245,247,250,0.92)'], ends: ['baixas ou finas', 'altas e frias'] }],
        note: 'Nevoeiro e nuvens muito baixas veem-se mal.' });
  }
  if (ctx.sst) {
    B.push(mode.sst === 'anom'
      ? { title: '🐠 Anomalia da temperatura do mar',
        bars: [{ colors: ['#9600ca', '#2264f1', '#00e3ff', '#60ff9e', '#bfd0b6', '#eded98', '#ffd025', '#ff9100', '#ff2100', '#e60067', '#9a002c'], ends: ['−3 °C', 'normal', '+3 °C'] }],
        note: 'Diferença face à média de vários anos (NASA GHRSST).', tip: 'Uma faixa quente no Pacífico equatorial é sinal de El Niño.' }
      : { title: '🐠 Temperatura do mar',
        bars: [{ colors: ['#2b1b7a', '#1f6fd1', '#23c4c4', '#9fe05b', '#f4d03f', '#f08a24', '#c2185b'], ends: ['frio', 'quente'] }],
        keys: [['#ff2e63', '━', '26,5 °C: mínimo para nascer um ciclone tropical']] });
  }
  if (ctx.fundo) {
    // cores da escala oficial do EMODnet (estilo «Atlas», não linear)
    B.push({ title: '⚓ Fundo do mar — profundidade',
      bars: [{ colors: ['#eef7ff', '#b6dbfe', '#90bef4', '#7cace5', '#5e98d0'], ends: ['0 m', '120', '1300', '4000', '6000 m'] }],
      note: 'Escala não linear · relevo sombreado · EMODnet Bathymetry' });
  }
  if (on.has('sismo')) {
    B.push({ title: '🫨 Sismos — profundidade', swatches: [['#ffe08a', '0–35 km'], ['#ff6b6b', '70'], ['#c04cfd', '300'], ['#6d6bff', '650+']],
      note: 'Tamanho = magnitude · mais brilhante = mais recente' });
  }
  if (plates) {
    B.push({ title: '🧩 Fronteiras de placas', swatches: [[BOUNDARY.SUB.color, 'convergente'], [BOUNDARY.OSR.color, 'divergente'], [BOUNDARY.OTF.color, 'transformante']] });
  }
  if (on.has('calor')) {
    B.push({ title: '🌡️ Temperatura face ao normal',
      bars: [{ colors: ['#3346ff', '#a9d4ff', 'transparent', '#ffc2a8', '#ff6b4a', '#d7193f'], ends: ['−10 °C', '0', '+10 °C'] }],
      note: '🥵/🥶 = vaga de calor / frio' });
  }
  if (on.has('ar')) B.push({ title: '🌫️ Índice europeu de qualidade do ar', swatches: EAQI_LEVELS.map((l) => [l.color, l.label]) });
  if (on.has('ondulacao')) {
    B.push(waveFill || !waveGrid
      ? { title: '〰️ Altura das ondas', bars: [{ colors: rampColors(WAVE_RAMP), ends: ['<1 m', '3', '6', '11 m'] }],
        note: waveGrid ? 'Cores de fundo = altura · tracejado = para onde viajam as ondas' : 'Setas = para onde vão as ondas', tip: waveGrid ? 'Toca no mar para saber mais.' : undefined }
      : { title: '〰️ Altura das ondas', bars: [{ colors: WAVE_LINE_COLORS.map(([, c]) => c), ends: ['calmo', '3', '6', '11 m'] }],
        note: 'Tracejado = para onde viajam as ondas · cor = altura', tip: 'Toca no mar para saber mais.' });
  }
  if (on.has('incendio')) B.push({ title: '🔥 Incêndios', text: 'Pontos laranja: focos de calor vistos por satélite (VIIRS) · 🔥 = incêndios reportados', simple: true });
  // Só nas imagens: no ecrã reconhecem-se pelos ícones do menu
  if (on.has('vulcao')) B.push({ title: '🌋 Vulcões', text: 'Triângulos = vulcões ativos ou em erupção', figOnly: true, simple: true });
  if (on.has('tempestade')) B.push({ title: '🌀 Ciclones e tempestades', text: 'Pontos = trajeto · cor = força do vento', figOnly: true, simple: true });
  if (on.has('cheia')) B.push({ title: '🌊 Cheias', text: 'Cheias em curso (GDACS)', figOnly: true, simple: true });
  if (on.has('seca')) B.push({ title: '🏜️ Secas', text: 'Secas em curso (GDACS)', figOnly: true, simple: true });
  return B;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const gradient = (colors) => `linear-gradient(90deg,${colors.join(',')})`;

/** Um bloco da legenda em HTML (as mesmas classes de sempre). */
export function blockHTML(b) {
  let h = `<div class="lg"><b>${esc(b.title)}</b>`;
  if (b.text) h += esc(b.text);
  if (b.time) h += ` · <b style="display:inline;color:#8be9fd">${esc(b.time)}</b>`;
  if (b.keys) {
    h += `${b.text ? '<br>' : ''}${b.keys.map(([c, k, t]) => `<span style="color:${c};font-weight:700">${esc(k)}</span> ${esc(t)}`).join(' · ')}`;
  }
  for (const bar of b.bars ?? []) {
    h += `<div class="lg-bar" style="background:${gradient(bar.colors)}"></div><div class="lg-ends">${bar.ends.map((e) => `<span>${esc(e)}</span>`).join('')}</div>`;
  }
  if (b.swatches) h += `<div class="lg-row">${b.swatches.map(([c, t]) => `<i style="background:${c}"></i>${esc(t)}`).join(' ')}</div>`;
  if (b.note) h += `<div${b.swatches ? ' style="margin-top:4px"' : ''}>${esc(b.note)}</div>`;
  if (b.tip) h += `<div>${esc(b.tip)}</div>`;
  return `${h}</div>`;
}

export function renderLegend(el, opts) {
  el.innerHTML = legendBlocks(opts).filter((b) => !b.figOnly).map(blockHTML).join('');
}

/** Os blocos para uma imagem: sem dicas de toque; se forem muitos, os simples juntam-se numa linha de fichas. */
export function figureBlocks(blocks, max = 4) {
  // sem dicas de toque e sem o emoji do título (nem todos se desenham bem numa imagem)
  const clean = (b) => { const { tip, ...rest } = b; return { ...rest, title: rest.title.replace(/^[^\p{L}\p{N}]+/u, '') }; };
  const rich = blocks.filter((b) => !b.simple);
  const simple = blocks.filter((b) => b.simple);
  if (blocks.length <= max) return blocks.map(clean);
  if (!simple.length) return rich.slice(0, max).map(clean);
  return [...rich.slice(0, max - 1).map(clean), { title: '', chips: simple.map((b) => b.title) }];
}
