import { CATS, CAT_ORDER } from '../config.js';

export function renderSidebar(el, { on, onToggle }) {
  el.innerHTML = CAT_ORDER.map((cat) => {
    const c = CATS[cat];
    return `<button type="button" class="layer${on.has(cat) ? ' on' : ''}" data-cat="${cat}" style="--c:${c.color}" aria-pressed="${on.has(cat)}" title="${c.fonte}">
      <span class="ico">${c.icon}</span><span class="name">${c.nome}</span>${c.now ? '<span class="badge">agora</span>' : ''}<span class="count"></span>
    </button>`;
  }).join('');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.layer');
    if (b) onToggle(b.dataset.cat);
  });
}

export function updateSidebar(el, { on, counts, status }) {
  for (const b of el.querySelectorAll('.layer')) {
    const cat = b.dataset.cat;
    const st = status[cat] || 'idle';
    b.classList.toggle('on', on.has(cat));
    b.setAttribute('aria-pressed', on.has(cat));
    b.classList.toggle('loading', st === 'loading');
    b.classList.toggle('error', st === 'error');
    const cnt = b.querySelector('.count');
    cnt.textContent = st === 'loading' ? '' : st === 'error' ? '!' : counts[cat] != null ? counts[cat].toLocaleString('pt-PT') : '';
    if (st === 'error') b.title = `${CATS[cat].fonte}: indisponível de momento`;
  }
}
