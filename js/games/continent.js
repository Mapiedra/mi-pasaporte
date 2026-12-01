// Juego 6 · ¿De dónde es?  Se ve una bandera y hay que decir de qué continente es.
// Si se ha elegido un continente concreto, se pregunta de qué parte de ese continente.
import { speak } from '../speech.js';
import { pool, region, CONTINENTS, contOf } from '../pool.js';
import { el, flagImg, roundQueue, progressBar, celebrate, tryAgain, nudge, roundEnd } from '../ui.js';

const ROUND = 10;

export function mount(view, { scope, setRepeat }) {
  function start() {
    const list = pool();
    const r = region();
    // Por continentes o, dentro de un continente, por zonas (Europa del Sur, Caribe…)
    const bySub = !!r.continent;
    const choices = bySub
      ? [...new Set(list.map((c) => c.sub))].sort((a, b) => a.localeCompare(b, 'es')).map((s) => ({ id: s, label: s, icon: r.icon }))
      : CONTINENTS;
    const key = bySub ? 'sub' : 'cont';
    const question = bySub ? `¿De qué parte de ${r.label} es?` : '¿De qué continente es?';
    const queue = roundQueue(ROUND, list);
    const won = [];
    const progress = progressBar(ROUND);
    let i = 0;

    function ask() {
      if (!scope.alive) return;
      if (i >= ROUND) return roundEnd(view, { items: won, onAgain: start, title: '¡Gran viaje!' });
      const target = queue[i];
      const answer = target[key];
      let solved = false;

      const buttons = choices.map((c) => {
        const btn = el('button.option.cont-option', { type: 'button', dataset: { color: c.color || '' }, onclick: () => choose(c, btn) },
          el('span.cont-icon', { 'aria-hidden': 'true' }, c.icon), el('span.option-text', {}, c.label));
        return btn;
      });

      async function choose(c, btn) {
        if (solved || btn.classList.contains('dim')) return;
        if (c.id === answer) {
          solved = true;
          btn.classList.add('correct');
          buttons.forEach((x) => { if (x !== btn) x.classList.add('dim'); x.disabled = true; });
          won.push(target);
          progress.set(i + 1);
          const where = bySub ? c.label : contOf(answer).label;
          await celebrate(target, { text: `${target.say} está en ${where}` });
          await scope.wait(500);
          i++;
          ask();
        } else {
          btn.classList.add('dim');
          nudge(btn);
          await speak(c.label);
          if (!solved && scope.alive) await tryAgain('No. Prueba otra vez');
        }
      }

      view.replaceChildren(
        progress.node,
        el('div.play', {}, el('div.layout.quiz-layout.cont-layout', { dataset: { n: choices.length } },
          el('p.prompt', {}, question),
          el('div.stage-box', {}, el('div.stage.pop-in', {}, flagImg(target))),
          el('div.options.cont-options', { dataset: { n: choices.length } }, buttons))),
      );
      progress.set(i);
      speak(question);
    }

    setRepeat(() => speak(question));
    ask();
  }
  start();
}
