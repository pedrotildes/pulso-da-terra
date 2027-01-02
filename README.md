# 🌍 Pulso da Terra — Fenómenos naturais em tempo real

Mapa-mundo interativo (globo 3D) e educativo que junta dados públicos e gratuitos sobre sismos, vulcões,
tempestades, incêndios, cheias, secas, calor e frio, qualidade do ar e ondulação — e explica, em linguagem
simples, **porque é que cada fenómeno acontece naquele lugar**.

**Online:** <https://pedrotildes.github.io/pulso-da-terra/>

## Como abrir

A app é HTML + JavaScript sem instalação nem compilação. Precisa só de um servidor local
(os módulos JavaScript não abrem diretamente com `file://`):

```bash
python3 tools/serve.py 8000
```

Depois abre <http://localhost:8000> no browser. O `tools/serve.py` é como o `python3 -m http.server`, mas sem cache e
atualiza sozinho o vento/pressão da NOAA de 3 em 3 horas.

### Vento e pressão (NOAA GFS) — instalar uma vez

```bash
python3 -m venv .venv && .venv/bin/pip install pygrib numpy
.venv/bin/python tools/update_weather.py
```

O programa descarrega do modelo GFS o vento a 10 m, a pressão, a nebulosidade total e a temperatura a 2 m (grelha de 1°), a chuva e a neve previstas (grelha de 0,5°), tudo em `data/meteo/gfs.json`,
e do modelo de ondas GFS-Wave a altura, o período e a direção das ondas (grelha de 0,5°, `data/meteo/waves.json`). Sem este ficheiro a app usa uma grelha grosseira da Open-Meteo. Requer ligação à Internet (os dados vêm em direto das fontes).
Para a previsão animada guarda também as horas seguintes da mesma corrida, de 6 em 6 horas até +72 h, em
`data/meteo/previsao/` (cerca de 300 KB comprimidos por hora; a app só as descarrega no modo «Previsão»).

Para pôr online basta copiar a pasta para qualquer alojamento de sites estáticos (GitHub Pages, Netlify,
Cloudflare Pages…). Não há chaves de API nem servidor próprio.

## O que faz

