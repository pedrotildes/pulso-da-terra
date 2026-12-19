import { GLOSSARY, GLOSSARY_KEYS } from '../glossary.js';

const card = () => document.getElementById('gloss-card');

export function showTerm(term, anchor) {
  const g = GLOSSARY[term];
  if (!g) return;
  const el = card();
  el.innerHTML = `${g.svg ?? ''}<h4>${g.title}</h4><p>${g.text}</p>`;
  el.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = 300, h = el.offsetHeight;
  // Se o termo está num painel, o cartão fica ao lado do painel (sem tapar o texto).
  const box = anchor.closest('#panel, .drawer-inner')?.getBoundingClientRect();
  let left, top;
  if (box && box.left - w - 12 >= 8) {
    left = box.left - w - 12;
    top = r.top - 20;
  } else {
    left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left));
    top = r.bottom + 8 + h > window.innerHeight - 8 ? r.top - h - 8 : r.bottom + 8;
  }
  el.style.left = `${left}px`;
  el.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, top))}px`;
}

export function hideTerm() {
  card().hidden = true;
}

/** Liga os botões .gloss (delegação global) ao cartão. */
export function initGlossary() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.gloss');
    if (b) {
      e.stopPropagation();
      showTerm(b.dataset.term, b);
      return;
    }
    if (!e.target.closest('#gloss-card')) hideTerm();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTerm(); });
}

export function glossaryDrawerHTML() {
  const items = GLOSSARY_KEYS
    .sort((a, b) => GLOSSARY[a].title.localeCompare(GLOSSARY[b].title, 'pt'))
    .map((k) => `<div class="gl-item" data-k="${k.toLowerCase()} ${GLOSSARY[k].title.toLowerCase()}">${GLOSSARY[k].svg ?? ''}<h4>${GLOSSARY[k].title}</h4><p>${GLOSSARY[k].text}</p></div>`)
    .join('');
  return `<h2>📖 Glossário</h2><p class="muted">${GLOSSARY_KEYS.length} termos para perceber o que se passa no planeta. Nos textos da app, os termos sublinhados abrem estes cartões.</p>
    <input class="gl-search" type="search" placeholder="Procurar termo…" aria-label="Procurar termo"><div class="gl-grid">${items}</div>`;
}

export function wireGlossarySearch(root) {
  const input = root.querySelector('.gl-search');
  input?.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    root.querySelectorAll('.gl-item').forEach((it) => { it.hidden = q && !it.dataset.k.includes(q) && !it.textContent.toLowerCase().includes(q); });
  });
}
