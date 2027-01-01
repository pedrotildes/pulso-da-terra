import { distToSegmentKm } from '../lib/geo.js';

export const BOUNDARY = {
  SUB: { tipo: 'convergente', nome: 'zona de subducção', termo: 'zona de subducção', color: '#ff4d6d' },
  OCB: { tipo: 'convergente', nome: 'fronteira convergente oceânica', termo: 'zona de subducção', color: '#ff7b54' },
  CCB: { tipo: 'convergente', nome: 'zona de colisão continental', termo: 'colisão continental', color: '#ff9f43' },
  OSR: { tipo: 'divergente', nome: 'dorsal oceânica', termo: 'dorsal oceânica', color: '#2ee6c5' },
  CRB: { tipo: 'divergente', nome: 'rifte continental', termo: 'rifte', color: '#7af0d8' },
  OTF: { tipo: 'transformante', nome: 'falha transformante oceânica', termo: 'falha transformante', color: '#facc15' },
  CTF: { tipo: 'transformante', nome: 'falha transformante continental', termo: 'falha transformante', color: '#fde68a' },
};

export const PLATE_PT = {
  AF: 'Africana (Núbia)', AN: 'Antártica', SO: 'Somali', IN: 'Indiana', AU: 'Australiana', EU: 'Euroasiática',
  NA: 'Norte-Americana', SA: 'Sul-Americana', NZ: 'de Nazca', PA: 'do Pacífico', AR: 'Arábica', OK: 'de Okhotsk',
  PS: 'do Mar das Filipinas', AM: 'de Amur', YA: 'de Yangtzé', SU: 'de Sunda', CO: 'de Cocos', CA: 'das Caraíbas',
  JF: 'Juan de Fuca', RI: 'Rivera', SC: 'de Scotia', SW: 'Sandwich', AT: 'da Anatólia', AS: 'do Mar Egeu',
  AP: 'do Altiplano', ND: 'dos Andes do Norte', PM: 'do Panamá', BU: 'da Birmânia', ON: 'de Okinawa', TO: 'de Tonga',
  KE: 'de Kermadec', NH: 'das Novas Hébridas', MA: 'das Marianas', BS: 'do Mar de Banda', TI: 'de Timor',
  MS: 'do Mar das Molucas', BH: 'Cabeça de Pássaro', CL: 'das Carolinas', SS: 'do Mar de Salomão', WL: 'de Woodlark',
  NB: 'Bismarck Norte', SB: 'Bismarck Sul', MN: 'de Manus', EA: 'da Ilha de Páscoa', JZ: 'Juan Fernández',
  GP: 'das Galápagos', MO: 'de Maoke', FT: 'de Futuna', NI: 'de Niuafo\'ou', CR: 'Conway Reef', BR: 'Balmoral Reef',
};

/** «um rifte continental», «uma zona de subducção» */
export const boundaryName = (info) => `${/^rifte/.test(info.nome) ? 'um' : 'uma'} ${info.nome}`;

export const plateName = (code) => `placa ${PLATE_PT[code] ?? code}`;

/**
 * Fronteira de placas mais próxima de um ponto.
 * @returns {{distKm:number, cls:string, info:object, vel:number, a:string, b:string, seg:number[]}|null}
 */
export function nearestBoundary(lat, lon, plates, maxDeg = 25) {
  const segs = plates.segments;
  let best = null, bestD = Infinity;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (Math.abs(s[1] - lat) > maxDeg) continue;
    let dl = Math.abs(s[0] - lon);
    if (dl > 180) dl = 360 - dl;
    if (dl * cosLat > maxDeg) continue;
    const d = distToSegmentKm(lat, lon, s);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (!best) return null;
  const cls = plates.classes[best[4]];
  const [a, b] = plates.bounds[best[6]].split(/[-/\\]/);
  return { distKm: bestD, cls, info: BOUNDARY[cls], vel: best[5], a, b, seg: best };
}

