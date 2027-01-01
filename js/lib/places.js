// Nomes de locais da USGS em português: «southern East Pacific Rise» → «Sul da Dorsal do Pacífico Oriental».
// A USGS usa dois formatos: «12 km SSW of Cidade, País» e as regiões sísmicas de Flinn-Engdahl.
import { COUNTRIES } from './countries.js';

// inglês (minúsculas) → português; «|o» indica o artigo quando não se deduz da primeira palavra.
const NAMES = {
  // Oceanos, mares e estreitos
  'north atlantic ocean': 'Atlântico Norte', 'south atlantic ocean': 'Atlântico Sul', 'north pacific ocean': 'Pacífico Norte',
  'south pacific ocean': 'Pacífico Sul', 'southern pacific ocean': 'Pacífico Sul', 'north indian ocean': 'norte do Oceano Índico|o',
  'south indian ocean': 'sul do Oceano Índico|o', 'arctic ocean': 'Oceano Ártico', 'greenland sea': 'Mar da Gronelândia',
  'norwegian sea': 'Mar da Noruega', 'molucca sea': 'Mar das Molucas', 'caribbean sea': 'Mar das Caraíbas', 'flores sea': 'Mar das Flores',
  'tasman sea': 'Mar da Tasmânia', 'hyuganada sea': 'Mar de Hyuga', 'solomon sea': 'Mar de Salomão', 'philippine sea': 'Mar das Filipinas',
  'south china sea': 'Mar do Sul da China', 'east china sea': 'Mar da China Oriental', 'yellow sea': 'Mar Amarelo', 'caspian sea': 'Mar Cáspio',
  'black sea': 'Mar Negro', 'aegean sea': 'Mar Egeu', 'adriatic sea': 'Mar Adriático', 'tyrrhenian sea': 'Mar Tirreno', 'ionian sea': 'Mar Jónico',
  'mediterranean sea': 'Mar Mediterrâneo', 'red sea': 'Mar Vermelho', 'dead sea': 'Mar Morto', 'arabian sea': 'Mar Arábico',
  'laccadive sea': 'Mar das Laquedivas', 'north sea': 'Mar do Norte', 'baltic sea': 'Mar Báltico', 'labrador sea': 'Mar do Labrador',
  'east siberian sea': 'Mar da Sibéria Oriental', 'andaman sea': 'Mar de Andamão', 'persian gulf': 'Golfo Pérsico', 'bay of bengal': 'Golfo de Bengala',
  'bay of biscay': 'Golfo da Biscaia', 'gulf of st. lawrence': 'Golfo de São Lourenço', 'gulf of tongking': 'Golfo de Tonquim',
  'gulf of carpentaria': 'Golfo da Carpentária', 'mozambique channel': 'Canal de Moçambique', 'mona passage': 'Canal de Mona',
  // Dorsais e outras formas do fundo do mar
  'east pacific rise': 'Dorsal do Pacífico Oriental', 'pacific-antarctic ridge': 'Dorsal Pacífico-Antártica', 'mid-atlantic ridge': 'Dorsal Médio-Atlântica',
  'southwest indian ridge': 'Dorsal Sudoeste Indiana', 'southeast indian ridge': 'Dorsal Sudeste Indiana', 'central indian ridge': 'Dorsal Central Indiana',
  'mid-indian ridge': 'Dorsal Médio-Indiana', 'indian-antarctic ridge': 'Dorsal Indiano-Antártica', 'west chile rise': 'oeste da Dorsal do Chile|o',
  'south georgia rise': 'Elevação da Geórgia do Sul|a', 'broken ridge': 'Broken Ridge|a', 'kerguelen plateau': 'Planalto das Kerguelen',
  'azores-cape st. vincent ridge': 'Crista Açores–Cabo de São Vicente', 'galapagos triple junction': 'Junção Tripla das Galápagos',
  'indian ocean triple junction': 'Junção Tripla do Oceano Índico',
  // Ilhas
  'fiji islands': 'Ilhas Fiji', 'loyalty islands': 'Ilhas Lealdade', 'easter island': 'Ilha da Páscoa', 'volcano islands': 'Ilhas Vulcano',
  'prince edward islands': 'Ilhas do Príncipe Eduardo', 'prince edward island': 'Ilha do Príncipe Eduardo', 'mariana islands': 'Ilhas Marianas',
  'ascension island': 'Ilha de Ascensão', 'revilla gigedo islands': 'Ilhas Revillagigedo', 'south shetland islands': 'Ilhas Shetland do Sul',
  'galapagos islands': 'Ilhas Galápagos', 'falkland islands': 'Ilhas Falkland (Malvinas)', 'south georgia island': 'Ilha Geórgia do Sul',
  'komandorskiye ostrova': 'Ilhas Comandante', 'north island': 'Ilha do Norte', 'south island': 'Ilha do Sul',
  'north island of new zealand': 'Ilha do Norte da Nova Zelândia', 'south island of new zealand': 'Ilha do Sul da Nova Zelândia',
  'dodecanese islands': 'Dodecaneso|o', 'leeward islands': 'Ilhas de Sotavento', 'windward islands': 'Ilhas de Barlavento', 'virgin islands': 'Ilhas Virgens',
  'balearic islands': 'Ilhas Baleares', 'maldive islands': 'Maldivas|as', 'society islands': 'Ilhas da Sociedade', 'line islands': 'Ilhas da Linha',
  'phoenix islands': 'Ilhas Fénix', 'caroline islands': 'Ilhas Carolinas', 'bahama islands': 'Bahamas|as', 'new siberian islands': 'Ilhas da Nova Sibéria',
  'queen charlotte islands': 'Ilhas da Rainha Carlota', 'queen elizabeth islands': 'Ilhas da Rainha Isabel', 'samoa islands': 'Samoa',
  'tonga islands': 'Tonga', 'vanuatu islands': 'Vanuatu', 'hawaiian islands': 'Havai', 'admiralty islands': 'Ilhas do Almirantado',
  'st. lawrence island': 'Ilha de São Lourenço', 'vancouver island': 'Ilha de Vancouver', 'hainan island': 'Ilha de Hainan', 'baffin island': 'Ilha de Baffin',
  'jan mayen island': 'Ilha de Jan Mayen', 'sumatra-andaman islands': 'Samatra e das Ilhas Andamão', trinidad: 'Trindade', reunion: 'Reunião|a',
  // Regiões
  'antarctic peninsula': 'Península Antártica', 'tibetan plateau': 'Planalto do Tibete', xizang: 'Xizang (Tibete)', 'arabian peninsula': 'Península Arábica',
  'malay peninsula': 'Península Malaia', 'franz josef land': 'Terra de Francisco José', 'novaya zemlya': 'Nova Zembla', 'victoria land': 'Terra de Vitória',
  sumatra: 'Samatra', borneo: 'Bornéu|o', papua: 'Papua|a', 'new guinea': 'Nova Guiné|a', 'new britain': 'Nova Bretanha|a', 'new ireland': 'Nova Irlanda|a',
  crete: 'Creta', sicily: 'Sicília|a', sardinia: 'Sardenha|a', corsica: 'Córsega|a', siberia: 'Sibéria|a', sakhalin: 'Sacalina', kashmir: 'Caxemira|a',
  'hindu kush': 'Hindu Kush|o', caucasus: 'Cáucaso|o', pyrenees: 'Pirenéus|os', crimea: 'Crimeia|a', balkan: 'Balcãs|os', 'nei mongol': 'Mongólia Interior|a',
  'ural mountains': 'Montes Urais|os', 'lake baykal': 'Lago Baikal', africa: 'África', 'northwest africa': 'noroeste de África|o',
  'central america': 'América Central|a', 'southeast asia': 'Sudeste Asiático|o', 'western sahara': 'Saara Ocidental|o', 'state of yap': 'Estado de Yap|o',
  'western australia': 'Austrália Ocidental|a', 'south australia': 'Austrália do Sul|a', 'northern territory': 'Território do Norte|o',
  'new south wales': 'Nova Gales do Sul|a', tasmania: 'Tasmânia|a', 'baja california': 'Baixa Califórnia|a', 'british columbia': 'Colúmbia Britânica|a',
  'yukon territory': 'Yukon|o', quebec: 'Quebeque|o', labrador: 'Labrador|o', 'nova scotia': 'Nova Escócia|a', newfoundland: 'Terra Nova|a',
  'new england': 'Nova Inglaterra|a', 'texas panhandle': 'norte do Texas|o', maine: 'Maine|o', 'new brunswick': 'Nova Brunswick|a',
  'northwest territories': 'Territórios do Noroeste', 'the netherlands': 'Países Baixos', 'republic of congo': 'República do Congo',
  'democratic republic of congo': 'República Democrática do Congo', 'hebgen lake': 'Lago Hebgen', 'near islands': 'Ilhas Near',
};
const PARTS = { CA: 'Califórnia', MX: 'México', NV: 'Nevada', AK: 'Alasca', HI: 'Havai', OR: 'Oregon', WA: 'Washington', 'B.C.': 'Baixa Califórnia' };
const CITIES = { 'Mexico City': 'Cidade do México', 'Panama City': 'Cidade do Panamá', 'Guatemala City': 'Cidade da Guatemala', 'Hualien City': 'Hualien' };

