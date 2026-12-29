/* The page about underlines: the maker, the visitor's own words over the line, and a word the library underlines. */
import { underline } from 'human-ink';
import { $ } from '../page';
import { canvas, changed, input, inked, LONG, root, stage, start, type Under } from './page';

const words = $('#words');
const text = input('text');
const kept = input('kept');
const has = () => !!words.textContent!.trim();

const under: Under = {
  // Measured from the line the letters stand on, in letter sizes: so it fits any word, in any of the typefaces.
  frame() {
    if (!has()) return;
    const [s, r] = [stage.getBoundingClientRect(), words.getBoundingClientRect()];
    return { x: r.left - s.left, y: $('#base').getBoundingClientRect().bottom - s.top, w: r.width, h: parseFloat(getComputedStyle(words).fontSize) };
  },
  // What goes up as well as down starts lower, clear of the letters.
  home: (kind) => (kind == 'wave' || kind == 'zigzag' ? [[-0.01, 0.26], [1.01, 0.25]] : [[-0.01, 0.17], [1.01, 0.155]]),
  fit() {
    const room = $('.under', root).getBoundingClientRect();
    words.style.fontSize = '100px';
    const wide = words.getBoundingClientRect().width || 1;
    words.style.fontSize = Math.min(room.height * 0.62, (room.width / wide) * 100) + 'px';
  },
  hint: () => (kept.checked && has() ? 'Save PNG has the words in it. The SVG is the line alone.' : ''),
  together(s) {
    if (!kept.checked || !has()) return;
    return (async () => {
      const f = under.frame()!;
      const css = getComputedStyle(words);
      const said = words.textContent!.trim();
      const first = canvas(1, 1);
      const write = (g: CanvasRenderingContext2D, size: number) => {
        g.font = `${css.fontStyle} ${css.fontWeight} ${size}px ${css.fontFamily}`;
        if ('letterSpacing' in g) g.letterSpacing = (parseFloat(css.letterSpacing) || 0) * (size / f.h) + 'px';
        g.fillStyle = css.color;
      };
      write(first.g, f.h);
      const m = first.g.measureText(said);
      const { box } = await inked(s, 1);
      const [l, t] = [Math.min(box.x, f.x - m.actualBoundingBoxLeft) - 4, Math.min(box.y, f.y - m.actualBoundingBoxAscent) - 4];
      const [r, b] = [Math.max(box.x + box.w, f.x + f.w, f.x + m.actualBoundingBoxRight) + 4, Math.max(box.y + box.h, f.y + m.actualBoundingBoxDescent) + 4];
      const scale = LONG / Math.max(r - l, b - t);
      const { c, g, png } = canvas((r - l) * scale, (b - t) * scale);
      const { img } = await inked(s, scale);
      const ink = () => g.drawImage(img, (box.x - l) * scale, (box.y - t) * scale, box.w * scale, box.h * scale);
      // A highlighter goes over the words and they show through it: here it goes under them.
      if (s.pen == 'highlighter') ink();
      write(g, f.h * scale);
      g.save();
      g.translate((f.x - l) * scale, (f.y - t) * scale);
      // A browser that cannot space letters on a canvas still ends the word where the page does.
      g.scale((f.w * scale) / (g.measureText(said).width || 1), 1);
      g.fillText(said, 0, 0);
      g.restore();
      if (s.pen != 'highlighter') ink();
      return { png: await png(), name: 'hand-underlined-words' };
    })();
  },
};

text.addEventListener('input', () => {
  words.textContent = text.value;
  under.fit!();
  changed();
});
kept.addEventListener('change', () => changed());
// A pen picked for the first time brings a typeface that is still on its way.
document.fonts.addEventListener('loadingdone', () => (under.fit!(), changed()));

const MEANT = ['mean', 'really mean', 'do', 'absolutely, positively mean'];
let at = 0;
$('#move').addEventListener('click', () => ($('#meant').textContent = MEANT[(at = (at + 1) % MEANT.length)]));

words.textContent = text.value;
await start(under);
underline('#meant', { pen: 'chalk', color: 'var(--paint)', width: 7 });
document.documentElement.dataset.ready = '';
