import { BOUNDARY } from '../explain/tectonics.js';
import { EAQI_LEVELS } from '../lib/aqi.js';
import { RAIN_RAMP, SNOW_RAMP, rampCSS } from './raincolors.js';
import { WIND_RAMP } from './windfield.js';
import { WAVE_RAMP } from './wavefield.js';

const row = (items) => `<div class="lg-row">${items.map(([c, t]) => `<i style="background:${c}"></i>${t}`).join(' ')}</div>`;

const fmtUTC = (t) => new Date(t).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

export function renderLegend(el, { on, plates, ctx = {}, mode = {}, rainTime = null, rainDaily = false, meteo = null }) {
  const parts = [];
  const gfs = meteo && !meteo.coarse ? ` · NOAA GFS, ${new Date(meteo.valid).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '';
  if (ctx.pressao) {
    parts.push(`<div class="lg"><b>〽️ Pressão ao nível do mar</b>Linhas = isóbaras (de 4 em 4 hPa)<br><span style="color:#60a5fa;font-weight:700">A</span> anticiclone · <span style="color:#f87171;font-weight:700">B</span> depressão${gfs ? `<div>${gfs.slice(3)}</div>` : ''}</div>`);
  }
  if (ctx.vento) {
    if (mode.vento === 'setas') {
      parts.push('<div class="lg"><b>🌬️ Vento a 10 m</b>Setas = para onde sopra · cor = velocidade<div class="lg-bar" style="background:linear-gradient(90deg,#e0f2fe,#8be9fd,#facc15,#fb923c,#ef4444,#d946ef)"></div><div class="lg-ends"><span>0</span><span>40</span><span>90+ km/h</span></div></div>');
    } else {
      parts.push(`<div class="lg"><b>🌬️ Vento a 10 m</b>${mode.vento === 'anim' ? 'Partículas brancas a seguir o vento' : 'Linhas = caminho do vento (› indica o sentido)'} · cores = força<div class="lg-bar" style="background:${rampCSS(WIND_RAMP)}"></div><div class="lg-ends"><span>calmo</span><span>35</span><span>65</span><span>110 km/h</span></div></div>`);
    }
  }
  if (ctx.chuva) {
    parts.push(mode.chuva === 'radar'
      ? `<div class="lg"><b>🌧️ Radar de chuva</b>Última hora, a cada 10 min${rainTime ? ` · <b style="display:inline;color:#8be9fd">${fmtUTC(rainTime)}</b>` : ''}<div class="lg-bar" style="background:${rampCSS(RAIN_RAMP)}"></div><div class="lg-ends"><span>fraca</span><span>1</span><span>10</span><span>60 mm/h</span></div><div>Só onde há radares — aproxima o mapa para o ver · RainViewer (não funciona em localhost)</div></div>`
      : `<div class="lg"><b>🌧️ Chuva por satélite</b>${rainDaily ? 'Média do último dia disponível' : `NASA GPM IMERG, de meia em meia hora${rainTime ? ` · <b style="display:inline;color:#8be9fd">${new Date(rainTime).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>` : ''}`}<div class="lg-bar" style="background:${rampCSS(RAIN_RAMP)}"></div><div class="lg-ends"><span>chuva fraca</span><span>1</span><span>10</span><span>60 mm/h</span></div><div class="lg-bar" style="background:${rampCSS(SNOW_RAMP)}"></div><div class="lg-ends"><span>neve fraca</span><span>forte</span></div><div>Os satélites demoram algumas horas a publicar os dados.</div></div>`);
  }
  if (ctx.sst) {
    parts.push(mode.sst === 'anom'
      ? '<div class="lg"><b>🐠 Anomalia da temperatura do mar</b><div class="lg-bar" style="background:linear-gradient(90deg,#9600ca,#2264f1,#00e3ff,#60ff9e,#bfd0b6,#eded98,#ffd025,#ff9100,#ff2100,#e60067,#9a002c)"></div><div class="lg-ends"><span>−3 °C</span><span>normal</span><span>+3 °C</span></div><div>Diferença face à média de vários anos (NASA GHRSST). Uma faixa quente no Pacífico equatorial é sinal de El Niño.</div></div>'
      : '<div class="lg"><b>🐠 Temperatura do mar</b><div class="lg-bar" style="background:linear-gradient(90deg,#2b1b7a,#1f6fd1,#23c4c4,#9fe05b,#f4d03f,#f08a24,#c2185b)"></div><div class="lg-ends"><span>frio</span><span>quente</span></div><div><span style="color:#ff2e63;font-weight:700">━</span> 26,5 °C: mínimo para nascer um ciclone tropical</div></div>');
  }
  if (on.has('sismo')) {
    parts.push(`<div class="lg"><b>🫨 Sismos — profundidade</b>${row([['#ffe08a', '0–35 km'], ['#ff6b6b', '70'], ['#c04cfd', '300'], ['#6d6bff', '650+']])}
      <div style="margin-top:4px">Tamanho = magnitude · mais brilhante = mais recente</div></div>`);
  }
  if (plates) {
    parts.push(`<div class="lg"><b>🧩 Fronteiras de placas</b>${row([[BOUNDARY.SUB.color, 'convergente'], [BOUNDARY.OSR.color, 'divergente'], [BOUNDARY.OTF.color, 'transformante']])}</div>`);
  }
  if (on.has('calor')) {
    parts.push(`<div class="lg"><b>🌡️ Temperatura face ao normal</b><div class="lg-bar" style="background:linear-gradient(90deg,#3346ff,#a9d4ff,transparent,#ffc2a8,#ff6b4a,#d7193f)"></div>
      <div class="lg-ends"><span>−10 °C</span><span>0</span><span>+10 °C</span></div><div>🥵/🥶 = vaga de calor / frio</div></div>`);
  }
  if (on.has('ar')) parts.push(`<div class="lg"><b>🌫️ Índice europeu de qualidade do ar</b>${row(EAQI_LEVELS.map((l) => [l.color, l.label]))}</div>`);
  if (on.has('ondulacao')) {
    parts.push(`<div class="lg"><b>〰️ Altura das ondas</b><div class="lg-bar" style="background:${rampCSS(WAVE_RAMP)}"></div>
      <div class="lg-ends"><span>&lt;1 m</span><span>3</span><span>6</span><span>11 m</span></div><div>Tracejado = para onde viajam as ondas · toca no mar para saber mais</div></div>`);
  }
  if (on.has('incendio')) parts.push('<div class="lg"><b>🔥 Incêndios</b>Pontos laranja: focos de calor vistos por satélite (VIIRS) · 🔥 = incêndios reportados</div>');
  el.innerHTML = parts.join('');
}