const HEADS = {
  a: 'Ilha Dorsal Crista Península Passagem Baía Bacia Fossa Falha Zona Junção Terra República',
  o: 'Mar Golfo Estreito Canal Oceano Atlântico Pacífico Planalto Arquipélago Lago Cabo Glaciar Reino',
  as: 'Ilhas', os: 'Estados Territórios',
};
const ARTICLES = {
  a: `Albânia|Alemanha|Argélia|Argentina|Arménia|Arábia Saudita|Austrália|Áustria|Bélgica|Birmânia|Birmânia (Mianmar)|Bolívia|Bósnia e Herzegovina|Bulgária|Califórnia|Chéquia|China|Colômbia|Coreia do Norte|Coreia do Sul|Costa do Marfim|Costa Rica|Croácia|Dinamarca|Eritreia|Etiópia|Finlândia|Geórgia|Grécia|Gronelândia|Guatemala|Guiana|Guiana Francesa|Guiné|Guiné Equatorial|Hungria|Índia|Indonésia|Irlanda|Islândia|Madeira|Jamaica|Jordânia|Letónia|Líbia|Libéria|Malásia|Maurícia|Mauritânia|Micronésia|Mongólia|Namíbia|Nicarágua|Nigéria|Noruega|Nova Caledónia|Nova Zelândia|Papua-Nova Guiné|Polinésia Francesa|Polónia|Roménia|Rússia|Serra Leoa|Sérvia|Síria|Somália|Suécia|Suíça|Tailândia|Tanzânia|Tunísia|Turquia|Ucrânia|Venezuela|Zâmbia|África do Sul|Antártida|Carolina do Norte|Carolina do Sul|Virgínia|Virgínia Ocidental|Pensilvânia|Flórida|Luisiana`,
  o: `Afeganistão|Alabama|Alasca|Arizona|Arkansas|Idaho|Illinois|Iowa|Kansas|Michigan|Minnesota|Mississippi|Missouri|Nebraska|Ohio|Oklahoma|Wisconsin|Azerbaijão|Bangladesh|Belize|Benim|Botsuana|Brasil|Burundi|Butão|Camboja|Canadá|Cazaquistão|Chade|Chile|Colorado|Egito|Equador|Gabão|Gana|Haiti|Havai|Iémen|Irão|Iraque|Japão|Jibuti|Kentucky|Laos|Líbano|Malawi|Maláui|Mali|México|Montana|Nepal|Nevada|Níger|Novo México|Oregon|Panamá|Paquistão|Paraguai|Peru|Quénia|Quirguistão|Reino Unido|Ruanda|Senegal|Sri Lanka|Sudão|Sudão do Sul|Suriname|Tajiquistão|Tennessee|Texas|Togo|Turquemenistão|Uganda|Uruguai|Usbequistão|Utah|Vietname|Wyoming|Zimbabué`,
  as: 'Canárias|Filipinas|Fiji|Honduras|Ilhas Salomão', os: 'Açores|Camarões|Estados Unidos|Países Baixos|Barbados',
};
const ART = new Map();
for (const [a, l] of Object.entries(ARTICLES)) for (const n of l.split('|')) ART.set(n, a);
for (const [a, l] of Object.entries(HEADS)) for (const n of l.split(' ')) ART.set(`${n} `, a);

