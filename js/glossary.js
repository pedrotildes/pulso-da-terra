// Glossário interativo: termos marcados nos textos como [[termo]] ou [[termo|texto visível]].
const S = (body) =>
  `<svg viewBox="0 0 220 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">${body}</svg>`;

const SVG = {
  hipocentro: S(`
    <rect x="0" y="40" width="220" height="80" fill="#5b3a29"/><rect x="0" y="40" width="220" height="14" fill="#7a5236"/>
    <rect x="0" y="0" width="220" height="40" fill="#10243d"/>
    <line x1="140" y1="40" x2="70" y2="120" stroke="#2b1a10" stroke-width="3" stroke-dasharray="6 4"/>
    <g fill="none" stroke="#ffb547" stroke-width="1.6" opacity=".85"><circle cx="110" cy="85" r="14"/><circle cx="110" cy="85" r="28"/><circle cx="110" cy="85" r="42"/></g>
    <circle cx="110" cy="85" r="5" fill="#ff4d4d"/><text x="124" y="102" fill="#fff" font-size="11">hipocentro</text>
    <line x1="110" y1="80" x2="110" y2="42" stroke="#fff" stroke-dasharray="2 3"/>
    <path d="M110 40 l-6 -10 h12z" fill="#ffb547"/><text x="124" y="30" fill="#fff" font-size="11">epicentro</text>`),
  subduccao: S(`
    <rect width="220" height="120" fill="#10243d"/><rect y="30" width="220" height="12" fill="#1e5a8a"/>
    <path d="M0 42 H120 L220 110 V120 H0Z" fill="#3a4a5c"/>
    <path d="M120 42 L220 108" stroke="#ff4d4d" stroke-width="3"/>
    <path d="M118 30 L140 14 L160 26 L220 26 V42 H118Z" fill="#7a5236"/>
    <path d="M150 14 l8 -12 l8 12z" fill="#ff5a36"/><path d="M158 26 C 156 50, 168 60, 175 75" stroke="#ff7a1a" stroke-width="2.5" fill="none" stroke-dasharray="3 3"/>
    <path d="M30 60 h40" stroke="#fff" stroke-width="2" marker-end="url(#a)"/>
    <defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#fff"/></marker></defs>
    <text x="8" y="80" fill="#fff" font-size="10">placa oceânica (mais densa)</text><text x="128" y="12" fill="#fff" font-size="10">vulcão</text>
    <text x="60" y="112" fill="#ffd2d2" font-size="10">mergulha no manto →</text>`),
  dorsal: S(`
    <rect width="220" height="120" fill="#10243d"/><rect y="20" width="220" height="26" fill="#1e5a8a"/>
    <path d="M0 60 L95 50 L110 40 L125 50 L220 60 V120 H0Z" fill="#3a4a5c"/>
    <path d="M110 120 C 108 90, 112 70, 110 44" stroke="#ff7a1a" stroke-width="5" fill="none"/>
    <path d="M90 75 h-50" stroke="#fff" stroke-width="2" marker-end="url(#b)"/><path d="M130 75 h50" stroke="#fff" stroke-width="2" marker-end="url(#b)"/>
    <defs><marker id="b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#fff"/></marker></defs>
    <text x="44" y="110" fill="#fff" font-size="10">o magma sobe e cria fundo oceânico</text>`),
  transformante: S(`
    <rect width="220" height="120" fill="#3a4a5c"/><rect x="0" y="0" width="220" height="58" fill="#4b5d70"/>
    <line x1="0" y1="58" x2="220" y2="58" stroke="#facc15" stroke-width="3"/>
    <path d="M150 30 h-80" stroke="#fff" stroke-width="2.5" marker-end="url(#c)"/><path d="M70 88 h80" stroke="#fff" stroke-width="2.5" marker-end="url(#c)"/>
    <defs><marker id="c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#fff"/></marker></defs>
    <path d="M100 10 V58 M120 58 V110" stroke="#9ca3af" stroke-width="2" stroke-dasharray="4 3"/>
    <text x="8" y="16" fill="#fff" font-size="10">as placas deslizam lado a lado</text>`),
  coriolis: S(`
    <rect width="220" height="120" fill="#0b1a2e"/><circle cx="110" cy="60" r="52" fill="#1e5a8a"/>
    <line x1="58" y1="60" x2="162" y2="60" stroke="#fff" stroke-dasharray="3 3"/><text x="166" y="63" fill="#fff" font-size="9">Equador</text>
    <path d="M100 30 a12 12 0 1 0 20 0" stroke="#8be9fd" stroke-width="2.5" fill="none" marker-end="url(#d)"/>
    <path d="M120 90 a12 12 0 1 0 -20 0" stroke="#ffb547" stroke-width="2.5" fill="none" marker-end="url(#e)"/>
    <defs><marker id="d" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#8be9fd"/></marker>
    <marker id="e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#ffb547"/></marker></defs>
    <text x="4" y="22" fill="#8be9fd" font-size="9">Norte: roda ao contrário</text><text x="4" y="32" fill="#8be9fd" font-size="9">dos ponteiros do relógio</text>
    <text x="4" y="104" fill="#ffb547" font-size="9">Sul: roda no sentido</text><text x="4" y="114" fill="#ffb547" font-size="9">dos ponteiros do relógio</text>`),
  pontoQuente: S(`
    <rect width="220" height="120" fill="#10243d"/><rect y="20" width="220" height="16" fill="#1e5a8a"/>
    <rect y="36" width="220" height="20" fill="#3a4a5c"/><rect y="56" width="220" height="64" fill="#6b2f1f"/>
    <path d="M90 120 C 95 90, 85 70, 95 56 L125 56 C 135 70, 125 90, 130 120Z" fill="#ff7a1a" opacity=".85"/>
    <path d="M100 36 l10 -26 l10 26z" fill="#ff5a36"/><path d="M40 30 l8 -12 l8 12z" fill="#4b5d70"/><path d="M62 33 l7 -15 l7 15z" fill="#5b6b7c"/>
    <path d="M180 46 h-30" stroke="#fff" stroke-width="2" marker-end="url(#f)"/>
    <defs><marker id="f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#fff"/></marker></defs>
    <text x="136" y="100" fill="#fff" font-size="10">pluma do manto</text><text x="8" y="14" fill="#fff" font-size="9">a placa move-se; o ponto quente fica</text>`),
  fogo: S(`
    <rect width="220" height="120" fill="#1a1208"/><path d="M110 12 L190 108 H30Z" fill="none" stroke="#ff7a1a" stroke-width="3"/>
    <text x="96" y="80" font-size="30">🔥</text><text x="88" y="10" fill="#fff" font-size="11">calor</text>
    <text x="2" y="118" fill="#fff" font-size="11">combustível</text><text x="168" y="118" fill="#fff" font-size="11">oxigénio</text>`),
  onda: S(`
    <rect width="220" height="120" fill="#0b1a2e"/>
    <path d="M0 70 Q 27 30 55 70 T 110 70 T 165 70 T 220 70" stroke="#38bdf8" stroke-width="3" fill="none"/>
    <line x1="27" y1="50" x2="27" y2="90" stroke="#fff" stroke-dasharray="2 2"/><text x="31" y="96" fill="#fff" font-size="9">altura</text>
    <line x1="27" y1="40" x2="137" y2="40" stroke="#facc15"/><text x="50" y="36" fill="#facc15" font-size="9">comprimento (período = tempo entre cristas)</text>
    <text x="6" y="114" fill="#fff" font-size="9">nasce do vento sobre o mar ao longo do «fetch»</text>`),
  inversao: S(`
    <rect width="220" height="120" fill="#13243a"/><rect y="0" width="220" height="55" fill="#1d3a5c"/>
    <rect y="55" width="220" height="10" fill="#ffb547" opacity=".55"/><text x="120" y="63" fill="#1a1208" font-size="9">camada de ar mais quente</text>
    <rect y="65" width="220" height="55" fill="#4b5563" opacity=".8"/>
    <rect x="20" y="85" width="18" height="35" fill="#9ca3af"/><rect x="45" y="95" width="14" height="25" fill="#9ca3af"/><rect x="150" y="90" width="20" height="30" fill="#9ca3af"/>
    <g fill="#d1d5db" opacity=".7"><circle cx="30" cy="78" r="5"/><circle cx="60" cy="74" r="6"/><circle cx="160" cy="76" r="6"/><circle cx="100" cy="72" r="5"/></g>
    <text x="6" y="112" fill="#fff" font-size="9">ar frio e poluído fica preso junto ao solo</text>`),
  anticiclone: S(`
    <rect width="220" height="120" fill="#0b1a2e"/><text x="94" y="70" fill="#ffb547" font-size="28" font-weight="bold">A</text>
    <g fill="none" stroke="#ffb547" stroke-width="1.5" opacity=".7"><ellipse cx="110" cy="60" rx="35" ry="25"/><ellipse cx="110" cy="60" rx="60" ry="40"/><ellipse cx="110" cy="60" rx="90" ry="54"/></g>
    <path d="M110 6 v18" stroke="#fff" stroke-width="2" marker-end="url(#g)"/>
    <defs><marker id="g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#fff"/></marker></defs>
    <text x="120" y="16" fill="#fff" font-size="9">o ar desce e aquece</text><text x="6" y="114" fill="#fff" font-size="9">céu limpo, pouco vento, pouca chuva</text>`),
};

