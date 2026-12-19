# Rastreador de Fenómenos Naturais — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Página web (globo 3D) que agrega fenómenos naturais globais em tempo real e explica "porquê aqui?".

**Architecture:** HTML + ES modules sem build. Lógica pura em `js/lib` e `js/explain` (testada com `node --test`);
adaptadores de fontes em `js/data` (normalizam tudo para `Evento`); UI em `js/ui` sobre MapLibre GL 5 (CDN).
Dados de referência pré-processados em `data/` por `tools/build_static_data.py`.

**Tech Stack:** MapLibre GL JS 5.24.2 (unpkg), Node 26 `node:test`, Python 3 (só pré-processamento).

**Spec:** `docs/design.md`

## Global Constraints
- Todo o texto visível em português de Portugal; datas com `Intl` `pt-PT`.
- Sem chaves de API, sem servidor próprio; só fontes testadas com CORS aberto.
- Cada camada e a exportação PNG mostram o crédito da fonte.
- Correr com `python3 -m http.server 8000` na raiz (ES modules não abrem em `file://`).

## Modelo comum
```js
/** @typedef {{id:string, cat:Categoria, title:string, lat:number, lon:number, time:number,
 *   end?:number, mag?:number, depth?:number, alert?:'green'|'orange'|'red', url?:string,
 *   source:string, track?:{lat:number,lon:number,time:number,value?:number}[], extra?:object}} Evento */
// Categoria: 'sismo'|'vulcao'|'tempestade'|'incendio'|'cheia'|'seca'|'calor'|'frio'|'ar'|'ondulacao'
```

## Review Focus
1. Fonte em baixo ou lenta → camada mostra "indisponível", o resto da app funciona (teste em `sources.test.mjs`).
2. Eventos a atravessar a linha de data (±180°) → trajetórias não riscam o globo (teste `splitAtAntimeridian`).
3. Sismo longe de qualquer fronteira (intraplaca) → explicação própria, nunca "fronteira a 3000 km" (teste em `explain.test.mjs`).
4. Geolocalização recusada → mensagem clara e opção de escolher Portugal continental/Açores/Madeira.
5. Timeline num instante sem eventos → mapa vazio com contagens a zero, sem erros.

---

### Task 1: Bibliotecas puras (geo, impacto, tempo, qualidade do ar, calor)
**Files:** `js/lib/geo.js`, `js/lib/impact.js`, `js/lib/time.js`, `js/lib/aqi.js`, `js/lib/heat.js`; Test: `tests/lib.test.mjs`
**Produces:**
- `haversineKm(lat1,lon1,lat2,lon2):number`, `distToSegmentKm(lat,lon,seg:[lon1,lat1,lon2,lat2]):number`,
  `splitAtAntimeridian(coords:[lon,lat][]):[lon,lat][][]`, `circlePolygon(lat,lon,radiusKm,n=96):GeoJSON Polygon`
- `quakeEnergyJ(M)=10**(1.5M+4.8)`, `compareEnergy(M):{tntTons, hiroshimas, ptElectricHours, vsM}` (Hiroshima 6.3e13 J; 1 h de eletricidade PT = 2.1e13 J),
  `feltRadiiKm(M, depthKm):{fraco, forte, danos}` com `I = 4.3 + M − 3·log10(R)` e I = 3, 5, 7.
- `timeAgo(ms, now):string` ("há 5 min"), `inWindow(ev, start, end):boolean` (usa `end` se existir).
- `eaqiCategory(v):{label,color}` (0–20 Bom … >100 Extremamente mau).
- `normalForDate(monthly[12], date):number` (interpolação linear a meio do mês), `detectWave(days:{date,tmax,tmin}[], normalsMax, normalsMin):{kind:'calor'|'frio'|null, maxAnom, run}` — onda = ≥3 dias seguidos com |anomalia| ≥ 5 °C.
**Tests:** M6 → `ptElectricHours≈3`; `feltRadiiKm(6,10).fraco≈300±40`; `splitAtAntimeridian([[179,0],[-179,1]])` → 2 partes; `detectWave` com 3 dias +6 °C → `calor`; 2 dias → `null`.

### Task 2: Adaptadores de dados
**Files:** `js/data/usgs.js`, `eonet.js`, `gdacs.js`, `openmeteo.js`, `ipma.js`, `static.js`, `js/config.js`; Test: `tests/sources.test.mjs` + fixtures reais em `tests/fixtures/`
**Produces:** `normalizeUSGS(geojson):Evento[]`, `normalizeEONET(json):Evento[]` (tempestades com `track`), `normalizeGDACS(geojson):Evento[]`,
`fetchJSON(url,{timeoutMs}):Promise` que lança `SourceError`; `loadQuakes(days)`, `loadEonet(days)`, `loadGdacs(days)`,
`loadWaves(oceanPts)`, `loadAir(cities)`, `loadHeat(grid)`, `loadPointNow(lat,lon)`, `loadIpmaWarnings()`; `loadStatic()` → `{plates, volcanoes, grid, cities}`.
**Tests:** cada normalizador com fixture → nº de eventos, campos `cat/lat/lon/time` válidos; GDACS DR mantém `end`.

### Task 3: Motor de explicações "Porquê aqui?" + glossário
**Files:** `js/explain/tectonics.js`, `js/explain/index.js`, `js/glossary.js`; Test: `tests/explain.test.mjs`
**Produces:** `nearestBoundary(lat,lon,plates):{distKm, cls, vel, plates:[a,b]}`, `explain(ev, ctx):{headline, paragraphs:string[], facts:[label,value][], showPlates:boolean}`;
textos com marcas `[[termo]]`; `GLOSSARY: Record<termo,{title, text, svg?}>`, `glossaryHTML(text):string`.
**Tests:** sismo no Japão (38.3, 142.4, 30 km) → menciona "subducção"; Açores (38.5, −28) → "junção tripla"; sismo intraplaca (40, −100) → "interior de uma placa"; tempestade a 3° de latitude → menciona Coriolis; todas as marcas `[[x]]` existem no glossário.

### Task 4: Mapa e camadas
**Files:** `index.html`, `css/app.css`, `js/ui/map.js`, `js/ui/layers.js`, `js/main.js`
**Produces:** `createMap(el):Promise<Map>` (globo, Blue Marble GIBS + rótulos CARTO + fogos VIIRS via WMS), `setLayerData(cat, eventos)`, `setVisible(cat, bool)`, `onEventClick(cb)`, `showPlates(bool)`, `highlight(ev)`.
**Verify:** abrir no browser; sismos pulsam; clique devolve evento; consola sem erros.

### Task 5: Barra lateral, painel, comparador, glossário
**Files:** `js/ui/sidebar.js`, `js/ui/panel.js`, `js/ui/glossary-ui.js`
**Verify:** clicar sismo → painel com explicação, placas acendem, anéis de alcance desenhados; termo sublinhado abre cartão.

### Task 6: Linha do tempo, Perto de mim, Captura
**Files:** `js/ui/timeline.js`, `js/ui/nearme.js`, `js/ui/capture.js`
**Verify:** ▶ anima 7 dias; "Perto de mim" com localização simulada em Lisboa mostra sismos ≤300 km, avisos IPMA, ar e ondulação; captura exporta PNG 1080×1080 e 1080×1350 com título e créditos.