const KNOWN = new Map();
// Os que se escrevem da mesma forma nas duas línguas (Peru, Chile…) também precisam do artigo.
for (const [t, a] of ART) if (!t.endsWith(' ')) KNOWN.set(t.toLowerCase(), { t, a });
for (const [en, pt] of [...Object.entries(COUNTRIES), ...Object.entries(NAMES)]) {
  const [t, a] = pt.split('|');
  KNOWN.set(en.toLowerCase(), { t, a: a ?? ART.get(t) ?? ART.get(`${t.split(' ')[0]} `) ?? '' });
}

/** Uma expressão é { t, a }: `a` é o artigo ('' sem artigo; null numa expressão que já leva preposição, como «a sul de…»). */
const DE = { o: 'do ', a: 'da ', os: 'dos ', as: 'das ', '': 'de ', '-': '' };
const de = (x) => (x.a === null ? x.t : DE[x.a] + x.t);
const withArticle = (x) => (x.a && x.a !== '-' ? `${x.a} ${x.t}` : x.t);

const POINTS = { north: 'norte', south: 'sul', east: 'leste', west: 'oeste', northeast: 'nordeste', northwest: 'noroeste', southeast: 'sudeste', southwest: 'sudoeste' };
const P = '(north|south|east|west|northeast|northwest|southeast|southwest)';
const ADJ = (s) => { const k = s.toLowerCase().replace(/ern$/, ''); return k === 'central' ? 'centro' : POINTS[k]; };