| Funcionalidade | Onde |
|---|---|
| **Porquê aqui?** — ao clicar num evento, explica a geografia (fronteira de placas, tipo de falha, profundidade, ponto quente, Coriolis, estação seca, anticiclones…) e liga as placas tectónicas sozinho nos sismos e vulcões | `js/explain/` |
| **Glossário ilustrado** — 59 termos sublinhados nos textos abrem cartões (vários com esquemas em SVG); lista completa no botão 📖 | `js/glossary.js` |
| **Comparador de impacto** — energia do sismo em TNT, bombas de Hiroshima, horas de eletricidade de Portugal, comparação com 1755, Tohoku 2011 e Terceira 1980; anéis no mapa até onde foi sentido | `js/lib/impact.js`, `js/ui/panel.js` |
| **Linha do tempo** — 24 h / 7 dias / 30 dias, com ▶ para animar réplicas e trajetórias de ciclones; os focos de incêndio por satélite mudam de dia. Com a pressão, o vento ou a ondulação ligados aparece **Previsão**: o ▶ anima a previsão da NOAA de 6 em 6 horas até +72 h (pressão, vento e ondas mudam juntos; a legenda e as imagens exportadas mostram a hora prevista) | `js/ui/timeline.js` |
| **Perto de mim** — usa a localização (ou um local de Portugal continental, Madeira ou Açores): sismos num raio de 300 km, avisos do IPMA, tempo, mar e qualidade do ar agora | `js/ui/nearme.js` |
| **Captura** — esconde a interface e exporta PNG (1:1, 4:5, 9:16, 16:9) com título, legenda, créditos e assinatura opcional — para redes sociais. Com «Para a isoline.earth», exporta só o mapa, a legenda das cores e os créditos dos dados (ver abaixo) | `js/ui/capture.js`, `js/lib/isoline.js` |
| **Histórico sísmico** — ao clicar num sismo: os maiores desde 1900 num raio de 300 km (marcados no mapa), «o mais forte desde…» e quantos sismos M ≥ 5 há por ano | `js/data/usgs.js`, `js/ui/panel.js` |
| **Pressão** — isóbaras de 4 em 4 hPa a partir do modelo GFS da NOAA, centros A/B clicáveis (anticiclone/depressão com explicação) | `js/lib/contour.js`, `js/lib/isolines.js` |
| **Temperatura do ar** — a 2 m do chão, em terra e no mar (GFS), com isotérmicas de 5 em 5 °C e mancha de cor (a mancha pode desligar-se: a temperatura fica na cor das linhas); muda com a hora na «Previsão»; com a «Temperatura do mar» ligada, o mar mostra a do satélite e a terra a do ar | `js/ui/tempfield.js`, `js/lib/isolines.js` |
| **Nuvens** — por satélite (infravermelho do EUMETSAT, animação das últimas 15 horas; quanto mais brancas, mais altas e frias; o nevoeiro e as nuvens muito baixas veem-se mal) e, no modo «Previsão», a nebulosidade total prevista pelo GFS, que se mexe com a pressão e o vento | `js/ui/clouds.js` |
| **Ondulação** — linhas tracejadas a mostrar para onde viajam as ondas, com a **altura na cor do tracejado** (ciano até ~2 m, anil e violeta acima, quase branco nas ondas enormes); em alternativa, a opção **«Mancha de cor»** mostra a altura em cores por baixo (fica guardada no browser e no link); tocar no mar abre o estado do mar nesse ponto | `js/data/waves.js`, `js/ui/wavefield.js` |
| **Vento** — três modos: **linhas de corrente** regularmente espaçadas (com setas de sentido), **partículas animadas** (estilo Windy) ou setas cuja densidade se adapta ao zoom. A força do vento está na **cor das linhas e das partículas** (branco, fraco → amarelo, laranja, vermelho, magenta, forte), sem mancha de cor por baixo, para não tapar a chuva. Em alternativa, a opção **«Mancha de cor»** mostra a força numa mancha de cores por baixo, com as linhas e as partículas brancas (fica guardada no browser e no link) | `js/lib/streamlines.js`, `js/ui/windcolors.js`, `js/ui/windfield.js`, `js/ui/windparticles.js`, `js/lib/windarrows.js` |
| **Chuva** — satélite (NASA GPM IMERG, últimas 3 h disponíveis, animado) ou radar (RainViewer, última hora, animado), ambos repintados na mesma escala de tons frios (verde → azul → violeta; neve a branco). O satélite e o radar só veem a chuva que já caiu: no modo «Previsão» a camada passa à **chuva prevista pelo GFS**, que acompanha a pressão e o vento (o radar mantém-se na hora atual) | `js/ui/radar.js`, `js/ui/raincolors.js`, `js/ui/rainfield.js` |
| **Temperatura do mar** — imagem de satélite da NASA e a linha dos 26,5 °C (mínimo para nascer um ciclone), ou as **anomalias** face ao normal | `js/ui/layers.js` |
| **Histórias guiadas** — 6 percursos para a aula: Anel de Fogo, Açores, ciclones, queimadas em África, o tempo em Portugal, ondas da Nazaré | `js/stories.js`, `js/ui/story.js` |
| **Links partilháveis** — o endereço guarda a vista, as camadas, o evento aberto ou o passo da história («🔗 Copiar link») | `js/ui/share.js` |
| **Alertas 🔔** — assinala no mapa e avisa, com a app aberta, dos fenómenos significativos dos últimos 7 dias (sismos M ≥ 6, ciclones com força de furacão, grandes tempestades extratropicais, tempestades previstas para Portugal, alertas laranja e vermelhos do GDACS); guarda no aparelho o que já foi visto | `js/lib/alerts.js`, `js/ui/alerts.js` |
| **Atualização automática** — com a app aberta, cada fonte é procurada ao seu ritmo: sismos de 5 em 5 min, NOAA e radar de 10 em 10, fenómenos e satélites de meia em meia hora, ar de hora a hora, calor e frio de 3 em 3 h, temperatura do mar de 6 em 6 h. Só descarrega o que for novo, não muda a vista e espera se houver uma animação, captura ou exportação a decorrer. Escondida, não pede nada; ao voltar, recupera | `js/lib/refresher.js`, fim de `js/main.js` |
| **Tempestades extratropicais** — o GFS da NOAA é percorrido à procura das grandes depressões das latitudes médias (análises dos últimos 10 dias e previsão a 3 dias); conta vento ≥ 119 km/h, rajadas ≥ 110 km/h em terra habitada ou ≥ 90 km/h em Portugal | `tools/storms.py`, `js/data/etstorms.js` |
| **Hoje no planeta** — resumo das últimas 24 h com curiosidade do dia; copia o texto ou descarrega imagem 1080×1350 | `js/ui/today.js` |