// Sismos fundos onde a fossa do modelo de placas não explica a placa que está por baixo.
const FUNDOS = [
  { box: [-10.5, -3.5, 121.5, 132.5], sub: 'AU', over: 'BS' }, // arco de Banda: a margem da placa Australiana dobra-se por baixo
  { box: [20, 27.5, 92.5, 96], sub: 'IN', over: 'BU' }, // Birmânia e nordeste da Índia
  { box: [17, 20, -72, -64], sub: 'NA', over: 'CA' }, // Hispaniola e Porto Rico
  { box: [34.5, 39.8, 68, 76], nome: 'Hindu Kush e Pamir',
    text: 'Debaixo do Hindu Kush e do Pamir, a colisão entre a placa Indiana e a Euroasiática empurrou pedaços de placa para o [[manto]], onde continuam a afundar-se e a partir-se. É uma das zonas do mundo com mais sismos a cerca de 200 km de profundidade.' },
  { box: [44.8, 46.6, 25.5, 27.8], nome: 'Vrancea (Roménia)',
    text: 'Debaixo da curva dos Cárpatos, na Roménia, pensa-se que está um resto de uma placa oceânica antiga, quase na vertical, que continua a afundar-se no [[manto]]. Foi aí o sismo de 1977 (M7,5), que causou mais de 1500 mortos, sobretudo em Bucareste.' },
];

const SEM_PLACA = new Set(['BS/SU']); // cavalgamento atrás do arco das Flores: não há placa a mergulhar

const wrapLon = (d) => ((d + 540) % 360) - 180;
/** > 0 se o ponto estiver à esquerda do troço (no sentido em que foi desenhado), < 0 à direita. */
function sideOf(lat, lon, [lon1, lat1, lon2, lat2]) {
  const c = Math.cos((lat * Math.PI) / 180);
  const ax = wrapLon(lon1 - lon) * c, ay = lat1 - lat, bx = wrapLon(lon2 - lon) * c, by = lat2 - lat;
  return ax * by - bx * ay;
}

/**
 * Zona de subducção que explica um sismo fundo (a partir de 70 km), e não a fronteira mais próxima à superfície.
 * No PB2002, «A\\B» é a placa A (à esquerda do troço) a mergulhar por baixo de B e «A/B» é B a mergulhar por baixo de A:
 * o sismo tem de estar do lado da placa de cima, a uma distância da fossa compatível com a profundidade.
 * @returns {{sub:string, over:string, distKm?:number, vel?:number} | {nome:string, text:string} | null}
 */
export function subductionFor(lat, lon, depth, plates) {
  const fixo = FUNDOS.find(({ box: [a, b, c, d] }) => lat >= a && lat <= b && lon >= c && lon <= d);
  if (fixo) return fixo;
  const max = 500 + 1.5 * depth; // placas quase horizontais (Peru, Argentina) chegam a 700 km da fossa a 100 km de profundidade
  const min = depth > 150 ? 0.15 * depth : 0; // nem a pique se chega tão fundo junto à fossa
  const best = new Map();
  for (const s of plates.segments) {
    if (plates.classes[s[4]] !== 'SUB' || SEM_PLACA.has(plates.bounds[s[6]]) || Math.abs(s[1] - lat) > 20 || Math.abs(wrapLon(s[0] - lon)) > 60) continue;
    const d = distToSegmentKm(lat, lon, s);
    if (d <= max && d < (best.get(s[6])?.d ?? Infinity)) best.set(s[6], { d, s });
  }
  const ok = [...best.values()].filter(({ d, s }) => {
    const overLeft = plates.bounds[s[6]].includes('/');
    return d >= min && (d < 40 || (sideOf(lat, lon, s) > 0) === overLeft);
  }).sort((a, b) => a.d - b.d)[0];
  if (!ok) return null;
  const name = plates.bounds[ok.s[6]], [a, b] = name.split(/[/\\]/);
  return { sub: name.includes('/') ? b : a, over: name.includes('/') ? a : b, distKm: ok.d, vel: ok.s[5] };
}

