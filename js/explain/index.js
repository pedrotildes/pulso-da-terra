// Motor de explicações "Porquê aqui?" — regras geográficas simples, em português de Portugal.
// Os textos usam [[termo]] / [[termo|texto]] para ligar ao glossário e **negrito**.
import { nearestBoundary, subductionFor, boundaryName, plateName, regionFor, BOUNDARY } from './tectonics.js';
import { haversineKm } from '../lib/geo.js';
import { fmtDateTime, fmtDate } from '../lib/time.js';
import { normalForDate } from '../lib/heat.js';
import { eaqiCategory } from '../lib/aqi.js';
import { countryPT } from '../lib/countries.js';
import { nearestCity } from '../data/openmeteo.js';
import { isExtratropical, stormRegion } from '../data/etstorms.js';

const nf = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('pt-PT', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const km = (d) => `${nf(d < 10 ? d : Math.round(d / 5) * 5)} km`;
const signed = (n, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), d)}`;

const DIRS = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
export const dirName = (deg) => DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

export function bearing(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r);
  const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}

// ───────────────────────────── Sismos ─────────────────────────────
const TYPE_TEXT = {
  SUB: 'Aqui as placas aproximam-se e uma delas mergulha por baixo da outra numa [[zona de subducção]]. A placa que desce fica presa à de cima; a tensão acumula-se durante anos ou séculos até a rocha ceder de repente — e é isso um sismo.',
  OCB: 'Aqui as placas aproximam-se e uma delas mergulha por baixo da outra ([[zona de subducção]]). A tensão acumula-se até a rocha ceder de repente, libertando energia sob a forma de ondas sísmicas.',
  CCB: 'Aqui dois blocos continentais chocam ([[colisão continental]]). Como nenhum consegue afundar, a crosta dobra-se, parte-se em falhas e ergue montanhas — e cada rutura é um sismo.',
  OSR: 'Aqui as placas afastam-se ao longo de uma [[dorsal oceânica]]. O [[magma]] sobe e cria crosta nova; ao ser esticada, a rocha parte-se em falhas, gerando sismos geralmente pouco profundos e moderados.',
  CRB: 'Aqui um continente está a ser esticado e a partir-se num [[rifte]]. A crosta abre fendas e afunda em blocos, provocando sismos e, por vezes, vulcanismo.',
  OTF: 'Aqui as placas deslizam lado a lado ao longo de uma [[falha transformante]]. As rochas prendem-se e soltam-se aos solavancos, gerando sismos superficiais.',
  CTF: 'Aqui as placas deslizam lado a lado ao longo de uma [[falha transformante]] em terra. As rochas prendem-se e soltam-se aos solavancos, gerando sismos superficiais que se sentem muito bem.',
};

function magnitudeWords(M) {
  if (M < 4) return 'pequeno — normalmente só é sentido perto do epicentro';
  if (M < 5) return 'ligeiro — sentido por muitas pessoas na região, raramente causa danos';
  if (M < 6) return 'moderado — pode causar danos em construções frágeis perto do epicentro';
  if (M < 7) return 'forte — pode causar danos sérios numa área de dezenas de quilómetros';
  if (M < 8) return 'muito forte — capaz de causar destruição numa área vasta';
  return 'enorme — dos maiores que podem acontecer na Terra';
}

function velocityWords(vel) {
  const r = vel / 35; // as unhas crescem ~35 mm/ano
  if (r < 0.75) return 'mais devagar do que crescem as unhas (≈ 35 mm/ano)';
  if (r <= 1.3) return 'mais ou menos à velocidade a que crescem as unhas';
  return `cerca de ${nf(r, 1)} vezes mais depressa do que crescem as unhas`;
}

function speedText(vel) {
  if (!(vel > 0)) return [];
  return [`Neste troço, as placas movem-se cerca de **${nf(vel)} mm por ano** uma em relação à outra — ${velocityWords(vel)}. Parece pouco, mas ao fim de 100 anos ${Math.round(vel / 10) === 1 ? 'é 1 metro' : `são ${vel < 10 ? `${nf(vel * 10)} centímetros` : `${nf(vel / 10)} metros`}`} de deslocamento acumulado.`];
}

function explainQuake(ev, ctx) {
  const P = [];
  const facts = [];
  const M = ev.mag ?? 0;
  const depth = Math.max(0, ev.depth ?? 0);
  const nb = ctx.plates ? nearestBoundary(ev.lat, ev.lon, ctx.plates) : null;
  const region = regionFor(ev.lat, ev.lon);
  // Os sismos fundos acontecem dentro da placa que mergulha: a fronteira mais próxima à superfície pode não ter nada a ver.
  const deep = depth >= 70;
  const slab = deep && ctx.plates ? subductionFor(ev.lat, ev.lon, depth, ctx.plates) : null;
  const near = nb && nb.distKm <= 400;
  let headline;

  if (slab?.sub) {
    headline = depth < 300 ? 'Sismo numa zona de subducção' : 'Sismo profundo numa zona de subducção';
    P.push(`A causa mais provável é a **${plateName(slab.sub)}**, que mergulha por baixo da **${plateName(slab.over)}** numa [[zona de subducção]]. ${slab.distKm >= 50
      ? `Começa a descer numa fossa a cerca de ${km(slab.distKm)} do [[epicentro]] e, quando chega por baixo desta região, já vai muito fundo.` : 'Por baixo desta região, já vai muito fundo.'}`);
  } else if (deep) {
    headline = 'Sismo num resto de placa a afundar-se';
    P.push(slab?.text ?? 'A esta profundidade, o [[manto]] é quente demais para se partir: os sismos só acontecem dentro de pedaços frios de [[placa tectónica|placas]] que se afundaram. O modelo de placas da app não mostra aqui uma [[zona de subducção]] ativa, por isso a explicação mais provável é um resto de uma placa antiga.');
  } else if (near) {
    headline = `Sismo junto a ${boundaryName(nb.info)}`;
    P.push(`O [[epicentro]] fica a cerca de ${km(nb.distKm)} da fronteira entre a **${plateName(nb.a)}** e a **${plateName(nb.b)}**, uma fronteira ${nb.info.tipo}. ${TYPE_TEXT[nb.cls]}`);
    P.push(...speedText(nb.vel));
  } else {
    headline = 'Sismo no interior de uma placa';
    P.push(`Este sismo aconteceu no interior de uma [[placa tectónica]]${nb ? `: a fronteira mais próxima (${boundaryName(nb.info)}) fica a cerca de ${km(nb.distKm)}` : ''}. Mesmo longe das fronteiras, a crosta acumula tensões transmitidas pelo movimento das placas e liberta-as em falhas antigas. Estes sismos são menos frequentes, mas podem surpreender.`);
  }

  if (depth < 70) {
    P.push(`O [[hipocentro]] ficou a **${nf(depth)} km** de profundidade: é um sismo superficial, o tipo que mais se sente à superfície e que mais estragos pode causar.`);
  } else if (depth < 300) {
    P.push(`O [[hipocentro]] ficou a **${nf(depth)} km** de profundidade (sismo intermédio), dentro da placa que se afunda. À medida que desce, a placa dobra-se, é esticada pelo próprio peso e aquece, libertando água das suas rochas. Por isso parte-se por dentro.`);
  } else {
    P.push(`O [[hipocentro]] ficou a **${nf(depth)} km** de profundidade — um sismo profundo! A placa que se afunda continua fria e rígida, enquanto o [[manto]] à volta é muito quente e flui. Por isso ainda se parte a centenas de quilómetros de profundidade, ao longo da [[zona de Wadati-Benioff]].`);
  }
  if (slab?.vel > 0) P.push(...speedText(slab.vel));

  if (region) P.push(`📍 **${region.nome}.** ${region.text}`);

  P.push(`Com [[magnitude]] ${nf(M, 1)}, é um sismo ${deep
    ? `${magnitudeWords(M).split(' — ')[0]}. Como foi fundo, abala menos a superfície do que um sismo superficial com a mesma magnitude, mas pode sentir-se mais longe`
    : magnitudeWords(M)}. Cada ponto a mais na escala corresponde a cerca de 32 vezes mais energia.`);

  if (ctx.quakes?.length) {
    const after = ctx.quakes.filter((q) => q.id !== ev.id && q.time > ev.time && (q.mag ?? 0) <= M &&
      haversineKm(ev.lat, ev.lon, q.lat, q.lon) <= 100);
    if (after.length >= 2) P.push(`Desde então, registaram-se **${after.length} sismos** num raio de 100 km, de magnitude igual ou inferior — muito provavelmente [[réplica|réplicas]]. Usa a linha do tempo (▶) para as ver aparecer.`);
  }
  if (ev.extra?.tsunami) P.push('⚠️ A USGS assinalou este sismo como estando numa zona onde pode haver [[tsunami]]. É um indicador automático — os avisos oficiais cabem às autoridades de cada país.');

  facts.push(['Magnitude', `${nf(M, 1)}${ev.extra?.magType ? ` (${ev.extra.magType})` : ''}`]);
  facts.push(['Profundidade', `${nf(depth, 1)} km`]);
  facts.push(['Data e hora', fmtDateTime(ev.time)]);
  if (slab?.sub) {
    facts.push(['Placa que mergulha', plateName(slab.sub)], ['Por baixo da', plateName(slab.over)]);
    if (slab.distKm >= 50) facts.push(['Distância à fossa', km(slab.distKm)]);
    if (slab.vel > 0) facts.push(['Velocidade relativa', `${nf(slab.vel)} mm/ano`]);
  } else if (nb && !deep) {
    facts.push(['Fronteira mais próxima', `${nb.info.nome} (${km(nb.distKm)})`]);
    facts.push(['Placas', `${plateName(nb.a)} · ${plateName(nb.b)}`]);
    if (nb.vel > 0) facts.push(['Velocidade relativa', `${nf(nb.vel)} mm/ano`]);
  }
  if (ev.extra?.felt) facts.push(['Relatos «senti-o»', nf(ev.extra.felt)]);
  return { headline, paragraphs: P, facts, showPlates: true, boundary: nb };
}

// ───────────────────────────── Vulcões ─────────────────────────────
const VTYPE = [
  [/stratovolcano/i, 'estratovulcão', 'estratovulcão'],
  [/shield/i, 'vulcão-escudo', 'vulcão-escudo'],
  [/caldera/i, 'caldeira', 'caldeira'],
  [/volcanic field/i, 'campo vulcânico'],
  [/submarine/i, 'vulcão submarino'],
  [/complex/i, 'complexo vulcânico'],
  [/lava dome/i, 'domo de lava'],
  [/pyroclastic cone/i, 'cone piroclástico'],
  [/fissure/i, 'fissura eruptiva'],
  [/maar/i, 'maar (cratera de explosão)'],
  [/tuff cone/i, 'cone de tufo'],
  [/lava cone/i, 'cone de lava'],
];
export function volcanoTypePT(t = '') {
  const m = VTYPE.find(([re]) => re.test(t));
  return m ? { nome: m[1], termo: m[2] } : { nome: t ? t.toLowerCase() : 'vulcão' };
}

export function findVolcano(ev, ctx, maxKm = 60) {
  const rows = ctx.volcanoes?.rows;
  if (!rows) return null;
  if (ev.extra?.vnum) return rows.find((r) => r[8] === ev.extra.vnum) ?? null;
  let best = null, bd = Infinity;
  for (const r of rows) {
    const d = haversineKm(ev.lat, ev.lon, r[2], r[3]);
    if (d < bd) { bd = d; best = r; }
  }
  return bd <= maxKm ? best : null;
}

const inPacificRim = (lat, lon) => lon >= 95 || lon <= -60 || (lat < -10 && lon >= 140);

function explainVolcano(ev, ctx) {
  const P = [];
  const facts = [];
  const v = findVolcano(ev, ctx);
  const setting = v?.[7] || '';
  const nb = ctx.plates ? nearestBoundary(ev.lat, ev.lon, ctx.plates) : null;
  let kind = /^subduction/i.test(setting) ? 'sub' : /^rift/i.test(setting) ? 'rift' : /^intraplate/i.test(setting) ? 'intra' : null;
  if (!kind && nb) kind = nb.distKm > 400 ? 'intra' : nb.info.tipo === 'convergente' ? 'sub' : nb.info.tipo === 'divergente' ? 'rift' : null;
  const region = regionFor(ev.lat, ev.lon);
  let headline = 'Vulcão ativo';

  if (kind === 'sub') {
    headline = 'Vulcão de zona de subducção';
    P.push('Este vulcão fica junto a uma [[zona de subducção]]: a placa que mergulha arrasta água para o [[manto]], o que baixa o ponto de fusão das rochas e gera [[magma]]. Esse magma é viscoso e rico em gases, por isso as erupções tendem a ser **explosivas**, com colunas de cinzas e fluxos piroclásticos.');
    if (inPacificRim(ev.lat, ev.lon)) P.push('Faz parte do [[anel de fogo]], a cintura de vulcões e sismos que rodeia o Pacífico.');
  } else if (kind === 'rift') {
    headline = 'Vulcão onde as placas se afastam';
    P.push('Este vulcão fica numa zona onde as placas se afastam ([[rifte]] ou [[dorsal oceânica]]). Quando a pressão diminui, o manto funde parcialmente e sobe magma basáltico, muito fluido: as erupções costumam ser **efusivas**, com escoadas e fontes de lava.');
  } else if (kind === 'intra') {
    headline = 'Vulcão de ponto quente';
    P.push('Este vulcão fica longe das fronteiras de placas. A explicação mais provável é um [[ponto quente]]: uma pluma de material muito quente que sobe do manto profundo e «fura» a placa por cima.');
  } else {
    P.push('Os vulcões formam-se onde o [[magma]] consegue chegar à superfície — sobretudo nas fronteiras de placas e nos pontos quentes.');
  }
  const slab = kind === 'sub' && ctx.plates ? subductionFor(ev.lat, ev.lon, 110, ctx.plates) : null; // por baixo dos vulcões, a placa vai a uns 110 km
  if (slab?.sub) P.push(`Aqui é a **${plateName(slab.sub)}** que mergulha por baixo da **${plateName(slab.over)}**${slab.distKm >= 50 ? `, a partir de uma fossa a cerca de ${km(slab.distKm)}` : ''}.`);
  else if (nb) P.push(`A fronteira de placas mais próxima é ${boundaryName(nb.info)}, a cerca de ${km(nb.distKm)} (entre a ${plateName(nb.a)} e a ${plateName(nb.b)}).`);
  if (v) {
    const t = volcanoTypePT(v[4]);
    const last = v[6];
    const lastTxt = last == null ? 'sem data conhecida'
      : last >= 1900 ? `em ${last}` : last > 0 ? `no ano ${last}` : `há cerca de ${nf(2026 - last)} anos`;
    P.push(`É ${t.termo ? `um [[${t.termo}]]` : `um ${t.nome}`} com ${nf(v[5])} m de altitude. A última erupção confirmada foi ${lastTxt}.`);
    facts.push(['Nome (GVP)', v[0]], ['País', countryPT(v[1])], ['Tipo', t.nome], ['Altitude', `${nf(v[5])} m`], ['Última erupção', last == null ? '—' : last > 0 ? String(last) : `${nf(-last)} a.C.`]);
  }
  if (region) P.push(`📍 **${region.nome}.** ${region.text}`);
  if (ev.time && ev.source !== 'Smithsonian GVP') facts.push(['Atividade reportada', fmtDate(ev.time)]);
  facts.push(['Fonte', ev.source]);
  return { headline, paragraphs: P, facts, showPlates: true, boundary: nb };
}

// ───────────────────────────── Tempestades ─────────────────────────────
export function stormBasin(lat, lon) {
  if (lat >= 0) {
    if (lon >= -100 && lon <= -10) return { bacia: 'Atlântico Norte', forte: 'furacão' };
    if (lon > -180 && lon < -100) return { bacia: 'Pacífico Nordeste', forte: 'furacão' };
    if (lon >= 100 || lon <= -180) return { bacia: 'Pacífico Noroeste', forte: 'tufão' };
    if (lon >= 40 && lon < 100) return { bacia: 'Índico Norte', forte: 'ciclone' };
    return { bacia: 'Atlântico', forte: 'furacão' };
  }
  if (lon >= 20 && lon < 135) return { bacia: 'Índico Sul', forte: 'ciclone tropical' };
  if (lon >= 135 || lon <= -120) return { bacia: 'Pacífico Sul', forte: 'ciclone tropical' };
  return { bacia: 'Atlântico Sul', forte: 'ciclone' };
}

export function saffirSimpson(kmh) {
  if (kmh < 63) return 'depressão tropical';
  if (kmh < 119) return 'tempestade tropical';
  if (kmh < 154) return 'categoria 1';
  if (kmh < 178) return 'categoria 2';
  if (kmh < 209) return 'categoria 3';
  if (kmh < 252) return 'categoria 4';
  return 'categoria 5';
}

const inSeason = (lat, month) => (lat >= 0 ? month >= 5 && month <= 10 : month >= 10 || month <= 3);

export const beaufort = (kmh) => [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118].filter((v) => kmh >= v).length;

/** Maior queda da pressão no centro em 24 h, em hPa, e se chega para «ciclogénese explosiva». */
export function deepening(track) {
  let best = { drop: 0, bomb: false };
  for (const a of track) {
    const b = track.find((p) => p.time - a.time === 24 * 3600e3);
    if (!b || a.p - b.p <= best.drop) continue;
    const lat = Math.abs((a.lat + b.lat) / 2) * (Math.PI / 180);
    best = { drop: a.p - b.p, bomb: a.p - b.p >= (24 * Math.sin(lat)) / Math.sin(Math.PI / 3) - 0.01 };
  }
  return best;
}

/** «para **nordeste** a cerca de 60 km/h» entre os dois últimos pontos */
function heading(tr) {
  if (tr.length < 2) return null;
  const a = tr.at(-2), b = tr.at(-1);
  const hours = (b.time - a.time) / 3600e3, dist = haversineKm(a.lat, a.lon, b.lat, b.lon);
  return hours > 0 && dist > 5 ? { dir: dirName(bearing(a.lat, a.lon, b.lat, b.lon)), speed: dist / hours } : null;
}

function explainExtratropical(ev, ctx) {
  const now = ctx.time ?? Date.now();
  const past = ev.track.filter((p) => p.time <= now), ahead = ev.track.filter((p) => p.time > now);
  const seen = past.length ? past : ev.track;
  const P = [], facts = [];
  const low = Math.min(...seen.map((p) => p.p)), wind = Math.max(...seen.map((p) => p.value)) * 1.852;
  const over = past.length > 0 && !ahead.length;
  const perto = (p) => {
    if (p.landLat == null) return '';
    const c = nearestCity(p.landLat, p.landLon, ctx.cities ?? [], 500);
    return c ? `, a cerca de ${km(c.distKm)} de ${c.name} (${countryPT(c.country)})` : `, ${stormRegion(p.landLat, p.landLon)}`;
  };

  P.push(`É um [[ciclone extratropical]]: uma tempestade das latitudes médias, onde o ar polar frio se encontra com o ar tropical quente. Esse contraste cria uma depressão com [[frente fria|frentes]], ventos fortes e chuva. É o tipo de tempestade que mais afeta Portugal no inverno.`);
  const { drop, bomb } = deepening(seen);
  P.push(`A [[pressão atmosférica]] no centro ${past.length ? 'desceu até' : 'deve descer até'} **${nf(low)} hPa** (o normal é 1013). Quanto mais baixa, mais forte é o vento à volta.${bomb
    ? ` E caiu muito depressa: **${nf(drop)} hPa em 24 horas**, o que se chama [[ciclogénese explosiva]].` : ''}`);
  const b = beaufort(wind);
  const land = seen.reduce((m, p) => (p.land > (m?.land ?? 0) ? p : m), null), home = Math.max(0, ...seen.map((p) => p.home ?? 0));
  P.push(`Segundo o modelo GFS da NOAA, o vento ${past.length ? 'chegou' : 'deve chegar'} aos **${nf(wind)} km/h**, força ${b} na [[escala de Beaufort]]${b === 12 ? ', a força de furacão' : ''}.${land?.land >= 80
    ? ` Em terra, as rajadas mais fortes foram de **${nf(land.land)} km/h**${perto(land)}.` : ''}${home >= 70 ? ` Em Portugal chegaram aos **${nf(home)} km/h**.` : ''}`);

  const h = heading(past);
  if (over) P.push(`Esta tempestade já se dissipou ou juntou-se a outra: o último registo é de ${fmtDateTime(past.at(-1).time)}.`);
  else if (h) P.push(`Desloca-se para **${h.dir}** a cerca de ${nf(h.speed)} km/h, levada pelos ventos de oeste que sopram em altitude nas latitudes médias.`);
  const next = ahead.reduce((m, p) => (!m || p.value > m.value ? p : m), null), nextHome = ahead.filter((p) => p.home >= 70).sort((x, y) => y.home - x.home)[0];
  if (past.length && next) {
    P.push(next.value * 1.852 > wind * 1.03 ? `O modelo prevê que fique mais forte: ventos de **${nf(next.value * 1.852)} km/h** em ${fmtDateTime(next.time)}.`
      : 'O modelo prevê que o pior já tenha passado: o vento não deve voltar a ser tão forte. Carrega em «Previsão» para ver o trajeto dos próximos dias.');
  }
  if (nextHome) P.push(`**Em Portugal**, o modelo prevê rajadas até **${nf(nextHome.home)} km/h**, com o pico em ${fmtDateTime(nextHome.time)}. Segue os avisos do IPMA.`);
  const rain = !over && past.length && ctx.meteo?.rainGrid ? ctx.meteo.rain(ev.lat, ev.lon) : NaN;
  if (rain >= 0.5) P.push(`Junto ao centro, o modelo dá cerca de **${nf(rain, 1)} mm de chuva por hora** (1 mm = 1 litro por metro quadrado).`);
  P.push('Estes valores vêm de um modelo com um ponto a cada 100 km, mais ou menos: em cabos, serras e ilhas o vento pode ser mais forte.');

  facts.push(['Pressão mais baixa', `${nf(low)} hPa`], ['Vento máximo', `${nf(wind)} km/h (força ${b})`]);
  if (land?.land >= 80) facts.push(['Rajada em terra', `${nf(land.land)} km/h`]);
  if (drop >= 10) facts.push(['Queda da pressão em 24 h', `${nf(drop)} hPa`]);
  if (h && !over) facts.push(['Deslocação', `${h.dir}, ${nf(h.speed)} km/h`]);
  facts.push(['Início', fmtDateTime(ev.time)], ['Fonte', ev.source]);
  return { headline: bomb ? 'Tempestade extratropical explosiva' : 'Tempestade extratropical', paragraphs: P, facts, showPlates: false };
}

function explainStorm(ev, ctx) {
  if (isExtratropical(ev)) return explainExtratropical(ev, ctx);
  const P = [];
  const facts = [];
  const lat = ev.lat, lon = ev.lon;
  const hemi = lat >= 0 ? 'norte' : 'sul';
  const kmh = ev.mag != null ? ev.mag * 1.852 : null;
  const { bacia, forte } = stormBasin(lat, lon);
  const tropical = Math.abs(lat) < 35 || /ciclone|tuf|furac|tropical/i.test(ev.title);
  const cat = kmh != null ? saffirSimpson(kmh) : null;
  let headline = tropical ? `Ciclone tropical no ${bacia}` : 'Tempestade das latitudes médias';

  if (tropical) {
    P.push('Os ciclones tropicais nascem sobre mares quentes, com a [[temperatura da superfície do mar]] acima de 26,5 °C. A água evapora, o ar húmido sobe, condensa em nuvens e liberta calor — e esse calor alimenta a tempestade como o combustível de um motor.');
    const sst = ctx.now?.marine?.current?.sea_surface_temperature;
    if (sst != null) P.push(`Neste momento, a água do mar aqui está a **${nf(sst, 1)} °C** — ${sst >= 26.5 ? 'quente o suficiente para manter o ciclone' : 'abaixo dos 26,5 °C, por isso o ciclone tende a enfraquecer'}.`);
    P.push(`Está a ${nf(Math.abs(lat), 1)}° de latitude ${hemi}. O [[efeito de Coriolis]], causado pela rotação da Terra, faz o ar que converge para o centro de [[baixa pressão]] rodar — no hemisfério ${hemi} ${lat >= 0 ? 'ao contrário dos ponteiros do relógio' : 'no sentido dos ponteiros do relógio'}. Junto ao equador (menos de ~5°) este efeito é quase nulo, por isso aí não se formam ciclones.`);
    const month = new Date(ev.time).getUTCMonth();
    P.push(inSeason(lat, month)
      ? `Estamos na época dos ciclones do hemisfério ${hemi} (${lat >= 0 ? 'junho a novembro' : 'novembro a abril'}), quando o mar está mais quente.`
      : `Curiosidade: está fora da época habitual de ciclones do hemisfério ${hemi} (${lat >= 0 ? 'junho a novembro' : 'novembro a abril'}).`);
  } else {
    P.push('Esta tempestade formou-se nas latitudes médias, onde o ar polar frio se encontra com o ar tropical quente. O contraste de temperatura cria uma depressão com [[frente fria|frentes]], ventos fortes e chuva — é o tipo de tempestade que mais afeta Portugal no inverno.');
    P.push('O vento sopra das altas para as baixas pressões: quanto mais baixa a [[pressão atmosférica]] no centro da depressão, mais forte é o vento à sua volta.');
  }

  const tr = ev.track ?? [];
  if (tr.length >= 2) {
    const a = tr.at(-2), b = tr.at(-1);
    const hours = (b.time - a.time) / 3600e3;
    const dist = haversineKm(a.lat, a.lon, b.lat, b.lon);
    if (hours > 0 && dist > 5) {
      const dir = dirName(bearing(a.lat, a.lon, b.lat, b.lon));
      P.push(`No último registo deslocava-se para **${dir}** a cerca de ${nf(dist / hours)} km/h, empurrado pelos ventos de grande escala: os alísios nos trópicos e, mais longe do equador, os ventos de oeste — é por isso que muitas trajetórias fazem uma curva.`);
      facts.push(['Deslocação', `${dir}, ${nf(dist / hours)} km/h`]);
    }
  }
  const rain = ctx.meteo?.rainGrid ? ctx.meteo.rain(lat, lon) : NaN;
  if (rain >= 0.5) P.push(`O modelo GFS da NOAA prevê cerca de **${nf(rain, 1)} mm de chuva por hora** junto ao centro (1 mm = 1 litro por metro quadrado). Liga a camada «Chuva» para ver as bandas de chuva.`);
  if (kmh != null) {
    P.push(`Ventos máximos registados: **${nf(kmh)} km/h** (${nf(ev.mag)} nós) — ${cat} na [[escala Saffir-Simpson]].${kmh >= 119 ? ` Nesta bacia, a partir de 119 km/h chama-se ${forte}.` : ''}`);
    facts.push(['Vento máximo', `${nf(kmh)} km/h`], ['Categoria', cat]);
  }
  facts.push(['Bacia', bacia], ['Início', fmtDateTime(ev.time)]);
  if (tr.length) facts.push(['Pontos da trajetória', String(tr.length)]);
  return { headline, paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Incêndios ─────────────────────────────
function fireSeason(lat, month) {
  const a = Math.abs(lat);
  if (a < 23.5) {
    const dry = lat >= 0 ? month >= 10 || month <= 3 : month >= 4 && month <= 9;
    return dry
      ? 'Estamos na [[estação seca]] desta região tropical: a erva das savanas seca e muitos destes fogos são [[queimada|queimadas]] para limpar campos e pastagens. Em África, nesta altura, há milhares de focos todos os dias.'
      : 'Nos trópicos os incêndios concentram-se na [[estação seca]]; fora dela, costumam estar ligados à desflorestação ou a anos invulgarmente secos.';
  }
  if (a < 45) {
    const summer = lat >= 0 ? month >= 5 && month <= 9 : month >= 11 || month <= 2;
    return summer
      ? 'É verão nesta latitude: em climas de tipo mediterrânico (como Portugal, Califórnia, Chile ou sul da Austrália), os verões quentes e secos transformam a vegetação em combustível.'
      : 'Fora do verão, os incêndios nesta latitude costumam ser fogos agrícolas, queimadas de limpeza ou fogos controlados.';
  }
  return 'Nas florestas boreais (Canadá, Sibéria, Escandinávia), os incêndios acontecem no curto verão e muitas vezes começam com trovoadas secas.';
}

function explainFire(ev, ctx) {
  const P = [];
  const facts = [];
  P.push('Para haver fogo é preciso juntar três coisas — o [[triângulo do fogo]]: combustível (vegetação seca), oxigénio (o vento traz mais) e calor (uma faísca, um raio ou, na maioria dos casos, a ação humana).');
  P.push(fireSeason(ev.lat, new Date(ev.time).getUTCMonth()));
  const c = ctx.now?.weather?.current;
  if (c) {
    const t = c.temperature_2m, h = c.relative_humidity_2m, w = c.wind_speed_10m;
    const met = [t > 30, h < 30, w > 30].filter(Boolean).length;
    let s = `Agora no local: **${nf(t, 1)} °C**, humidade **${nf(h)}%** e vento **${nf(w)} km/h**. `;
    s += met === 3 ? 'Cumpre a [[regra dos 30]]: perigo extremo de propagação!'
      : met === 2 ? 'Cumpre duas das três condições da [[regra dos 30]]: condições perigosas.'
        : w > 25 ? 'O vento forte pode espalhar as chamas rapidamente.'
          : h < 35 ? 'O ar seco favorece a ignição.'
            : 'As condições meteorológicas atuais não são as mais favoráveis à propagação.';
    P.push(s);
    facts.push(['Temperatura agora', `${nf(t, 1)} °C`], ['Humidade', `${nf(h)}%`], ['Vento', `${nf(w)} km/h`]);
  }
  P.push('Os pontinhos laranja no mapa são focos de calor detetados pelo satélite VIIRS (NASA/NOAA) no dia escolhido na linha do tempo — incluem incêndios florestais, queimadas e até algumas indústrias.');
  facts.push(['Início', fmtDate(ev.time)]);
  if (ev.extra?.country) facts.push(['País', ev.extra.country]);
  if (ev.alert) facts.push(['Alerta GDACS', ev.alert]);
  facts.push(['Fonte', ev.source]);
  return { headline: 'Incêndio ativo', paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Cheias ─────────────────────────────
function explainFlood(ev, ctx) {
  const P = [];
  const facts = [];
  const lat = ev.lat, a = Math.abs(lat);
  const month = new Date(ev.time).getUTCMonth();
  if (a < 25) {
    const wet = lat >= 0 ? month >= 5 && month <= 9 : month >= 10 || month <= 3;
    P.push(`Nos trópicos, as chuvas acompanham a [[ZCIT]], a faixa de nuvens onde os ventos alísios se encontram. ${wet ? 'Nesta altura do ano a ZCIT está sobre esta região, trazendo a estação das chuvas' : 'Esta região está fora da sua estação das chuvas principal, por isso a cheia pode dever-se a chuvas fora do comum ou a rios que trazem água de longe'}. Em muitas zonas da Ásia e de África, a [[monção]] descarrega em poucos meses quase toda a chuva do ano.`);
  } else {
    P.push('Nas latitudes médias, as cheias resultam sobretudo de depressões e [[frente fria|frentes]] que trazem chuva persistente, por vezes alimentadas por um [[rio atmosférico]] — um corredor de humidade vindo dos trópicos.');
  }
  const rain = ctx.meteo?.rainGrid ? ctx.meteo.rain(lat, ev.lon) : NaN;
  if (rain >= 0.3) P.push(`Neste momento, o modelo GFS da NOAA prevê cerca de **${nf(rain, 1)} mm de chuva por hora** aqui.`);
  P.push('A cheia acontece quando chove mais depressa do que o solo consegue absorver e os rios conseguem escoar. Um [[solo saturado]] por chuvas anteriores, encostas sem vegetação e cidades impermeabilizadas (alcatrão e betão) agravam o problema.');
  const d = ctx.now?.weather?.daily;
  if (d?.precipitation_sum) {
    const p = d.precipitation_sum.filter((x) => x != null);
    const total = p.reduce((s, x) => s + x, 0);
    P.push(`Precipitação prevista/registada aqui entre ontem e amanhã: **${nf(total, 1)} mm** (1 mm = 1 litro por metro quadrado).`);
    facts.push(['Chuva (ontem→amanhã)', `${nf(total, 1)} mm`]);
  }
  facts.push(['Início', fmtDate(ev.time)]);
  if (ev.extra?.country) facts.push(['País', ev.extra.country]);
  if (ev.alert) facts.push(['Alerta GDACS', ev.alert]);
  facts.push(['Fonte', ev.source]);
  return { headline: 'Cheia em curso', paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Secas ─────────────────────────────
function explainDrought(ev) {
  const P = [];
  const facts = [];
  const a = Math.abs(ev.lat);
  if (a >= 15 && a <= 38) {
    P.push('Esta região fica perto da cintura subtropical, por volta dos 30° de latitude, onde o ar da [[célula de Hadley]] desce. Ao descer, o ar aquece e seca, formando um [[anticiclone]] que bloqueia a chuva — é por isso que os grandes desertos ficam nestas latitudes. Quando este anticiclone se instala mais tempo do que o normal, instala-se a seca.');
  } else if (a < 15) {
    P.push('Nos trópicos, a chuva depende da [[ZCIT]] e das monções. Se a estação das chuvas falha ou chega tarde, instala-se a seca. Fenómenos como o [[El Niño]] mudam a posição das chuvas e podem secar regiões inteiras.');
  } else {
    P.push('Nas latitudes médias, as secas surgem quando os anticiclones bloqueiam a passagem das depressões que trazem chuva durante semanas ou meses.');
  }
  P.push('Uma [[seca]] desenvolve-se devagar: primeiro falta chuva, depois secam os solos e, por fim, baixam rios, albufeiras e lençóis de água. Temperaturas mais altas aumentam a evaporação e agravam-na.');
  if (ev.end && ev.time) {
    const months = Math.max(1, Math.round((Math.min(ev.end, Date.now()) - ev.time) / (30.44 * 86400e3)));
    P.push(`Esta seca está a ser acompanhada há cerca de **${months} ${months === 1 ? 'mês' : 'meses'}**.`);
    facts.push(['Duração', `${months} ${months === 1 ? 'mês' : 'meses'}`]);
  }
  facts.push(['Início', fmtDate(ev.time)]);
  if (ev.extra?.country) facts.push(['Países', ev.extra.country.replace(/,\s*,/g, ',')]);
  if (ev.alert) facts.push(['Alerta GDACS', ev.alert]);
  facts.push(['Fonte', ev.source]);
  return { headline: 'Seca prolongada', paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Calor e frio ─────────────────────────────
function explainHeat(ev) {
  const P = [];
  const facts = [];
  const x = ev.extra ?? {};
  const today = new Date();
  const normal = x.normals ? normalForDate(x.normals, today) : null;
  const iToday = x.days ? x.days.findIndex((d) => d.date === today.toISOString().slice(0, 10)) : -1;
  const tToday = iToday >= 0 ? x.days[iToday].tmean : null;
  const winter = ev.lat >= 0 ? [11, 0, 1].includes(today.getUTCMonth()) : [5, 6, 7].includes(today.getUTCMonth());
  let headline = 'Temperatura face ao normal';

  P.push(`Entre os últimos 3 dias e os próximos 4, a temperatura média aqui fica, em média, **${signed(x.mean ?? 0)} °C** em relação ao normal para esta altura do ano (a [[anomalia]] face à [[normal climatológica]] de 1991–2020).`);
  if (x.wave === 'calor') {
    headline = winter ? 'Calor fora de época' : 'Vaga de calor';
    P.push(`São **${x.run} dias seguidos** com a temperatura média pelo menos 5 °C acima do normal (pico de ${signed(ev.mag)} °C): pelo critério desta app, uma [[vaga de calor]].`);
    P.push('Normalmente, isto deve-se a um [[anticiclone]] ou a uma [[crista de altas pressões]] que fica «bloqueada» vários dias: o ar desce e aquece por compressão, o céu limpo deixa o sol aquecer o solo e, muitas vezes, chega uma [[massa de ar]] quente de latitudes mais baixas.');
    if (winter) P.push('Como é inverno neste hemisfério, isto não quer dizer calor a sério — quer dizer que está muito mais ameno do que o habitual, por exemplo por causa de ventos vindos de sul ou do oceano.');
  } else if (x.wave === 'frio') {
    headline = winter ? 'Vaga de frio' : 'Frio fora de época';
    P.push(`São **${x.run} dias seguidos** com a temperatura média pelo menos 5 °C abaixo do normal (pico de ${signed(ev.mag)} °C): pelo critério desta app, uma [[vaga de frio]].`);
    P.push('Costuma acontecer quando ar polar desce para latitudes mais baixas — por exemplo quando o [[vórtice polar]] enfraquece e se deforma — ou quando um anticiclone traz noites de céu limpo e sem vento, que deixam o calor do solo escapar para o espaço.');
  } else {
    P.push('Não há vaga de calor nem de frio aqui: as diferenças em relação ao normal estão dentro do que é habitual. Dica: procura no mapa as manchas mais vermelhas ou mais azuis.');
  }
  if (tToday != null) facts.push(['Temperatura média hoje', `${nf(tToday, 1)} °C`]);
  if (normal != null) facts.push(['Normal para hoje', `${nf(normal, 1)} °C`]);
  facts.push(['Anomalia média (7 dias)', `${signed(x.mean ?? 0)} °C`]);
  if (x.wave) facts.push(['Dias seguidos', String(x.run)], ['Pico da anomalia', `${signed(ev.mag)} °C`]);
  if (x.city) facts.push(['Cidade mais próxima', `${x.city.name} (${km(x.city.distKm)})`]);
  facts.push(['Fonte', ev.source]);
  return { headline, paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Qualidade do ar ─────────────────────────────
const POOR = { pm2_5: 25, pm10: 50, no2: 120, o3: 130, dust: 50, so2: 350 };
export function dominantPollutant(x = {}) {
  let best = null, br = 0;
  for (const k of Object.keys(POOR)) {
    if (x[k] == null) continue;
    const r = x[k] / POOR[k];
    if (r > br) { br = r; best = k; }
  }
  return best;
}

function explainAir(ev) {
  const P = [];
  const x = ev.extra ?? {};
  const cat = eaqiCategory(ev.mag);
  const dom = dominantPollutant(x);
  P.push(`O índice europeu de qualidade do ar está em **${nf(ev.mag)} — ${cat.label}**.`);
  const why = {
    dust: 'O principal responsável são [[poeiras do deserto]]: o vento levanta partículas de areia (sobretudo do Sara ou do Gobi) e transporta-as a milhares de quilómetros.',
    pm2_5: 'O principal responsável são [[partículas finas]] (PM2.5), que vêm da queima de combustíveis: tráfego, indústria, aquecimento doméstico a lenha ou carvão e incêndios. No inverno, uma [[inversão térmica]] pode prendê-las junto ao solo.',
    pm10: 'O principal responsável são partículas PM10 ([[partículas finas]] mais grossas): poeiras, obras, sal marinho ou areia do deserto.',
    no2: 'O principal responsável é o dióxido de azoto (NO₂), um gás libertado sobretudo pelos escapes dos carros e camiões — típico das grandes cidades nas horas de ponta.',
    o3: 'O principal responsável é o [[ozono troposférico]], que se forma quando a luz do sol reage com os poluentes do tráfego — mais comum em dias quentes e soalheiros.',
    so2: 'O principal responsável é o dióxido de enxofre (SO₂), libertado pela queima de carvão, por indústrias pesadas — e por vulcões!',
  };
  if (dom) P.push(why[dom]);
  P.push(ev.mag <= 40 ? 'Bom dia para atividades ao ar livre.'
    : ev.mag <= 60 ? 'Pessoas com asma ou problemas cardíacos devem moderar o esforço ao ar livre.'
      : 'Recomenda-se reduzir o esforço físico ao ar livre, sobretudo crianças, idosos e pessoas com doenças respiratórias.');
  const u = 'µg/m³';
  const facts = [
    ['Índice EAQI', `${nf(ev.mag)} (${cat.label})`],
    ['PM2.5', `${nf(x.pm2_5, 1)} ${u}`], ['PM10', `${nf(x.pm10, 1)} ${u}`],
    ['NO₂', `${nf(x.no2, 1)} ${u}`], ['Ozono', `${nf(x.o3, 1)} ${u}`], ['Poeiras', `${nf(x.dust, 1)} ${u}`],
    ['Fonte', ev.source],
  ];
  return { headline: `Qualidade do ar: ${cat.label}`, paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Ondulação ─────────────────────────────
function explainWaves(ev) {
  const P = [];
  const x = ev.extra ?? {};
  const H = ev.mag, T = x.period;
  P.push(`Ondas com **${nf(H, 1)} m** de altura significativa e [[período da onda|período]] de **${nf(T, 1)} s**, vindas de **${dirName(x.dir ?? 0)}**.`);
  if (T >= 12) P.push('Um período tão longo indica [[ondulação]] que viajou desde uma tempestade distante — pode ter nascido a milhares de quilómetros daqui, dias antes.');
  else if (T && T < 8) P.push('Com um período curto, são sobretudo [[vaga|vagas]] criadas pelo vento que está a soprar nesta zona.');
  P.push('O tamanho das ondas depende de três coisas: a velocidade do vento, o tempo que sopra e a distância de mar onde sopra na mesma direção (o [[fetch]]). A energia de uma onda cresce com o quadrado da altura: ondas de 4 m têm 4 vezes mais energia do que ondas de 2 m.');
  const a = Math.abs(ev.lat);
  const month = new Date().getUTCMonth();
  if (a >= 40 && a <= 65 && ((ev.lat > 0 && (month >= 9 || month <= 2)) || (ev.lat < 0 && month >= 4 && month <= 8))) {
    P.push('É inverno neste hemisfério: as grandes depressões das latitudes médias geram algumas das maiores ondas do planeta — é a época das ondas gigantes da Nazaré.');
  } else if (ev.lat < -38) {
    P.push('No hemisfério sul, entre os 40° e os 60°, os ventos de oeste sopram quase sem parar à volta do globo, sem continentes a travá-los — os navegadores chamavam-lhes «Quarenta Rugidores».');
  }
  const facts = [['Altura significativa', `${nf(H, 1)} m`], ['Período', `${nf(T, 1)} s`], ['Vem de', `${dirName(x.dir ?? 0)} (${nf(x.dir)}°)`]];
  if (x.swellH != null) facts.push(['Ondulação de fundo (swell)', `${nf(x.swellH, 1)} m · ${nf(x.swellPeriod, 1)} s`]);
  facts.push(['Fonte', ev.source]);
  return { headline: 'Estado do mar', paragraphs: P, facts, showPlates: false };
}

// ───────────────────────────── Pressão (anticiclones e depressões) ─────────────────────────────
function explainPressure(ev) {
  const P = [];
  const { lat, lon } = ev;
  const hpa = ev.mag;
  const north = lat >= 0;
  const month = new Date().getUTCMonth();
  const winterN = [10, 11, 0, 1, 2].includes(month);
  const alta = ev.extra?.kind === 'alta';
  let headline;
  if (alta) {
    headline = 'Anticiclone (centro de altas pressões)';
    P.push(`No centro, a [[pressão atmosférica]] ao nível do mar é de **${nf(hpa)} hPa** — acima da média de 1013 hPa. Num [[anticiclone]] o ar desce lentamente, aquece por compressão e fica mais seco: as nuvens dissolvem-se e o tempo fica estável, com pouca chuva e pouco vento no centro.`);
    P.push(`Por causa do [[efeito de Coriolis]], o ar que sai do anticiclone roda à volta dele ${north ? 'no sentido dos ponteiros do relógio (hemisfério norte)' : 'no sentido contrário ao dos ponteiros do relógio (hemisfério sul)'}.`);
    if (lat >= 20 && lat <= 48 && lon >= -60 && lon <= -5) {
      P.push('📍 **Anticiclone dos Açores.** É o «guarda-chuva» de Portugal: no verão estende-se para nordeste e afasta as depressões, dando-nos verões secos; no inverno, quando recua para sul, deixa passar as tempestades do Atlântico.');
    } else if (Math.abs(lat) >= 15 && Math.abs(lat) <= 40) {
      P.push('Fica na cintura dos anticiclones subtropicais, por volta dos 30° de latitude, onde desce o ar da [[célula de Hadley]]. É por isso que os grandes desertos ficam nestas latitudes.');
    } else if (north && lat > 40 && lon > 60 && lon < 130 && winterN) {
      P.push('📍 **Anticiclone da Sibéria.** No inverno, o ar sobre a Sibéria arrefece muito, fica denso e pesado e forma o anticiclone mais intenso do planeta — origem de muitas vagas de frio na Ásia.');
    } else {
      P.push('Quando um anticiclone fica parado vários dias («bloqueio»), desvia as depressões e pode causar secas, vagas de calor no verão ou nevoeiros e ar poluído no inverno.');
    }
  } else {
    headline = 'Depressão (centro de baixas pressões)';
    P.push(`No centro, a [[pressão atmosférica]] ao nível do mar é de **${nf(hpa)} hPa** — abaixo da média de 1013 hPa. Numa [[baixa pressão|depressão]] o ar converge e sobe, arrefece e o vapor de água condensa: formam-se nuvens, chuva e vento.`);
    P.push(`Por causa do [[efeito de Coriolis]], o ar entra na depressão a rodar ${north ? 'no sentido contrário ao dos ponteiros do relógio (hemisfério norte)' : 'no sentido dos ponteiros do relógio (hemisfério sul)'}.`);
    if (lat >= 50 && lat <= 70 && lon >= -60 && lon <= 0) {
      P.push('📍 **Depressão da Islândia.** Zona quase permanente de baixas pressões no Atlântico Norte, onde o ar polar encontra o ar mais ameno. É daqui que partem muitas das tempestades que chegam à Europa no inverno.');
    } else if (lat >= 45 && lat <= 65 && (lon >= 150 || lon <= -150)) {
      P.push('📍 **Depressão das Aleutas.** O equivalente no Pacífico Norte da depressão da Islândia, mais intensa no inverno.');
    } else if (Math.abs(lat) < 25) {
      P.push('Nos trópicos, uma depressão sobre mar quente pode organizar-se e transformar-se num ciclone tropical — se a [[temperatura da superfície do mar]] passar os 26,5 °C.');
    } else if (Math.abs(lat) > 55) {
      P.push('Perto da Antártida e do Ártico há uma cintura de depressões quase permanente, alimentada pelo contraste entre o ar polar e o ar das latitudes médias.');
    } else {
      P.push('Nas latitudes médias, as depressões formam-se no encontro de massas de ar frio e quente e trazem [[frente fria|frentes]] com chuva e vento — no inverno são elas que trazem as tempestades a Portugal.');
    }
  }
  P.push('Dica para ler o mapa: as linhas brancas são isóbaras (pontos com a mesma pressão). Quanto mais juntas estão, mais forte é o vento — e as setas mostram para onde ele sopra.');
  const facts = [['Pressão no centro', `${nf(hpa)} hPa`], ['Média ao nível do mar', '1013 hPa'], ['Diferença', `${signed(hpa - 1013, 0)} hPa`],
    ['Hemisfério', north ? 'norte' : 'sul'], ['Fonte', ev.source]];
  return { headline, paragraphs: P, facts, showPlates: false };
}

const EXPLAINERS = {
  sismo: explainQuake, vulcao: explainVolcano, tempestade: explainStorm, incendio: explainFire,
  cheia: explainFlood, seca: explainDrought, calor: explainHeat, ar: explainAir, ondulacao: explainWaves,
  pressao: explainPressure,
};

/**
 * @param ev Evento normalizado
 * @param ctx {plates, volcanoes, quakes, now:{weather, marine, air}}
 */
export function explain(ev, ctx = {}) {
  const fn = EXPLAINERS[ev.cat];
  return fn ? fn(ev, ctx) : { headline: ev.title, paragraphs: [], facts: [], showPlates: false };
}

export { BOUNDARY };
