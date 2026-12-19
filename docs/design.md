# Rastreador de Fenómenos Naturais — desenho (aprovado a 2026-12-18)

## Intenção
Mapa global, limpo e visualmente apelativo que agrega dados públicos de fenómenos naturais
(sismos, vulcões, tempestades/ciclones, cheias, secas, vagas de calor e frio, ondulação,
incêndios, qualidade do ar) e explica em linguagem simples **porque é que acontecem ali**.
Público: estudantes e público geral. Deve também produzir material visual para a Isoline.Earth.

## Objetivos
- Globo 3D escuro com imagem de satélite NASA, ocupando o ecrã.
- Barra lateral de ícones por fenómeno, com contagem de eventos ativos; várias camadas em simultâneo.
- Painel "Porquê aqui?" com dados + explicação geográfica gerada por regras
  (sismo → fronteira de placas mais próxima e o seu tipo; ciclone → mar quente + Coriolis;
  calor/frio → anomalia face ao normal; etc.).
- Glossário: termos sublinhados abrem cartão ilustrado.
- Comparador de impacto: energia do sismo em equivalentes tangíveis + círculos de alcance no mapa.
- Linha do tempo 24 h / 7 d / 30 d com animação ▶.
- "Perto de mim": geolocalização, sismos num raio de 300 km, avisos IPMA (Portugal),
  qualidade do ar e ondulação no momento.
- Modo captura: esconde controlos, título + legenda + créditos, exporta PNG quadrado/vertical.

## Não-objetivos
- Sem servidor próprio, sem contas, sem chaves de API nesta versão.
- Fontes que exigem chave (OpenAQ, NASA FIRMS) ou bloqueiam o browser (Smithsonian GVP, NHC) ficam de fora.

## Anti-objetivos
- Ecrã sobrecarregado; explicações técnicas ilegíveis para alunos; dados sem crédito da fonte.

## Abordagens consideradas
1. **HTML/JS puro + MapLibre GL (escolhida)** — globo 3D gratuito, sem conta, sem build; abre com um servidor estático.
2. Leaflet — leve, mas sem globo 3D; menos impacto visual.
3. React/Vue + Mapbox GL — mais estrutura, mas exige build e conta/token Mapbox.

## Fontes (testadas, CORS aberto, sem chave)
- USGS GeoJSON (sismos) · NASA EONET v3 (tempestades, incêndios, vulcões, gelo)
- GDACS (cheias, secas, ciclones, sismos, vulcões, incêndios; níveis de alerta)
- Open-Meteo (qualidade do ar, ondulação, temperatura, clima histórico) · IPMA (avisos PT)
- Placas tectónicas PB2002 (fraxen/tectonicplates) · NASA GIBS (imagem de satélite)

## Deixado ao construtor
Estrutura de ficheiros, paleta exata, conteúdo do glossário, regras das explicações.