## Fontes de dados (todas gratuitas, sem chave)

| Fenómeno | Fonte |
|---|---|
| Sismos (M ≥ 2,5, atualiza a cada 5 min) e histórico desde 1900 | USGS Earthquake Hazards Program |
| Tempestades, vulcões, incêndios, cheias | NASA EONET · GDACS (ONU / Comissão Europeia) |
| Focos de incêndio por satélite | NASA FIRMS (VIIRS NOAA-20) via NASA GIBS |
| Secas | GDACS / Observatório Global de Secas (Copernicus) |
| Calor e frio | Open-Meteo (previsão) × normais 1991–2020 da NASA POWER |
| Qualidade do ar (135 cidades) | Open-Meteo / Copernicus CAMS (índice europeu EAQI) |
| Ondulação | NOAA GFS-Wave / WaveWatch III, 0,5° (domínio público), via `tools/update_weather.py` |
| Pressão, vento, temperatura do ar e chuva prevista | NOAA GFS 1° (chuva a 0,5°; domínio público), via `tools/update_weather.py` |
| Chuva observada | NASA GPM IMERG (GIBS) · radar RainViewer |
| Temperatura do mar e anomalias | NASA GHRSST MUR / MUR25 (GIBS) · Open-Meteo Marine |
| Nuvens | EUMETSAT, mosaico mundial de infravermelho dos satélites geoestacionários (View Service, de 3 em 3 h; crédito «© EUMETSAT») · na previsão, nebulosidade total do NOAA GFS |
| Fundo do mar (batimetria) | EMODnet Bathymetry, DTM 2020 (mosaicos já sombreados; fora da Europa, GEBCO). Crédito: «EMODnet Bathymetry Consortium (2020)» |
| Avisos em Portugal | IPMA |
| Placas tectónicas | PB2002 (Bird, 2003) |
| Vulcões do Holocénico | Smithsonian Global Volcanism Program |
| Mapa | NASA Blue Marble · nomes © OpenStreetMap (OpenFreeMap) · MapLibre GL |

**Critério de vaga de calor/frio (simplificado, didático):** 3 ou mais dias seguidos com a temperatura média
diária pelo menos 5 °C acima/abaixo da normal 1991–2020 desse local e altura do ano.

## Estrutura

```
index.html, css/app.css      interface
js/main.js                   liga tudo (estado, carregamento, seleção)
js/config.js                 camadas, cores, URLs das fontes
js/data/                     adaptadores de cada fonte → formato comum "Evento"
js/explain/                  motor de explicações "Porquê aqui?" + regiões emblemáticas
js/lib/                      geografia, energia sísmica, tempo, qualidade do ar, deteção de vagas
js/ui/                       mapa, camadas, painel, linha do tempo, perto de mim, captura, legenda
data/                        dados de referência pré-processados (placas, vulcões, grelha climática, cidades)
tools/build_static_data.py   regenera data/ a partir das fontes
tools/isoline.py             junta as figuras do modo isoline em propostas e entrega-as ao publicador da isoline.earth
js/stories.js                textos das histórias guiadas (fáceis de editar ou acrescentar)
tests/                       testes (node --test), com amostras reais das APIs em tests/fixtures
```

## Testes

