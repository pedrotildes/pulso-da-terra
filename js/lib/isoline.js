// Ligação à isoline.earth (redes sociais). As figuras exportadas no modo isoline levam dentro da PNG
// uma «ficha» (JSON num bloco iTXt chamado «isoline») com o que o tools/isoline.py precisa para montar
// a proposta ao publicador: título, texto de rascunho, fontes, categoria, números dos dados…
// Regras em ~/Projetos/Isoline/docs/pulso-da-terra.md. Aqui só há funções puras (testadas em Node).

export const ORIGEM = 'pulso-da-terra';
export const PUBLIC_URL = 'https://pedrotildes.github.io/pulso-da-terra/';
export const PNG_KEYWORD = 'isoline';
/** Os únicos lugares que o publicador aceita no campo `local`. */
export const LOCAIS = ['Porto', 'Açores', 'São Miguel', 'Ponta Delgada', 'Nordeste (São Miguel)', 'Madeira', 'Funchal'];

/** Texto simples: sem HTML, sem a marcação do glossário ([[termo|texto]]) nem **negrito**. */
export function plain(t) {
  return String(t ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Identificador só com letras ASCII, algarismos e hífenes (o `id` do publicador não aceita acentos). */
export function slug(t) {
  return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export const fmtNum = (x, d = 1) => Number(x).toLocaleString('pt-PT', { maximumFractionDigits: d });

const inBox = (lat, lon, [s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e;
const BOX = {
  acores: [36.5, 40.2, -31.8, -24.3],
  saoMiguel: [37.68, 37.93, -25.9, -25.1],
  madeira: [32.3, 33.3, -17.5, -16.1],
  continente: [36.0, 42.6, -10.9, -6.1], // com o mar junto à costa
};

/** 'Açores' | 'Madeira' | 'Continente' | null */
export function regionPT(lat, lon) {
  if (inBox(lat, lon, BOX.acores)) return 'Açores';
  if (inBox(lat, lon, BOX.madeira)) return 'Madeira';
  if (inBox(lat, lon, BOX.continente)) return 'Continente';
  return null;
}

/** O `local` da proposta: só sítios da lista do publicador (fora deles, nenhum). */
export function localFor(lat, lon) {
  if (inBox(lat, lon, BOX.saoMiguel)) return 'São Miguel';
  const r = regionPT(lat, lon);
  if (r === 'Açores' || r === 'Madeira') return r;
  if (Math.hypot(lat - 41.15, (lon + 8.61) * 0.75) < 0.25) return 'Porto';
  return null;
}

/** As fontes dos dados que aparecem na imagem (nomes da lista da isoline; nunca o nome da app). */
export function fontesFor({ on = new Set(), plates = false, ctx = {}, mode = {}, meteoCoarse = false, waveGrid = false, hist = false, forecast = false, rainModel = false, extratropical = false }) {
  const L = [];
  const add = (...s) => s.forEach((x) => { if (!L.includes(x)) L.push(x); });
  if (on.has('sismo') || hist) add('USGS');
  if (on.has('vulcao')) add('NASA EONET', 'GDACS', 'Smithsonian Global Volcanism Program');
  if (on.has('tempestade')) add('NASA EONET', ...(extratropical ? ['NOAA GFS'] : []));
  if (on.has('incendio')) add('NASA FIRMS', 'NASA EONET', 'GDACS');
  if (on.has('cheia')) add('GDACS', 'NASA EONET');
  if (on.has('seca')) add('GDACS', 'Copernicus GDO');
  if (on.has('calor')) add('Open-Meteo (CC BY 4.0)', 'NASA POWER');
  if (on.has('ar')) add('Copernicus CAMS', 'Open-Meteo (CC BY 4.0)');
  if (on.has('ondulacao')) add(waveGrid ? 'NOAA GFS-Wave' : 'Open-Meteo (CC BY 4.0)');
  if (plates) add('Bird (2003)');
  if (ctx.pressao || ctx.vento || ctx.temp) add(meteoCoarse ? 'Open-Meteo (CC BY 4.0)' : 'NOAA GFS');
  if (ctx.chuva) add(rainModel ? 'NOAA GFS' : mode.chuva === 'radar' ? 'RainViewer' : 'NASA GPM IMERG');
  if (ctx.sst) {
    add('NASA GHRSST MUR');
    if (mode.sst !== 'anom') add('Open-Meteo (CC BY 4.0)');
  }
  if (ctx.fundo) add('EMODnet Bathymetry');
  if (ctx.nuvens) add(forecast ? (meteoCoarse ? 'Open-Meteo (CC BY 4.0)' : 'NOAA GFS') : 'EUMETSAT');
  add('NASA Blue Marble', '© OpenStreetMap');
  return L;
}

/** As fontes agrupadas por instituição: «USGS; NASA (EONET, Blue Marble); NOAA GFS e GFS-Wave; © OpenStreetMap». */
export function fontesLinha(list, sep = '; ') {
  const out = [];
  const nasa = list.filter((s) => s.startsWith('NASA ')).map((s) => s.slice(5));
  const noaa = list.filter((s) => s.startsWith('NOAA ')).map((s) => s.slice(5)).sort((a, b) => a.length - b.length);
  const cop = list.filter((s) => s.startsWith('Copernicus ')).map((s) => s.slice(11));
  for (const s of list) {
    if (s.startsWith('NASA ')) { if (!out.includes('NASA')) out.push('NASA'); continue; }
    if (s.startsWith('NOAA ')) { if (!out.includes('NOAA')) out.push('NOAA'); continue; }
    if (s.startsWith('Copernicus ')) { if (!out.includes('Copernicus')) out.push('Copernicus'); continue; }
    out.push(s);
  }
  return out.map((s) => {
    if (s === 'NASA') return nasa.length === 1 ? `NASA ${nasa[0]}` : `NASA (${nasa.join(', ')})`;
    if (s === 'NOAA') return `NOAA ${noaa.join(' e ')}`;
    if (s === 'Copernicus') return cop.length === 1 ? `Copernicus ${cop[0]}` : `Copernicus (${cop.join(', ')})`;
    return s;
  }).join(sep);
}

const MODEL_CTX = ['vento', 'pressao', 'temp'];

/**
 * A categoria da isoline:
 * - `previsao`: só dados de modelo (vento, pressão e ondas do GFS);
 * - `tempo`: um fenómeno a acontecer agora em Portugal;
 * - `analise`: o resto (o mundo, histórias, explicações).
 */
export function categoriaFor({ kind, ev = null, on = new Set(), ctx = {}, waveGrid = false, center = null, zoom = 0, now = Date.now(), forecast = false, rainModel = false }) {
  if (kind === 'historia') return 'analise';
  if (kind === 'evento' && ev) {
    if (String(ev.id).startsWith('wg-')) return 'previsao';
    const recent = Number.isFinite(ev.time) && now - ev.time < 72 * 3600e3;
    return recent && regionPT(ev.lat, ev.lon) ? 'tempo' : 'analise';
  }
  const ctxOn = Object.keys(ctx).filter((k) => ctx[k]);
  const isModel = (k) => MODEL_CTX.includes(k) || (k === 'nuvens' && forecast) || (k === 'chuva' && rainModel); // na previsão vêm do GFS
  const obs = [...on].filter((c) => !(c === 'ondulacao' && waveGrid)).length + ctxOn.filter((k) => !isModel(k)).length;
  const model = ctxOn.filter(isModel).length + (on.has('ondulacao') && waveGrid ? 1 : 0);
  if (model && !obs) return 'previsao';
  if (center && zoom >= 4.5 && regionPT(center.lat, center.lng ?? center.lon)) return 'tempo';
  return 'analise';
}

/** Validade da proposta, em horas: curta para acontecimentos, longa para histórias. */
export function validadeHoras(categoria, kind) {
  if (kind === 'historia') return 14 * 24;
  return categoria === 'previsao' ? 12 : categoria === 'tempo' ? 18 : 24;
}

// ── PNG: acrescentar um bloco de texto (iTXt) sem mexer na imagem ──
let CRC_TABLE = null;
export function crc32(bytes) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Devolve a PNG com um bloco iTXt (texto UTF-8, sem compressão) antes do IEND. */
export function pngWithText(png, keyword, text) {
  const src = png instanceof Uint8Array ? png : new Uint8Array(png);
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  let off = 8, iend = -1;
  while (off + 8 <= src.length) {
    const len = dv.getUint32(off);
    const type = String.fromCharCode(...src.subarray(off + 4, off + 8));
    if (type === 'IEND') { iend = off; break; }
    off += 12 + len;
  }
  if (iend < 0) throw new Error('PNG sem IEND');
  const enc = new TextEncoder();
  const kw = enc.encode(keyword), tx = enc.encode(text);
  const data = new Uint8Array(kw.length + 5 + tx.length);
  data.set(kw, 0); // keyword, \0, compressão 0, método 0, língua '' \0, palavra traduzida '' \0
  data.set(tx, kw.length + 5);
  const chunk = new Uint8Array(12 + data.length);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0, data.length);
  chunk.set(enc.encode('iTXt'), 4);
  chunk.set(data, 8);
  cv.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  const out = new Uint8Array(src.length + chunk.length);
  out.set(src.subarray(0, iend), 0);
  out.set(chunk, iend);
  out.set(src.subarray(iend), iend + chunk.length);
  return out;
}

/** Lê o texto de um bloco iTXt (para os testes e para conferir na app). */
export function pngText(png, keyword) {
  const src = png instanceof Uint8Array ? png : new Uint8Array(png);
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const dec = new TextDecoder();
  let off = 8;
  while (off + 8 <= src.length) {
    const len = dv.getUint32(off);
    const type = String.fromCharCode(...src.subarray(off + 4, off + 8));
    if (type === 'iTXt') {
      const d = src.subarray(off + 8, off + 8 + len);
      const z = d.indexOf(0);
      if (dec.decode(d.subarray(0, z)) === keyword) {
        let p = z + 3; // \0, compressão, método
        p = d.indexOf(0, p) + 1; // língua
        p = d.indexOf(0, p) + 1; // palavra traduzida
        return dec.decode(d.subarray(p));
      }
    }
    if (type === 'IEND') break;
    off += 12 + len;
  }
  return null;
}

// ── A ficha de cada figura ──

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtCurto = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}, ${d.getUTCHours()}h UTC`; };

/** Subtítulo de um diapositivo a partir dos dados no mapa: «Sismos de magnitude 2,5 ou mais · últimos 30 dias». */
export function descreverDados(x) {
  const on = new Set(x.on), ctx = x.ctx ?? {}, mode = x.mode ?? {};
  const P = [];
  if (on.has('sismo')) P.push(`Sismos de magnitude 2,5 ou mais · ${x.rangeLabel}`);
  if (on.has('incendio')) P.push('Focos de incêndio vistos por satélite');
  if (on.has('tempestade')) P.push(x.extratropical ? 'Ciclones e grandes tempestades' : 'Ciclones tropicais ativos');
  if (on.has('ondulacao')) P.push('Altura das ondas');
  if (ctx.pressao && ctx.vento) P.push('Pressão e vento');
  else if (ctx.pressao) P.push('Pressão ao nível do mar');
  else if (ctx.vento) P.push('Vento a 10 m');
  if (ctx.chuva) P.push(x.rainModel ? 'Chuva prevista' : mode.chuva === 'radar' ? 'Radar de chuva' : 'Chuva por satélite');
  if (ctx.sst) P.push(mode.sst === 'anom' ? 'Anomalia da temperatura do mar' : 'Temperatura do mar');
  if (ctx.fundo) P.push('Profundidade do fundo do mar');
  if (ctx.temp) P.push('Temperatura do ar');
  if (ctx.nuvens) P.push(x.forecast ? 'Nebulosidade prevista' : 'Nuvens por satélite');
  if (x.plates && !on.has('sismo')) P.push('Placas tectónicas');
  let s = P.slice(0, 2).join(' · ');
  const t = ctx.pressao || ctx.vento || ctx.temp || (ctx.nuvens && x.forecast) || (ctx.chuva && x.rainModel) ? x.meteoValid : on.has('ondulacao') && x.waveGrid ? x.waveValid : null;
  if (t && !on.has('sismo')) s += ` · NOAA, ${fmtCurto(t)}`;
  return s;
}

const COM_ARTIGO = new Set(['Porto', 'Funchal', 'Cairo', 'Rio de Janeiro', 'Recife', 'Panamá', 'Mindelo']);

/** Onde fica o mapa, em português: { de: 'dos Açores', nome: 'Açores' }. `city` só se o centro estiver a menos de 150 km. */
export function areaLabel({ center, zoom, city = null, ocean = null }) {
  const lat = center.lat, lon = center.lng ?? center.lon;
  if (zoom < 2.3) return { de: 'do mundo', nome: 'Mundo' };
  const r = regionPT(lat, lon);
  if (r === 'Continente') return { de: 'de Portugal continental', nome: 'Portugal continental' };
  if (r === 'Açores') return { de: 'dos Açores', nome: 'Açores' };
  if (r === 'Madeira') return { de: 'da Madeira', nome: 'Madeira' };
  if (city && zoom >= 4) {
    const de = COM_ARTIGO.has(city) ? `do ${city}` : `de ${city}`;
    return { de: `da região ${de}`, nome: `Região ${de}` };
  }
  if (ocean) return { de: `do ${ocean}`, nome: ocean };
  return { de: 'do mundo', nome: 'Mundo' };
}

const INTERATIVO = /\b(clica|clicas|toca|carrega|escolhe|aproxima|experimenta|desafio)\b/i;
/** Tira as frases que só fazem sentido na app (clicar, tocar, carregar em ▶…). */
export function semInstrucoes(t) {
  return plain(t).split(/(?<=[.!?])\s+/).filter((f) => f && !INTERATIVO.test(f)).join(' ');
}

const TAGS = {
  sismo: ['#sismos'], vulcao: ['#vulcões'], tempestade: ['#ciclones'], incendio: ['#incêndios'], cheia: ['#cheias'],
  seca: ['#seca'], calor: ['#temperatura'], ar: ['#qualidadedoar'], ondulacao: ['#ondulação', '#mar'],
  vento: ['#vento'], pressao: ['#meteorologia'], chuva: ['#chuva'], sst: ['#oceano'], plates: ['#placastectónicas'], fundo: ['#oceano'], nuvens: ['#nuvens'], temp: ['#temperatura'],
};

const LAYER_ALT = {
  vento: 'o vento a 10 m (as linhas mostram o caminho e a cor a força: branco, fraco; amarelo a vermelho, forte)',
  ventoMancha: 'o vento a 10 m (as cores de fundo mostram a força e as linhas o caminho)',
  pressao: 'as isóbaras da pressão ao nível do mar, com os anticiclones (A) e as depressões (B)',
  chuva: 'a chuva (dos tons verdes, chuva fraca, aos violetas, chuva muito forte)',
  chuvaModelo: 'a chuva prevista pelo modelo (dos tons verdes, chuva fraca, aos violetas, chuva muito forte) e a neve (branco)',
  sst: 'a temperatura da superfície do mar',
  sstAnom: 'a diferença da temperatura do mar face ao normal (azul, mais frio; vermelho, mais quente)',
  ondulacao: 'a altura das ondas (cor do tracejado: ciano, até 2 m; anil e violeta, mais altas) e o sentido em que viajam',
  ondulacaoMancha: 'a altura das ondas (cores de fundo) e o sentido em que viajam (tracejado)',
  sismo: 'os sismos de magnitude 2,5 ou mais (cor = profundidade, tamanho = magnitude)',
  vulcao: 'os vulcões ativos (triângulos)', tempestade: 'os ciclones tropicais e os seus trajetos', incendio: 'os focos de incêndio vistos por satélite',
  cheia: 'as cheias em curso', seca: 'as secas em curso', calor: 'a temperatura face ao normal', ar: 'a qualidade do ar nas cidades',
  plates: 'as fronteiras das placas tectónicas',
  fundo: 'a profundidade do fundo do mar (azul mais escuro, mais fundo), com o relevo submarino sombreado',
  temp: 'a temperatura do ar a 2 m (azul, frio; verde e amarelo, ameno; laranja e vermelho, quente), com isotérmicas de 5 em 5 °C',
  nuvens: 'as nuvens vistas por satélite em infravermelho (mais brancas, mais altas e frias)',
  nuvensModelo: 'a nebulosidade prevista pelo modelo (mais branco, céu mais coberto)',
};

const fmtData = (t) => new Date(t).toLocaleString('pt-PT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(/(\d{2}):(\d{2})$/, '$1h$2').replace(/h00$/, 'h').replace(/às 0(\d)h/, 'às $1h') + ' UTC';
const fmtDia = (t) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });

/** Frases do texto de rascunho para um mapa só com camadas. */
function textoMapa(x) {
  const L = [];
  const quando = (t) => (t ? ` (${fmtData(t)})` : '');
  const para = (t) => (t ? ` para ${fmtData(t)}` : '');
  if (x.ctx.vento) L.push(`🌬️ O vento a 10 metros do chão previsto pelo modelo GFS da NOAA${para(x.meteoValid)}. ${x.windFill && x.mode.vento !== 'setas' ? 'As cores de fundo mostram a força do vento e as linhas o caminho que ele faz.' : 'As linhas mostram o caminho do vento e a cor a sua força: branco quando é fraco, amarelo, laranja e vermelho quando é forte.'}`);
  if (x.ctx.pressao) L.push(`〽️ A pressão ao nível do mar prevista pelo modelo GFS da NOAA${para(x.meteoValid)}. As isóbaras ligam os pontos com a mesma pressão: A marca os anticiclones e B as depressões.`);
  if (x.on.includes('ondulacao')) {
    L.push(x.waveGrid
      ? `〰️ A ondulação prevista pelo modelo de ondas WaveWatch III da NOAA${para(x.waveValid)}. ${x.waveFill ? 'As cores de fundo mostram a altura das ondas e o tracejado o caminho que fazem até à costa.' : 'O tracejado mostra o caminho das ondas até à costa e a cor a sua altura.'}`
      : '〰️ A altura das ondas e o sentido em que viajam.');
  }
  if (x.ctx.chuva) {
    L.push(x.rainModel
      ? `🌧️ A chuva prevista pelo modelo GFS da NOAA${para(x.meteoValid)}: dos tons verdes, chuva fraca, aos violetas, chuva muito forte. A neve está a branco.`
      : x.mode.chuva === 'radar'
      ? `🌧️ A chuva da última hora vista pelos radares meteorológicos${quando(x.rainTime)}.`
      : `🌧️ A chuva vista do espaço pelos satélites da missão GPM da NASA${quando(x.rainTime)}.`);
  }
  if (x.ctx.temp) L.push(`🌤️ A temperatura do ar a 2 metros do chão prevista pelo modelo GFS da NOAA${para(x.meteoValid)}. As isotérmicas unem os pontos com a mesma temperatura, de 5 em 5 °C.`);
  if (x.ctx.nuvens) {
    L.push(x.forecast
      ? `☁️ A nebulosidade prevista pelo modelo GFS da NOAA${para(x.meteoValid)}: quanto mais branco, mais coberto o céu.`
      : `☁️ As nuvens vistas pelos satélites geoestacionários, em infravermelho (EUMETSAT${x.cloudTime ? `, ${fmtData(x.cloudTime)}` : ''}): quanto mais brancas, mais altas e frias.`);
  }
  if (x.ctx.sst) {
    L.push(x.mode.sst === 'anom'
      ? '🐠 Onde o mar está mais quente ou mais frio do que o normal, segundo os satélites da NASA.'
      : '🐠 A temperatura da superfície do mar vista por satélite. A linha vermelha marca os 26,5 °C, o mínimo para um ciclone tropical nascer.');
  }
  if (x.on.includes('sismo') && Number.isFinite(x.counts?.sismo)) L.push(`🫨 ${x.counts.sismo} sismos de magnitude 2,5 ou mais registados pelo USGS nos ${x.rangeLabel}.`);
  if (x.on.includes('vulcao')) L.push('🌋 Os vulcões ativos ou em erupção.');
  if (x.on.includes('tempestade')) L.push(x.extratropical ? '🌀 Os ciclones e as grandes tempestades, com os seus trajetos.' : '🌀 Os ciclones tropicais ativos e os seus trajetos.');
  if (x.on.includes('incendio')) L.push('🔥 Os focos de incêndio detetados pelos satélites VIIRS (NASA FIRMS).');
  if (x.on.includes('cheia')) L.push('🌊 As cheias em curso, segundo o GDACS.');
  if (x.on.includes('seca')) L.push('🏜️ As secas em curso, segundo o GDACS.');
  if (x.on.includes('calor')) L.push('🌡️ A temperatura média de hoje face ao normal de 1991–2020: onde está mais quente e mais frio do que é costume.');
  if (x.on.includes('ar')) L.push('🌫️ A qualidade do ar nas cidades, segundo o índice europeu (Copernicus CAMS).');
  if (x.plates) L.push('🧩 As linhas mostram as fronteiras das placas tectónicas.');
  return L.join('\n\n');
}

/**
 * A ficha que vai dentro da PNG. `x` junta o que a app sabe no momento da captura:
 * { title, sub, defaults:{title,sub}, kind, story, stepIndex, stepCount, step, ev, catName, catIcon, explanation,
 *   on:[], plates, ctx, mode, meteoValid, meteoCoarse, waveGrid, waveValid, rainTime, hist, center, zoom, area, rangeLabel, counts, now, link }
 */
export function buildFicha(x) {
  const now = x.now ?? Date.now();
  const dia = new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
  const ctxOn = Object.keys(x.ctx).filter((k) => x.ctx[k]);
  const lista = fontesFor({ on: new Set(x.on), plates: x.plates, ctx: x.ctx, mode: x.mode, meteoCoarse: x.meteoCoarse, waveGrid: x.waveGrid, hist: x.hist, forecast: x.forecast });
  const categoria = categoriaFor({ kind: x.kind, ev: x.ev, on: new Set(x.on), ctx: x.ctx, waveGrid: x.waveGrid, center: x.center, zoom: x.zoom, now, forecast: x.forecast, rainModel: x.rainModel });
  const dados = {};
  let serie, capa, texto, local = null, alvo = x.center;
  const tags = new Set();

  if (x.kind === 'historia') {
    const iso = x.story.isoline ?? {};
    serie = `historia-${slug(x.story.id)}`;
    const linhas = [...(iso.linhas ?? [])];
    capa = { titulo: x.story.title, onde_quando: `${iso.onde ?? 'História guiada'} · ${fmtDia(now)}`, linhas: linhas.length ? linhas.slice(0, 4) : null };
    texto = semInstrucoes(x.step.text);
    if (x.story.local && LOCAIS.includes(x.story.local)) local = x.story.local;
  } else if (x.kind === 'evento') {
    const ev = x.ev;
    alvo = { lat: ev.lat, lon: ev.lon };
    local = localFor(ev.lat, ev.lon);
    const quando = Number.isFinite(ev.time) ? fmtDia(ev.time) : '';
    if (String(ev.id).startsWith('wg-')) {
      serie = `ondulacao-${slug(x.area.nome)}-${dia}`;
      dados.altura_m = Math.round(ev.mag * 10) / 10;
      dados.periodo_s = Math.round(ev.extra.period * 10) / 10;
      dados.direcao_graus = Math.round(ev.extra.dir);
      capa = { titulo: 'Ondulação forte', onde_quando: `${x.area.nome} · ${quando}`,
        numero: `${fmtNum(ev.mag)} m`, cor: ev.mag >= 8 ? 'vermelho' : ev.mag >= 5 ? 'laranja' : ev.mag >= 3 ? 'amarelo' : 'neutro',
        numero_legenda: `de altura significativa das ondas, com período de ${fmtNum(ev.extra.period)} s` };
      if (ev.mag < 3) capa.titulo = 'Estado do mar';
    } else {
      const id = String(ev.id).replace(/^(us|eo|gd|et)-/, '');
      serie = `${ev.cat}-${slug(id)}`;
      capa = { titulo: ev.title, onde_quando: [x.catName, quando].filter(Boolean).join(' · ') };
      if (ev.cat === 'sismo') {
        dados.magnitude = ev.mag;
        dados.profundidade_km = Math.round(ev.depth);
        const classe = ev.mag >= 7 ? 'Sismo muito forte' : ev.mag >= 6 ? 'Sismo forte' : ev.mag >= 5 ? 'Sismo moderado' : 'Sismo';
        capa = { titulo: classe, onde_quando: [ev.title, quando].filter(Boolean).join(' · '),
          numero: fmtNum(ev.mag), cor: ev.mag >= 7 ? 'vermelho' : ev.mag >= 6 ? 'laranja' : ev.mag >= 5 ? 'amarelo' : 'neutro',
          numero_legenda: `de magnitude, a ${fmtNum(Math.round(ev.depth), 0)} km de profundidade` };
      }
    }
    const nome = ev.cat === 'sismo' ? `Sismo de magnitude ${fmtNum(ev.mag)}` : capa.titulo;
    const head = `${x.catIcon} ${nome}${nome === ev.title ? '' : ` — ${ev.title}`}`;
    const pars = (x.explanation?.paragraphs ?? []).map(semInstrucoes).filter(Boolean).slice(0, 3);
    texto = [head, ...pars].join('\n\n');
  } else {
    serie = `mapa-${slug([...ctxOn, ...x.on.filter((c) => c !== 'calor' || ctxOn.length === 0)].join('-') || 'mapa')}-${dia}`;
    capa = { titulo: x.defaults?.title || x.title, onde_quando: `${x.area.nome} · ${fmtDia(now)}` };
    texto = textoMapa(x);
    if (Number.isFinite(x.counts?.sismo) && x.on.includes('sismo')) dados.sismos = x.counts.sismo;
  }

  const tagsHistoria = x.kind === 'historia' ? x.story.isoline?.hashtags : null;
  if (tagsHistoria) tagsHistoria.forEach((t) => tags.add(t));
  else {
    for (const c of x.on) (TAGS[c] ?? []).forEach((t) => tags.add(t));
    for (const k of ctxOn) (TAGS[k] ?? []).forEach((t) => tags.add(t));
    if (x.plates) tags.add('#placastectónicas');
    const r = alvo ? regionPT(alvo.lat, alvo.lng ?? alvo.lon) : null;
    if (r === 'Açores') tags.add('#Açores');
    else if (r === 'Madeira') tags.add('#Madeira');
    else if (r) tags.add('#Portugal');
    tags.add(categoria === 'analise' ? '#geografia' : '#tempo');
  }

  const camadas = [...ctxOn.map((k) => (k === 'sst' && x.mode.sst === 'anom' ? 'sstAnom' : k === 'vento' && x.windFill && x.mode.vento !== 'setas' ? 'ventoMancha' : k === 'nuvens' && x.forecast ? 'nuvensModelo' : k === 'chuva' && x.rainModel ? 'chuvaModelo' : k)), ...x.on.map((c) => (c === 'ondulacao' && x.waveFill && x.waveGrid ? 'ondulacaoMancha' : c)), ...(x.plates ? ['plates'] : [])]
    .map((k) => LAYER_ALT[k]).filter(Boolean);
  const marca = x.kind === 'evento' && x.ev?.cat === 'sismo' ? ', com o sismo assinalado' : '';
  let alt = `Mapa ${x.area.de}${marca}: ${camadas.length ? camadas.join('; ') : 'imagem de satélite da NASA'}.`;
  if (alt.length > 300) alt = `${alt.slice(0, 296).replace(/[;,]?\s+\S*$/, '')}…`;
  capa.alt = `Capa: ${capa.titulo}${capa.onde_quando ? `, ${capa.onde_quando}` : ''}.`.slice(0, 300);

  return {
    versao: 1, origem: ORIGEM, tipo: x.kind, serie,
    passo: x.kind === 'historia' ? x.stepIndex + 1 : 1,
    passos: x.kind === 'historia' ? x.stepCount : 1,
    lote: x.lote || undefined, // exportação de uma história inteira: as figuras do mesmo lote fazem um carrossel
    exportados: x.exportCount || undefined,
    historia: x.kind === 'historia' ? { id: x.story.id, titulo: x.story.title, icone: x.story.icon, resumo: x.story.summary } : undefined,
    categoria, validade_horas: validadeHoras(categoria, x.kind),
    titulo: x.title, subtitulo: x.sub, alt,
    sugestao: x.defaults, // título e subtítulo que a app sugeriu (os números destes vêm dos dados)
    fontes: fontesLinha(lista), fontes_lista: lista, creditos: `Dados: ${fontesLinha(lista, ' · ')}`,
    local, capa, texto, hashtags: [...tags].filter(Boolean).slice(0, 8), dados, ligacao: x.link,
  };
}