// Da mais específica para a mais geral; a primeira que servir é a usada.
const RULES = [
  [/^(.+) earthquake sequence$/i, (m) => ({ t: `sequência sísmica ${de(phrase(m[1]))}`, a: 'a' })],
  [/^(?:\d{4} )?(.+) aftershock$/i, (m) => ({ t: `réplica ${de(phrase(m[1]))}`, a: 'a' })],
  [/^(.+) border region$/i, (m) => {
    const sides = m[1].split(/\s*-\s*/).map((s) => withArticle(phrase(s)));
    return { t: sides.length > 1 ? `fronteira entre ${sides.slice(0, -1).join(', ')} e ${sides.at(-1)}` : `fronteira ${de(phrase(m[1]))}`, a: 'a' };
  }],
  [/^(.+) region$/i, (m) => { const x = phrase(m[1]); return x.a === null ? x : { t: `região ${de(x)}`, a: 'a' }; }],
  [new RegExp(`^(near|off) (?:the )?(?:${P} )?coast of (?:the )?(.+)$`, 'i'), (m) => ({
    t: `${m[1].toLowerCase() === 'near' ? 'perto' : 'ao largo'} da costa ${m[2] ? `${POINTS[m[2].toLowerCase()]} ` : ''}${de(phrase(m[3]))}`, a: null,
  })],
  [new RegExp(`^${P} of (?:the )?(.+)$`, 'i'), (m) => ({ t: `a ${POINTS[m[1].toLowerCase()]} ${de(phrase(m[2]))}`, a: null })],
  [/^offshore (.+)$/i, (m) => ({ t: `ao largo ${de(phrase(m[1]))}`, a: null })],
  [/^near (.+)$/i, (m) => ({ t: `perto de ${m[1]}`, a: null })],
  [new RegExp(`^${P} ?central (.+)$`, 'i'), (m) => ({ t: `centro-${POINTS[m[1].toLowerCase()]} ${de(phrase(m[2]))}`, a: 'o' })],
  [/^((?:north|south|east|west|northeast|northwest|southeast|southwest)ern|central) and ((?:north|south|east|west)ern|central) (.+)$/i,
    (m) => ({ t: `${ADJ(m[1])} e ${ADJ(m[2])} ${de(phrase(m[3]))}`, a: 'o' })],
  [/^((?:north|south|east|west|northeast|northwest|southeast|southwest)(?:ern)?|central) (.+)$/i,
    (m) => (/ern$|^central$/i.test(m[1]) || KNOWN.has(m[2].toLowerCase()) ? { t: `${ADJ(m[1])} ${de(phrase(m[2]))}`, a: 'o' } : null)],
  [/^(gulf|sea|bay|strait) of (?:the )?(.+)$/i, (m) => {
    const [t, a] = { gulf: ['Golfo', 'o'], sea: ['Mar', 'o'], bay: ['Baía', 'a'], strait: ['Estreito', 'o'] }[m[1].toLowerCase()];
    return { t: `${t} ${de(phrase(m[2]))}`, a };
  }],
  [/^(?:kepulauan|pulau[ -]pulau) (.+)$/i, (m) => ({ t: `Ilhas ${m[1]}`, a: 'as' })],
  [/^(cape|lake) (.+)$/i, (m) => ({ t: `${m[1].toLowerCase() === 'cape' ? 'Cabo' : 'Lago'} ${m[2]}`, a: 'o' })],
  [/^(.+) islands$/i, (m) => ({ t: `Ilhas ${m[1]}`, a: 'as' })],
  [/^(.+) island$/i, (m) => ({ t: `Ilha ${m[1]}`, a: 'a' })],
  [/^(.+) glacier$/i, (m) => ({ t: `Glaciar ${m[1]}`, a: 'o' })],
  [/^(.+) range$/i, (m) => ({ t: `Serra ${m[1]}`, a: 'a' })],
  [/^(.+) (fracture zone|sea|strait|bay|passage|peninsula|archipelago|basin|trench|ridge|rise|plateau|fault|province|prefecture)$/i, (m) => {
    const [t, a] = {
      'fracture zone': ['Zona de Fratura', 'a'], sea: ['Mar', 'o'], strait: ['Estreito', 'o'], bay: ['Baía', 'a'], passage: ['Passagem', 'a'],
      peninsula: ['Península', 'a'], archipelago: ['Arquipélago', 'o'], basin: ['Bacia', 'a'], trench: ['Fossa', 'a'], ridge: ['Dorsal', 'a'],
      rise: ['Dorsal', 'a'], plateau: ['Planalto', 'o'], fault: ['Falha', 'a'], province: ['província', 'a'], prefecture: ['prefeitura', 'a'],
    }[m[2].toLowerCase()];
    return { t: `${t} ${de(phrase(m[1]))}`, a };
  }],
];