export const GLOSSARY = {
  epicentro: { title: 'Epicentro', text: 'O ponto à superfície da Terra que fica exatamente por cima do local onde o sismo começou (o hipocentro). É o ponto que aparece nos mapas.', svg: SVG.hipocentro },
  hipocentro: { title: 'Hipocentro (ou foco)', text: 'O ponto no interior da Terra onde a rocha se partiu e o sismo começou. A sua profundidade ajuda a perceber a origem do sismo.', svg: SVG.hipocentro },
  magnitude: { title: 'Magnitude', text: 'Medida da energia libertada por um sismo. A escala é logarítmica: cada ponto a mais corresponde a cerca de 32 vezes mais energia. Não confundir com intensidade, que mede os efeitos num local.' },
  intensidade: { title: 'Intensidade', text: 'Mede os efeitos de um sismo num determinado local (o que as pessoas sentem e os danos), em numeração romana (I a XII). Diminui com a distância ao epicentro.' },
  'placa tectónica': { title: 'Placa tectónica', text: 'Grande bloco rígido da camada exterior da Terra (a litosfera). As placas movem-se alguns centímetros por ano sobre o manto. A maioria dos sismos e vulcões acontece nas suas fronteiras.' },
  'zona de subducção': { title: 'Zona de subducção', text: 'Fronteira onde uma placa (geralmente oceânica, mais densa) mergulha por baixo de outra, para dentro do manto. Origina os sismos mais fortes do planeta, fossas oceânicas, tsunamis e cadeias de vulcões explosivos.', svg: SVG.subduccao },
  'dorsal oceânica': { title: 'Dorsal oceânica', text: 'Cadeia de montanhas submarinas onde duas placas se afastam. O magma sobe pela abertura e forma fundo oceânico novo. Os sismos aqui são frequentes mas, em geral, moderados.', svg: SVG.dorsal },
  'falha transformante': { title: 'Falha transformante', text: 'Fronteira onde duas placas deslizam lado a lado, sem se criar nem destruir crosta. A rocha prende e solta-se aos solavancos, causando sismos superficiais (ex.: Falha de Santo André, na Califórnia).', svg: SVG.transformante },
  rifte: { title: 'Rifte', text: 'Zona onde um continente está a ser esticado e a partir-se. O exemplo mais famoso é o Grande Vale do Rifte, em África, que daqui a milhões de anos pode tornar-se um novo oceano.' },
  'colisão continental': { title: 'Colisão continental', text: 'Quando dois continentes chocam, nenhum consegue afundar: a crosta dobra-se e empilha-se, formando grandes cordilheiras como os Himalaias e os Alpes.' },
  'junção tripla': { title: 'Junção tripla', text: 'Ponto onde se encontram três placas tectónicas. Os Açores ficam junto à junção entre as placas Norte-Americana, Euroasiática e Africana (Núbia).' },
  'anel de fogo': { title: 'Anel de Fogo do Pacífico', text: 'Cintura de cerca de 40 000 km à volta do Oceano Pacífico, marcada por zonas de subducção. Concentra cerca de 75% dos vulcões ativos e 90% dos sismos do planeta.' },
  'zona de Wadati-Benioff': { title: 'Zona de Wadati-Benioff', text: 'Faixa inclinada de sismos que acompanha a placa que mergulha numa zona de subducção, até cerca de 700 km de profundidade. É por isso que só aí há sismos muito profundos.' },
  réplica: { title: 'Réplica', text: 'Sismo mais pequeno que acontece depois de um sismo principal, na mesma zona, enquanto a rocha se reajusta. Podem durar dias, meses ou até anos.' },
  tsunami: { title: 'Tsunami', text: 'Série de ondas gigantes provocadas pela deslocação súbita de uma grande massa de água, sobretudo por sismos submarinos em zonas de subducção. No mar alto quase não se notam; junto à costa podem ter dezenas de metros.' },
  manto: { title: 'Manto', text: 'Camada da Terra entre a crosta e o núcleo, com cerca de 2900 km de espessura. É rocha sólida mas muito quente, que flui lentamente ao longo de milhões de anos.' },
  magma: { title: 'Magma', text: 'Rocha fundida no interior da Terra. Quando chega à superfície chama-se lava. Magma rico em sílica é viscoso e explosivo; magma pobre em sílica (basáltico) é fluido e escorre.' },
  'arco vulcânico': { title: 'Arco vulcânico', text: 'Fila de vulcões paralela a uma zona de subducção. A placa que mergulha liberta água, que baixa o ponto de fusão do manto por cima e cria magma.' , svg: SVG.subduccao },
  'ponto quente': { title: 'Ponto quente', text: 'Zona onde uma pluma de material muito quente sobe do manto profundo, longe das fronteiras de placas. Como a placa se move por cima, forma-se uma cadeia de ilhas vulcânicas (ex.: Havai).', svg: SVG.pontoQuente },
  estratovulcão: { title: 'Estratovulcão', text: 'Vulcão alto e cónico, feito de camadas alternadas de lava e cinzas. Típico das zonas de subducção; as erupções podem ser muito explosivas (ex.: Vesúvio, Fuji, Pico).' },
  'vulcão-escudo': { title: 'Vulcão-escudo', text: 'Vulcão largo e de encostas suaves, formado por lavas fluidas que escorrem longe. Típico de pontos quentes e dorsais (ex.: Mauna Loa, no Havai).' },
  caldeira: { title: 'Caldeira', text: 'Grande depressão formada quando o topo de um vulcão abate depois de esvaziar a câmara magmática. As Sete Cidades, em São Miguel, são uma caldeira.' },
  'efeito de Coriolis': { title: 'Efeito de Coriolis', text: 'Desvio aparente dos ventos causado pela rotação da Terra: para a direita no hemisfério norte e para a esquerda no hemisfério sul. É ele que faz os ciclones rodar. No equador é nulo, por isso aí não se formam ciclones.', svg: SVG.coriolis },
  'temperatura da superfície do mar': { title: 'Temperatura da superfície do mar', text: 'Temperatura da água nos primeiros metros do oceano. Os ciclones tropicais precisam de água a pelo menos 26,5 °C: o calor e a humidade que evaporam são o seu «combustível».' },
  'pressão atmosférica': { title: 'Pressão atmosférica', text: 'O peso do ar sobre uma superfície, medido em hectopascais (hPa). O valor médio ao nível do mar é 1013 hPa. Baixas pressões trazem nuvens e chuva; altas pressões trazem tempo estável.' },
  'baixa pressão': { title: 'Baixa pressão (depressão)', text: 'Zona onde o ar sobe, arrefece e forma nuvens e chuva. O ar à volta converge para lá a rodar. Os ciclones e as tempestades são depressões muito cavadas.' },
  anticiclone: { title: 'Anticiclone', text: 'Zona de alta pressão onde o ar desce e aquece por compressão, impedindo a formação de nuvens. Traz tempo seco e estável; se ficar «bloqueado» muitos dias, pode causar vagas de calor, secas ou nevoeiros poluídos.', svg: SVG.anticiclone },
  'ciclone extratropical': { title: 'Ciclone extratropical', text: 'Tempestade das latitudes médias, alimentada pelo contraste entre ar frio e ar quente, e não pelo calor do mar como os ciclones tropicais. Tem frentes, pode ter mais de 2000 km de largura e é a que traz os grandes temporais de inverno a Portugal.' },
  'ciclogénese explosiva': { title: 'Ciclogénese explosiva', text: 'Quando a pressão no centro de uma depressão cai muito depressa: cerca de 24 hPa em 24 horas à latitude de 60°, e um pouco menos mais perto dos trópicos. Também se chama «bomba meteorológica» e costuma trazer ventos muito fortes.' },
  'escala de Beaufort': { title: 'Escala de Beaufort', text: 'Mede a força do vento de 0 a 12 pelos seus efeitos. A força 8 (a partir de 62 km/h) parte ramos de árvores, a 10 (a partir de 89 km/h) arranca árvores e a 12 (a partir de 118 km/h) é força de furacão.' },
  'olho do ciclone': { title: 'Olho do ciclone', text: 'O centro calmo e de céu limpo de um ciclone tropical, com 10 a 60 km de diâmetro, rodeado pela «parede do olho», onde estão os ventos mais fortes.' },
  'escala Saffir-Simpson': { title: 'Escala Saffir-Simpson', text: 'Classifica os furacões de 1 a 5 pela velocidade do vento sustentado: cat. 1 a partir de 119 km/h, cat. 3 (grande furacão) a partir de 178 km/h e cat. 5 acima de 252 km/h.' },
  ZCIT: { title: 'Zona de Convergência Intertropical (ZCIT)', text: 'Faixa de nuvens e chuvas fortes perto do equador, onde os ventos alísios dos dois hemisférios se encontram. Desloca-se para norte no verão do hemisfério norte e para sul no inverno, levando consigo a estação das chuvas.' },
  monção: { title: 'Monção', text: 'Inversão sazonal dos ventos que traz uma estação muito chuvosa, sobretudo no sul e sudeste da Ásia, em África ocidental e no norte da Austrália. É a principal causa de cheias nestas regiões.' },
  'rio atmosférico': { title: 'Rio atmosférico', text: 'Corredor longo e estreito de ar muito húmido, vindo dos trópicos. Ao chegar a terra pode descarregar chuva intensa durante dias — já afetou Portugal continental e os Açores.' },
  'El Niño': { title: 'El Niño e La Niña', text: 'Aquecimento (El Niño) ou arrefecimento (La Niña) anormal do Pacífico equatorial, a cada 2 a 7 anos. Muda a chuva em meio mundo: secas na Austrália, Indonésia e sul de África, cheias no Peru, e vice-versa.' },
  'célula de Hadley': { title: 'Célula de Hadley', text: 'Grande circulação do ar entre o equador e os 30° de latitude: o ar quente sobe no equador (chuva) e desce por volta dos 30° (seco). É por isso que os grandes desertos ficam nessas latitudes.' },
  'triângulo do fogo': { title: 'Triângulo do fogo', text: 'Um incêndio precisa de três coisas: combustível (vegetação seca), oxigénio (o vento traz mais) e calor (uma fonte de ignição). Tirar um dos três apaga o fogo.', svg: SVG.fogo },
  'regra dos 30': { title: 'Regra dos 30', text: 'Regra prática de risco de incêndio: temperatura acima de 30 °C, humidade abaixo de 30% e vento acima de 30 km/h significam perigo extremo de propagação.' },
  'inversão térmica': { title: 'Inversão térmica', text: 'Situação em que uma camada de ar quente fica por cima de ar frio junto ao solo, como uma tampa. Os poluentes não conseguem subir e acumulam-se. É comum em noites frias e calmas de inverno.', svg: SVG.inversao },
  'partículas finas': { title: 'Partículas finas (PM2.5 e PM10)', text: 'Partículas no ar com menos de 2,5 ou 10 micrómetros (um cabelo tem cerca de 70). Vêm do tráfego, aquecimento, indústria, incêndios e poeiras do deserto. As PM2.5 entram fundo nos pulmões.' },
  'ozono troposférico': { title: 'Ozono troposférico', text: 'Ozono junto ao solo, formado quando a luz do sol reage com poluentes do tráfego. Ao contrário da camada de ozono lá no alto, aqui é prejudicial. Aumenta em dias quentes e soalheiros.' },
  'poeiras do deserto': { title: 'Poeiras do deserto', text: 'Partículas levantadas pelo vento em desertos como o Sara e transportadas milhares de quilómetros. Chegam com frequência a Portugal, à Madeira e às Canárias, deixando o céu amarelado.' },
  ondulação: { title: 'Ondulação (swell)', text: 'Ondas que já saíram da zona onde o vento as criou e viajam milhares de quilómetros. Têm períodos longos (10–20 s) e formas regulares — as preferidas dos surfistas.', svg: SVG.onda },
  vaga: { title: 'Vaga (mar de vento)', text: 'Ondas criadas pelo vento que está a soprar no próprio local. São mais irregulares e com períodos curtos.' },
  fetch: { title: 'Fetch', text: 'Distância de mar ao longo da qual o vento sopra na mesma direção. Quanto maior o fetch, a velocidade e a duração do vento, maiores as ondas.', svg: SVG.onda },
  'período da onda': { title: 'Período da onda', text: 'Tempo, em segundos, entre a passagem de duas cristas pelo mesmo ponto. Ondas de período longo transportam muita energia e vêm de tempestades distantes.' },
  'vaga de calor': { title: 'Vaga de calor', text: 'Período de vários dias seguidos com temperaturas muito acima do normal para a época. Nesta app usa-se um critério simples: 3 dias ou mais com a temperatura média pelo menos 5 °C acima do normal.' },
  'vaga de frio': { title: 'Vaga de frio', text: 'Período de vários dias seguidos com temperaturas muito abaixo do normal para a época. Nesta app: 3 dias ou mais com a temperatura média pelo menos 5 °C abaixo do normal.' },
  anomalia: { title: 'Anomalia', text: 'A diferença entre o valor observado e o valor normal (média de 30 anos) para aquele local e altura do ano. +6 °C significa 6 graus acima do habitual.' },
  'normal climatológica': { title: 'Normal climatológica', text: 'Média de uma variável (como a temperatura) ao longo de 30 anos. Aqui usa-se 1991–2020, o período de referência atual da Organização Meteorológica Mundial.' },
  'vórtice polar': { title: 'Vórtice polar', text: 'Grande turbilhão de ar muito frio sobre os polos. Quando enfraquece ou se deforma, pode «derramar» ar polar para latitudes médias, causando vagas de frio.' },
  'crista de altas pressões': { title: 'Crista (dorsal) de altas pressões', text: 'Língua de altas pressões que se estende a partir de um anticiclone. Costuma trazer ar quente de latitudes mais baixas e céu limpo.' },
  'massa de ar': { title: 'Massa de ar', text: 'Grande volume de ar com temperatura e humidade semelhantes, ganhas na região onde se formou (ex.: ar tropical continental vindo do Sara, ar polar marítimo vindo do Atlântico Norte).' },
  'frente fria': { title: 'Frente fria', text: 'Limite onde uma massa de ar frio empurra o ar quente para cima, formando nuvens e aguaceiros fortes. As depressões das latitudes médias trazem frentes frias e quentes.' },
  'estação seca': { title: 'Estação seca', text: 'Época do ano com pouca ou nenhuma chuva, típica dos climas tropicais e mediterrânicos. A vegetação seca torna-se combustível para incêndios.' },
  queimada: { title: 'Queimada', text: 'Uso do fogo para limpar terrenos agrícolas ou pastagens. Em África, nas savanas, são a origem da maior parte dos focos de incêndio vistos por satélite na estação seca.' },
  seca: { title: 'Seca', text: 'Período prolongado de falta de chuva face ao normal. Pode ser meteorológica (pouca chuva), agrícola (solos secos) ou hidrológica (rios e albufeiras baixos).' },
  'solo saturado': { title: 'Solo saturado', text: 'Solo tão encharcado que já não consegue absorver mais água: toda a chuva extra escorre à superfície e alimenta as cheias.' },
};

export const GLOSSARY_KEYS = Object.keys(GLOSSARY);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Encontra a entrada do glossário (ignora maiúsculas). */
export function findTerm(term) {
  if (GLOSSARY[term]) return term;
  const t = term.toLowerCase();
  return GLOSSARY_KEYS.find((k) => k.toLowerCase() === t) ?? null;
}

/** Todos os termos [[...]] usados num texto. */
export function termsIn(text) {
  return [...String(text).matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map((m) => m[1]);
}

/** Converte texto com [[termo|visível]] e **negrito** em HTML seguro. */
export function glossaryHTML(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, term, label) => {
      const key = findTerm(term);
      const shown = label ?? term;
      return key ? `<button type="button" class="gloss" data-term="${esc(key)}">${shown}</button>` : shown;
    });
}
