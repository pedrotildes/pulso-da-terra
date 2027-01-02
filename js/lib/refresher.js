// Atualização automática com a app aberta: cada fonte tem o seu ritmo. Nada corre com a app escondida;
// ao voltar, o que estiver em atraso atualiza-se logo. Se uma fonte falhar, tenta-se outra vez daí a um minuto.

const RETRY = 60e3;

export class Refresher {
  constructor({ now = Date.now } = {}) {
    this.now = now;
    this.tasks = new Map();
  }

  /** run() → false (ou erro) se falhou; when() diz se a fonte está em uso. */
  add(name, every, run, when = () => true) {
    this.tasks.set(name, { every, run, when, last: this.now(), running: false });
    return this;
  }

  /** Os dados acabaram de chegar por outra via (por exemplo, ao ligar a camada): o prazo recomeça. */
  touch(name) {
    const t = this.tasks.get(name);
    if (t) t.last = this.now();
  }

  tick(hidden = false) {
    if (hidden) return Promise.resolve();
    return Promise.all([...this.tasks.values()].map(async (t) => {
      if (t.running || this.now() - t.last < t.every || !t.when()) return;
      t.running = true;
      let ok = false;
      try { ok = (await t.run()) !== false; } catch (e) { console.warn(e); }
      t.last = ok ? this.now() : this.now() - t.every + Math.min(RETRY, t.every);
      t.running = false;
    }));
  }
}
