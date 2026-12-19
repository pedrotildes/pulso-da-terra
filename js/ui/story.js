import { STORIES, storyById } from '../stories.js';
import { glossaryHTML } from '../glossary.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function storiesDrawerHTML() {
  const cards = STORIES.map((s) => `<button type="button" class="story-card" data-story="${s.id}">
    <span class="sc-ico">${s.icon}</span>
    <span class="sc-body"><b>${esc(s.title)}</b><span>${esc(s.summary)}</span><small>${s.steps.length} passos · ▶ começar</small></span>
  </button>`).join('');
  return `<h2>🧭 Histórias guiadas</h2>
    <p class="muted">Percursos curtos que mexem no mapa por ti — ideais para mostrar numa aula. Em cada passo podes explorar à vontade e depois continuar.</p>
    <div class="story-grid">${cards}</div>`;
}

/** Leitor de histórias: mostra o cartão do passo e avisa main.js para mudar o mapa. */
export class StoryPlayer {
  constructor(el, { onStep, onExit, onShare, onIsoline }) {
    this.el = el;
    this.onStep = onStep;
    this.onExit = onExit;
    this.onShare = onShare;
    this.onIsoline = onIsoline;
    this.story = null;
    this.i = 0;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nav]');
      if (!b) return;
      const nav = b.dataset.nav;
      if (nav === 'prev') this.go(this.i - 1);
      else if (nav === 'next') this.i + 1 < this.story.steps.length ? this.go(this.i + 1) : this.exit();
      else if (nav === 'exit') this.exit();
      else if (nav === 'share') this.onShare?.();
      else if (nav === 'isoline') this.onIsoline?.();
      else if (nav.startsWith('dot')) this.go(+nav.slice(3));
    });
    document.addEventListener('keydown', (e) => {
      if (!this.story || e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') this.go(Math.min(this.i + 1, this.story.steps.length - 1));
      if (e.key === 'ArrowLeft') this.go(Math.max(this.i - 1, 0));
    });
  }

  get active() { return !!this.story; }

  start(id, step = 0) {
    const s = storyById(id);
    if (!s) return false;
    this.story = s;
    document.body.classList.add('story-on');
    this.go(Math.max(0, Math.min(step, s.steps.length - 1)));
    return true;
  }

  go(i) {
    if (!this.story) return;
    this.i = i;
    const s = this.story, st = s.steps[i], last = i === s.steps.length - 1;
    this.el.innerHTML = `<div class="st-head"><span>${s.icon} ${esc(s.title)}</span>
        <span class="st-actions"><button type="button" data-nav="isoline" title="Exportar a história para a isoline.earth: um mapa por passo">📤</button><button type="button" data-nav="share" title="Copiar link para este passo">🔗</button><button type="button" data-nav="exit" aria-label="Sair da história">×</button></span></div>
      <h3>${esc(st.title)}</h3>
      <p>${glossaryHTML(st.text)}</p>
      <div class="st-nav">
        <button type="button" data-nav="prev" ${i === 0 ? 'disabled' : ''}>← Anterior</button>
        <span class="st-dots">${s.steps.map((_, k) => `<button type="button" data-nav="dot${k}" class="${k === i ? 'on' : ''}" aria-label="Passo ${k + 1}"></button>`).join('')}</span>
        <button type="button" data-nav="next" class="primary">${last ? 'Terminar ✓' : 'Seguinte →'}</button>
      </div>`;
    this.el.hidden = false;
    this.onStep(s, st, i);
  }

  exit() {
    this.story = null;
    this.el.hidden = true;
    document.body.classList.remove('story-on');
    this.onExit?.();
  }
}
