/* The page about circles: the maker, a picture of the visitor's own under the ink, and a word the library goes round. */
import { circle } from 'human-ink';
import { $, say } from '../page';
import { canvas, changed, fresh, input, inked, root, stage, start, type Under } from './page';

const picture = $<HTMLImageElement>('#picture');
/** No side of a saved picture is longer: past this some phones give an empty one. */
const MOST = 4096;
let on = false;

const under: Under = {
  frame() {
    if (!on) return;
    const [s, r] = [stage.getBoundingClientRect(), picture.getBoundingClientRect()];
    return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  },
  home: () => [[0.3, 0.3], [0.7, 0.7]],
  hint: () => (on ? 'Save PNG keeps the picture under the ink. The SVG is the ink alone.' : ''),
  together(s) {
    if (!on) return;
    return (async () => {
      const f = under.frame()!;
      const [w, h] = [picture.naturalWidth || f.w, picture.naturalHeight || f.h];
      const by = Math.min(1, MOST / Math.max(w, h));
      const { c, g, png } = canvas(w * by, h * by);
      g.drawImage(picture, 0, 0, c.width, c.height);
      const scale = c.width / f.w;
      const { img, box } = await inked(s, scale);
      if (s.pen == 'highlighter') g.globalCompositeOperation = 'multiply';
      g.drawImage(img, (box.x - f.x) * scale, (box.y - f.y) * scale, box.w * scale, box.h * scale);
      return { png: await png(), name: 'circled-picture' };
    })();
  },
};

function show(to: boolean) {
  on = to;
  root.classList.toggle('pictured', to);
  $('#away').hidden = !to;
  fresh();
  changed(true);
}
async function take(file?: File | null) {
  if (!file) return;
  const was = picture.src;
  picture.src = URL.createObjectURL(file);
  try {
    await picture.decode();
  } catch {
    URL.revokeObjectURL(picture.src);
    if (was) picture.src = was;
    $('#hint').textContent = 'This browser cannot open that file. A PNG, a JPG or a WebP works.';
    return;
  }
  if (was) URL.revokeObjectURL(was);
  show(true);
  root.scrollIntoView({ block: 'start' });
  say('Your picture is under the circle');
}

const file = input('file');
$('#add').addEventListener('click', () => file.click());
file.addEventListener('change', () => (void take(file.files?.[0]), (file.value = '')));
$('#away').addEventListener('click', () => (show(false), $('#add').focus()));
document.addEventListener('paste', (e) => void take([...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))));
// Dropped a little beside the paper it would otherwise replace the page.
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => (e.preventDefault(), void take(e.dataTransfer?.files[0])));

const PRICES = ['free', 'only £4', 'two for one', 'on us'];
let at = 0;
$('#move').addEventListener('click', () => ($('#price').textContent = PRICES[(at = (at + 1) % PRICES.length)]));

await start(under);
circle('#price', { pen: 'chalk', color: 'var(--paint)', width: 6 });
document.documentElement.dataset.ready = '';
