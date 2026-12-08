// Juego 1 · ¿Qué país es?  Se ve una bandera y hay que elegir el país entre varios.
import { settings } from '../storage.js';
import { speak, sayItem } from '../speech.js';
import { pool, distractors, noun } from '../pool.js';
import { el, flagImg, shuffle, roundQueue, progressBar, celebrate, tryAgain, nudge, roundEnd } from '../ui.js';

const ROUND = 10;
const question = () => `¿Qué ${noun()} es?`;

export function mount(view, { scope, setRepeat }) {
  function start() {
    const queue = roundQueue(ROUND, pool());
    const won = [];
    const progress = progressBar(ROUND);
    let i = 0;

    function ask() {
      if (!scope.alive) return;
      if (i >= ROUND) return roundEnd(view, { items: won, onAgain: start });
      const target = queue[i];
      const n = settings.get('options');
      const opts = shuffle([target, ...distractors(target, n - 1)]);
      let solved = false;

      const buttons = opts.map((b) => {
        const listen = el('span.listen', {
          role: 'button', 'aria-label': `Escuchar ${b.name}`,
          onclick: (e) => { e.stopPropagation(); sayItem(b); },
        }, '🔊');
        const size = b.name.length > 20 ? '.xlong' : b.name.length > 13 ? '.long' : '';
        const btn = el(`button.option${size}`, { type: 'button', onclick: () => choose(b, btn) }, el('span.option-text', {}, b.name), listen);
        return btn;
      });

      async function choose(b, btn) {
        if (solved || btn.classList.contains('dim')) return;
        if (b === target) {
          solved = true;
          btn.classList.add('correct');
          buttons.forEach((x) => { if (x !== btn) x.classList.add('dim'); x.disabled = true; });
          won.push(target);
          progress.set(i + 1);
          await celebrate(target);
          await scope.wait(500);
          i++;
          ask();
        } else {
          btn.classList.add('dim');
          nudge(btn);
          await sayItem(b);
          if (!solved && scope.alive) await tryAgain('Ese no es. Prueba otra vez');
        }
      }

      view.replaceChildren(
        progress.node,
        el('div.play', {}, el('div.layout.quiz-layout', { dataset: { n } },
          el('p.prompt', {}, question()),
          el('div.stage-box', {}, el('div.stage.pop-in', {}, flagImg(target))),
          el('div.options', {}, buttons))),
      );
      progress.set(i);
      speak(question());
    }

    setRepeat(() => speak(question()));
    ask();
  }
  start();
}