```bash
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

Os testes em Python (o script da isoline) usam o Node para fazer as figuras como a app as faz e, se existir, o Python do
publicador (`~/Projetos/Isoline/publicador/.venv`) para confirmar que ele aceita as propostas. Entregam numa caixa
temporária, nunca na verdadeira.

## Para a isoline.earth

Regras e formatos: `~/Projetos/Isoline/docs/pulso-da-terra.md`. Nada é publicado sem o toque do Pedro no Telegram.

1. Na **📷 Captura**, liga **«Para a isoline.earth»**. A figura sai sem título, sem subtítulo e sem assinatura:
   o mapa, a marca pequena «🌍 Pulso da Terra» no canto, a legenda das cores e os créditos dos dados (o publicador
   põe o cabeçalho, a marca da isoline e o rodapé). O texto da proposta acaba com a linha «Explora estes dados no
   Pulso da Terra» antes da linha dos dados e do fecho; o nome do Pulso nunca vai em `fontes`. O
   formato por omissão é 1:1 (o melhor para o cartão dos diapositivos); 4:5 também serve; 9:16 é para as stories,
   que por agora se põem à mão. Os campos «Título/Subtítulo do diapositivo» vão para o cabeçalho do diapositivo.
2. A PNG descarregada (`isoline-<série>-<data>.png`) leva dentro uma ficha com o título, o texto de rascunho, a
   categoria (`previsao`, `tempo` ou `analise`), as fontes, o `local` (só os sítios da lista do publicador) e os
   números dos dados.
3. No Mac:

```bash
python3 tools/isoline.py
```

```bash
python3 tools/isoline.py preparar
```

   junta as figuras novas de `~/Downloads` em propostas, uma por série (várias figuras da mesma série — por exemplo,
   vários passos de uma história guiada — fazem um carrossel), em `propostas/<série>/`. Mostra a capa e o texto,
   confere as regras e os números e faz a pré-visualização dos diapositivos com o próprio publicador
   (`propostas/<série>/previa/`). O `proposta.json` pode ser editado à mão.
   **Uma história inteira de uma vez:** abre a história (🧭) e carrega em **📤** no cartão. A app faz um mapa 1:1 por
   passo (os passos só para a aula ficam de fora), com o vento em linhas em vez de partículas, e descarrega-os. O
   `preparar` junta-os num carrossel com a capa da história (as `linhas` de `isoline` em `js/stories.js`). Se exportares
   a mesma história outra vez, a exportação nova substitui a anterior.
4. Para entregar:

```bash
python3 tools/isoline.py entregar <série>
```

   confere tudo outra vez (um número que não venha dos dados da figura é recusado) e entrega na caixa do publicador
   (`~/Library/Application Support/Isoline/caixa/`).

## Regenerar os dados de referência

```bash
python3 tools/build_static_data.py all
```

(A grelha climática faz ~400 pedidos à NASA POWER e demora alguns minutos.)

## Antes de pôr online

- **Publicação:** a GitHub Action `.github/workflows/pages.yml` corre os testes, descarrega os dados da NOAA e publica
  o site a cada envio para `main`. De hora a hora pergunta à NOAA (`tools/gfs_run.py`) se há uma previsão mais recente do que
  a do site e, se houver, volta a publicar; assim não faz mal que o GitHub atrase ou salte algumas tentativas.
  O GitHub desliga as tarefas agendadas de repositórios públicos sem atividade durante 60 dias — se o vento deixar de atualizar, basta fazer um envio ou reativar a Action no separador Actions.
- **Radar RainViewer:** gratuito só para uso pessoal e educativo, com o crédito «Weather data by RainViewer». Recusa pedidos
  feitos a partir de `localhost` (só funciona no site publicado) e limita a ~500 imagens por minuto por rede.
- **Licença da Open-Meteo:** a API gratuita é só para uso não comercial. Calor e frio, qualidade do ar, ondulação,
  pressão e vento e «agora no local» usam-na. Para uso comercial é preciso um plano pago (ou retirar essas camadas).
- **Turmas inteiras na mesma rede:** a Open-Meteo limita os pedidos por endereço IP (cerca de 10 000 por dia e 600 por
  minuto). Uma escola inteira atrás do mesmo IP pode chegar ao limite se toda a gente ligar as camadas pesadas ao mesmo
  tempo. Solução, se for preciso: pré-calcular essas grelhas de hora a hora (por exemplo com uma GitHub Action) e servi-las
  como ficheiros estáticos.

---
As explicações são simplificações para fins educativos. Para avisos e decisões de segurança, consulta sempre
as autoridades oficiais (Proteção Civil, IPMA).