/** Contexto regional para lugares emblemáticos (caixas aproximadas: [latMin, latMax, lonMin, lonMax]). */
export const REGIONS = [
  { id: 'acores', box: [36, 40.5, -32.5, -24], nome: 'Açores',
    text: 'Os Açores ficam junto à [[junção tripla]] onde se encontram as placas Norte-Americana, Euroasiática e Africana (Núbia). A oeste passa a [[dorsal oceânica|Dorsal Médio-Atlântica]]; entre as ilhas, o Rifte da Terceira está a afastar lentamente a placa Euroasiática da Núbia. Por isso há sismos frequentes e vulcanismo ativo — como na Terceira em 1980 ou no Faial em 1957–58 (Capelinhos).' },
  { id: 'gloria', box: [34, 38.5, -24, -12], nome: 'Falha da Glória',
    text: 'Entre os Açores e o Golfo de Cádis estende-se a Falha da Glória, uma [[falha transformante]] onde as placas Euroasiática e Núbia deslizam lado a lado. Já originou sismos fortes, como o de 1941 (M8,2).' },
  { id: 'cadiz', box: [35, 38.5, -12, -6], nome: 'Golfo de Cádis / sudoeste ibérico',
    text: 'A sudoeste de Portugal continental, a placa Núbia aproxima-se da Euroasiática cerca de 4 mm por ano. É nesta zona que se pensa ter estado a origem do sismo e [[tsunami]] de Lisboa de 1755, um dos mais destrutivos da história da Europa.' },
  { id: 'iberia', box: [36.8, 43.8, -10, -6], nome: 'Portugal continental',
    text: 'Portugal continental fica no interior da placa Euroasiática, mas perto da fronteira com a Núbia. As tensões transmitidas a partir dessa fronteira reativam falhas antigas (como a do Vale Inferior do Tejo), por isso há sismicidade moderada, sobretudo no sul e na região de Lisboa.' },
  { id: 'japao', box: [30, 46, 128, 148], nome: 'Japão',
    text: 'O Japão está sobre uma das zonas mais ativas do planeta: a placa do Pacífico e a placa do Mar das Filipinas mergulham por baixo do arquipélago. Foi uma rutura nesta [[zona de subducção]] que causou o sismo e tsunami de Tohoku em 2011 (M9,1). Faz parte do [[anel de fogo]].' },
  { id: 'indonesia', box: [-11, 6, 94, 141], nome: 'Indonésia',
    text: 'A Indonésia fica sobre o arco de Sunda, onde a placa Indo-Australiana mergulha por baixo da placa de Sunda. Daí resultam sismos muito fortes (Sumatra, 2004, M9,1) e mais de 120 vulcões ativos.' },
  { id: 'andes', box: [-46, 5, -82, -66], nome: 'Andes',
    text: 'Ao longo da costa do Pacífico da América do Sul, a placa de Nazca mergulha por baixo da Sul-Americana a cerca de 7 cm por ano — uma das mais rápidas do mundo. Isto ergueu os Andes e causou o maior sismo alguma vez registado: Valdivia, Chile, 1960 (M9,5).' },
  { id: 'california', box: [31, 41, -125, -114], nome: 'Califórnia',
    text: 'Na Califórnia, a placa do Pacífico desliza para noroeste ao lado da Norte-Americana ao longo da Falha de Santo André, uma [[falha transformante]] famosa pelo sismo de São Francisco de 1906.' },
  { id: 'cascadia', box: [41, 50, -130, -121], nome: 'Cascadia',
    text: 'Ao largo do noroeste dos EUA e do Canadá, a pequena placa Juan de Fuca mergulha por baixo da Norte-Americana. Esta [[zona de subducção]] alimenta vulcões como o Monte Santa Helena.' },
  { id: 'alasca', box: [50, 63, -180, -140], nome: 'Alasca e Aleutas',
    text: 'No Alasca e nas ilhas Aleutas, a placa do Pacífico mergulha por baixo da Norte-Americana, formando um arco de vulcões e originando o segundo maior sismo registado (1964, M9,2).' },
  { id: 'himalaia', box: [25, 38, 68, 98], nome: 'Himalaias',
    text: 'A placa Indiana avança para norte cerca de 4 a 5 cm por ano e choca com a Euroasiática. Esta [[colisão continental]] ergueu os Himalaias e o planalto do Tibete e provoca sismos fortes, como o do Nepal em 2015.' },
  { id: 'mediterraneo', box: [34, 46, 6, 30], nome: 'Itália, Grécia e Mediterrâneo',
    text: 'No Mediterrâneo central e oriental, a placa Africana aproxima-se da Euroasiática. Pequenas placas e zonas de subducção (como o arco Helénico e o arco Calabriano) explicam os sismos de Itália e da Grécia e vulcões como o Etna, o Vesúvio e Santorini.' },
  { id: 'turquia', box: [36, 42.5, 26, 45], nome: 'Turquia',
    text: 'A placa da Anatólia está a ser «espremida» para oeste entre a Arábica e a Euroasiática, ao longo das falhas Norte e Leste da Anatólia — ambas [[falha transformante|falhas transformantes]] que causaram o grande sismo de 2023 (M7,8).' },
  { id: 'islandia', box: [62.5, 67.5, -25, -12], nome: 'Islândia',
    text: 'A Islândia é dos poucos lugares onde a [[dorsal oceânica|Dorsal Médio-Atlântica]] está à superfície: as placas Norte-Americana e Euroasiática afastam-se cerca de 2 cm por ano. Juntando um [[ponto quente]] por baixo, há vulcanismo muito frequente, como em Reykjanes.' },
  { id: 'havai', box: [17, 24, -162, -152], nome: 'Havai',
    text: 'O Havai fica no meio da placa do Pacífico, longe de qualquer fronteira. Os vulcões e os sismos explicam-se por um [[ponto quente]]: uma pluma de manto muito quente que, à medida que a placa se move, foi criando uma cadeia de ilhas.' },
  { id: 'canarias', box: [27, 30, -19, -13], nome: 'Canárias',
    text: 'As Canárias também têm origem num [[ponto quente]] por baixo da placa Africana. A erupção de La Palma em 2021 é um exemplo recente da sua atividade.' },
  { id: 'nz', box: [-48, -34, 165, 179.9], nome: 'Nova Zelândia',
    text: 'A Nova Zelândia está sobre a fronteira entre as placas do Pacífico e Australiana: a norte há subducção, ao centro a Falha Alpina (transformante) e muitos vulcões na Ilha do Norte.' },
  { id: 'rifteAfrica', box: [-16, 15, 28, 44], nome: 'Grande Vale do Rifte',
    text: 'No leste de África, o continente está a partir-se em dois: a placa Somali afasta-se da Núbia ao longo do Grande Vale do [[rifte]]. Daí os sismos, os lagos alongados e vulcões como o Kilimanjaro e o Nyiragongo.' },
  { id: 'caraibas', box: [10, 20, -86, -59], nome: 'Caraíbas',
    text: 'A placa das Caraíbas está rodeada por zonas de subducção e falhas transformantes. Explicam-se assim os vulcões das Pequenas Antilhas (como a Soufrière) e sismos como o do Haiti em 2010.' },
  { id: 'mexico', box: [14, 21, -106, -92], nome: 'México',
    text: 'Ao largo do sul do México, as placas de Cocos e Rivera mergulham por baixo da Norte-Americana, causando sismos fortes que chegam a afetar a Cidade do México, a centenas de quilómetros.' },
  { id: 'filipinas', box: [4, 21, 116, 128], nome: 'Filipinas',
    text: 'As Filipinas estão entre duas zonas de subducção de sentidos opostos e uma grande falha transformante. Por isso têm sismos frequentes e vulcões como o Pinatubo e o Taal.' },
  { id: 'kamchatka', box: [46, 60, 148, 165], nome: 'Kamchatka e Curilhas',
    text: 'Aqui a placa do Pacífico mergulha por baixo da placa de Okhotsk. Kamchatka tem dezenas de vulcões ativos — um dos troços mais vivos do [[anel de fogo]].' },
  { id: 'tonga', box: [-30, -14, -180, -172], nome: 'Tonga e Kermadec',
    text: 'Na fossa de Tonga-Kermadec, a placa do Pacífico mergulha muito depressa (até 24 cm/ano) e muito fundo — aqui ocorrem muitos dos sismos mais profundos do mundo, até 700 km.' },
];

export function regionFor(lat, lon) {
  return REGIONS.find(({ box: [a, b, c, d] }) => lat >= a && lat <= b && lon >= c && lon <= d) ?? null;
}