function phrase(text) {
  const s = text.trim();
  const known = KNOWN.get(s.toLowerCase());
  if (known) return known;
  for (const [re, make] of RULES) { const m = s.match(re), x = m && make(m); if (x) return x; }
  const list = s.split(/\s*-\s*/).map((p) => KNOWN.get(p.toLowerCase()));
  if (list.length > 1 && list.every(Boolean)) return { t: list.map((x) => x.t).join('–'), a: '-' };
  return { t: s, a: '' };
}

const rest = (parts) => parts.map((p) => `, ${PARTS[p.trim()] ?? phrase(p).t}`).join('');

/** «12 km SSW of X, Japan» → «12 km a SSO de X, Japão»; «south of the Fiji Islands» → «A sul das Ilhas Fiji». */
export function placePT(place = '') {
  let s = String(place ?? '').trim(), m, out;
  if ((m = s.match(/^([\d.]+) ?km ([NSEW]{1,3}) of (.+)$/))) {
    // O nome da localidade fica como está: há uma Mexico nas Filipinas e uma Armenia na Colômbia.
    const [city, ...more] = m[3].split(',');
    const where = CITIES[city] ?? (more.length ? city.replace(/ Village$/, '') : null);
    out = `${m[1]} km a ${m[2].replace(/W/g, 'O')} ${where ? `de ${where}` : de(phrase(city))}${rest(more)}`;
  } else if ((m = s.match(/^(.+) Explosion - (.+)$/))) {
    out = `Explosão (${m[1]}) — ${placePT(m[2])}`;
  } else {
    const quake = s.match(/^(?:The )?(?:\d{4} )?(Great )?(.+?),? Earthquake(?: \(.*\))?(, .+)?$/i);
    if (quake) s = quake[2] + (quake[3] ?? '');
    // «Izu Islands, Japan region» → a região é das ilhas, não do país
    if ((m = s.match(/^([^,]+)(,.+) region$/i))) s = `${m[1]} region${m[2]}`;
    const [first, ...more] = s.split(',');
    const x = phrase(first);
    out = (quake ? `${quake[1] ? 'Grande sismo' : 'Sismo'} ${de(x)}` : x.t) + rest(more);
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}
