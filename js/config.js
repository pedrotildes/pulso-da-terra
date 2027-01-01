// Definição das camadas (fenómenos) e das fontes.
export const CATS = {
  sismo: { nome: 'Sismos', icon: '🫨', color: '#ffb547', fonte: 'USGS', live: true },
  vulcao: { nome: 'Vulcões', icon: '🌋', color: '#ff5a36', fonte: 'NASA EONET · GDACS · Smithsonian GVP' },
  tempestade: { nome: 'Tempestades', icon: '🌀', color: '#8be9fd', fonte: 'NASA EONET (JTWC/NHC) · NOAA GFS' },
  incendio: { nome: 'Incêndios', icon: '🔥', color: '#ff7a1a', fonte: 'NASA FIRMS/VIIRS · EONET · GDACS' },
  cheia: { nome: 'Cheias', icon: '🌊', color: '#4f8cff', fonte: 'GDACS · NASA EONET' },
  seca: { nome: 'Secas', icon: '🏜️', color: '#d9a45b', fonte: 'GDACS (Observatório Global de Secas)' },
  calor: { nome: 'Calor e frio', icon: '🌡️', color: '#ff4d6d', fonte: 'Open-Meteo · normais NASA POWER', now: true },
  ar: { nome: 'Qualidade do ar', icon: '🌫️', color: '#a3e635', fonte: 'Open-Meteo (CAMS / Copernicus)', now: true },
  ondulacao: { nome: 'Ondulação', icon: '〰️', color: '#38bdf8', fonte: 'NOAA GFS-Wave (WaveWatch III)', now: true },
  // Não aparece na lista de fenómenos: centros de pressão da camada de contexto "Pressão e vento".
  pressao: { nome: 'Pressão atmosférica', icon: '🌬️', color: '#93c5fd', fonte: 'Open-Meteo (modelos meteorológicos)' },
};

export const CAT_ORDER = ['sismo', 'vulcao', 'tempestade', 'incendio', 'cheia', 'seca', 'calor', 'ar', 'ondulacao'];

/** Camadas ligadas ao abrir a app. As restantes são carregadas quando se ligam. */
export const DEFAULT_ON = ['sismo', 'vulcao', 'tempestade', 'incendio', 'cheia', 'seca'];

export const URLS = {
  usgs: (feed) => `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`,
  eonet: (days) =>
    `https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=${days}&category=severeStorms,wildfires,volcanoes,floods,drought,tempExtremes`,
  gdacs: (type, from, to) =>
    `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=${type}&fromdate=${from}&todate=${to}&alertlevel=green;orange;red`,
  gdacsGeometry: (type, id, episode) =>
    `https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=${type}&eventid=${id}&episodeid=${episode}`,
  marine: 'https://marine-api.open-meteo.com/v1/marine',
  air: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  forecast: 'https://api.open-meteo.com/v1/forecast',
  ipma: 'https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json',
  gibsBlueMarble:
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
  gibsBlackMarble:
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
  firesWms: (day) =>
    `https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}&TIME=${day}`,
  openfreemap: 'https://tiles.openfreemap.org/planet',
  fundo: 'https://tiles.emodnet-bathymetry.eu/2020/baselayer/web_mercator/{z}/{x}/{y}.png',
  sst: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature/default/default/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png',
  sstAnom: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR25_Sea_Surface_Temperature_Anomalies/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
  imerg: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
  rainviewer: 'https://api.rainviewer.com/public/weather-maps.json',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
};

export const CREDITS =
  'Dados: USGS · NASA EONET/FIRMS/GIBS/POWER/GPM/GHRSST · NOAA GFS/GFS-Wave · GDACS · Open-Meteo/Copernicus · RainViewer · IPMA · Smithsonian GVP · PB2002 (Bird 2003) · © OpenStreetMap (OpenFreeMap)';
