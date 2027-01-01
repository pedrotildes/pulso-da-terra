// Alertas: aviso no topo do ecrã e lista «Fenómenos significativos» (🔔).
import { glossaryHTML } from '../glossary.js';
import { timeAgo } from '../lib/time.js';
import { ALERT_DAYS } from '../lib/alerts.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const quando = (a, now) => a.when ?? (['sismo', 'tempestade'].includes(a.ev.cat) ? timeAgo(a.time, now) : `começou ${timeAgo(a.time, now)}`);

export function bannerHTML(a, more, now = Date.now()) {
  return `<span class="al-ico">${a.icon}</span>
    <div class="al-txt"><b>${esc(a.title)}</b><span>${[a.detail, quando(a, now)].filter(Boolean).map(esc).join(' · ')}</span>
      ${more ? `<button type="button" class="linkish" data-al="lista">e mais ${more} ${more === 1 ? 'fenómeno significativo' : 'fenómenos significativos'}</button>` : ''}</div>
    <button type="button" class="al-ver" data-al="ver">Ver</button>
    <button type="button" class="close" data-al="fechar" aria-label="Fechar o aviso">×</button>`;
}

/** @param {string[]} missing nomes das camadas cujos dados falharam */
export function alertsHTML(alerts, newKeys, missing = [], now = Date.now()) {
  const rows = alerts.map((a) => `<button type="button" class="td-row al-row l${a.level}" data-alert="${esc(a.ev.id)}">
      <span class="td-ico">${a.icon}</span>
      <span class="td-txt"><b>${esc(a.title)}${newKeys.has(a.key) ? ' <i class="al-novo">novo</i>' : ''}</b>
        <span>${[a.detail, a.note, quando(a, now)].filter(Boolean).map(esc).join(' · ')}</span></span>
    </button>`).join('');
  return `<h2>🔔 Fenómenos significativos</h2>
    <p class="muted">Últimos ${ALERT_DAYS} dias, no mundo inteiro. Toca num para o ver no mapa.</p>
    ${missing.length ? `<p class="muted">⚠️ Sem dados de momento: ${esc(missing.join(', '))}.</p>` : ''}
    <div class="td-list">${rows || '<p>Nenhum fenómeno significativo nos últimos dias.</p>'}</div>
    <div class="td-curio"><b>O que conta como significativo</b><p>${glossaryHTML('Sismos de [[magnitude]] 6,0 ou mais, ou com danos prováveis segundo a USGS; ciclones com força de furacão (ventos de 119 km/h ou mais); [[ciclone extratropical|tempestades extratropicais]] com ventos de 119 km/h, rajadas de 110 km/h em terra ou de 90 km/h em Portugal, e as previstas para Portugal nos próximos 3 dias; cheias, incêndios e vulcões com alerta laranja ou vermelho do GDACS; e secas com alerta vermelho.')}</p></div>
    <p class="muted">Com a app aberta, os sismos são verificados de 5 em 5 minutos e o resto de meia em meia hora. As tempestades extratropicais vêm do modelo da NOAA, que só é atualizado quatro vezes por dia. Com a app fechada não há avisos: aparecem quando a voltares a abrir. Não substitui os avisos oficiais do IPMA e da Proteção Civil.</p>`;
}
