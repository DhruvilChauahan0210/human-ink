/* The comparison page: both libraries on one note, then what the table cannot show. */
import '@fontsource/caprasimo/latin-400.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@fontsource/nanum-pen-script/latin-400.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/hanken-grotesk';
import './base.css';
import './rough-notation.css';
import { circle, mark, note, underline, type MarkType } from 'human-ink';
import { annotate, annotationGroup } from 'rough-notation';
import { $, $$, copyButtons, fonts, say, seen, still } from './page';

const PAINT = '#1c35ae';
const YELLOW = '#e2fb12';
const EACH = 800; // Rough Notation's own time for a mark, given to both.

copyButtons();
await fonts('400 40px "Newsreader Variable"', '800 40px "Archivo Variable"', '30px "Nanum Pen Script"');

const words = (side: string) => $$(`${side} [data-type]`).map((el) => [el, el.dataset.type!] as const);
const colour = (type: string) => (type == 'highlight' ? YELLOW : PAINT);

const rough = annotationGroup(words('#rough').map(([el, type]) =>
  annotate(el, { type: type as 'circle', color: colour(type), animationDuration: EACH, animate: !still(), brackets: ['left', 'right'] })));
const human = words('#human').map(([el, type], i) =>
  mark(el, type as MarkType, { color: colour(type), draw: 'manual', duration: EACH, delay: i * EACH }));

const both = () => {
  rough.hide();
  rough.show();
  human.forEach((i) => i.replay());
};
seen($('#same .pair'), both, 0.2);
$('#again').addEventListener('click', () => {
  both();
  tell();
});

// One line more at the top moves every word down without changing its size.
const push = $('#push');
function tell() {
  const more = push.getAttribute('aria-pressed') == 'true';
  $('#told').textContent = more
    ? 'Rough Notation measures again when you call show(). Draw both again and it is right.'
    : 'Then see whose marks keep up with their words.';
}
push.addEventListener('click', () => {
  const more = push.getAttribute('aria-pressed') != 'true';
  push.setAttribute('aria-pressed', String(more));
  push.textContent = more ? 'Take the line away' : 'Add a line at the top';
  $$('.extra').forEach((e) => (e.hidden = !more));
  tell();
  say($('#told').textContent!);
});

for (const li of $$('#pens li')) {
  const pen = li.dataset.pen as 'ink';
  underline($('span', li), { pen, draw: 'view', color: getComputedStyle(li).getPropertyValue('--paint') });
}
circle('#small', { color: '#de2d17', padding: [7, 12] });
// On a phone the next column is too close for a note beside it: there it goes below.
const narrow = matchMedia('(max-aspect-ratio: 1/1)').matches;
note('#small', 'this one wins', { color: '#de2d17', side: narrow ? 'bottom' : 'right', distance: narrow ? 30 : 46, size: narrow ? 26 : 30 });

document.documentElement.dataset.ready = '';
