import { sketch, write, type Ink, type PenTool } from 'human-ink';
import { $, $$, fonts, flip, inkOn, say, seen, still } from '../page';
import { human } from './sign-human';
import { curve, reach, type Dot } from './sign-line';
import { png } from './sign-save';

/** Each pen in the colour of its own part of the page, and its width where the line is 1440 long. */
const PENS: Record<string, { color: string; width: number }> = {
  chalk: { color: '#f4f7ea', width: 17 },
  fountain: { color: '#a9ccff', width: 13 },
  pencil: { color: '#ccd0ce', width: 7 },
  marker: { color: '#ffc814', width: 13 },
  brush: { color: '#ff7a52', width: 21 },
};

/** What is on the line. Lengths are in 1440ths of the paper, up from the line is negative. */
interface Signature { strokes: string[]; name: string; example?: boolean }

export async function init() {
  const pad = $('#sign-pad');
  const paper = $('#sign-paper');
  const field = $<HTMLInputElement>('#sign-name');
  const [again, undo, clear, save] = ['again', 'undo', 'clear', 'save'].map((n) => $<HTMLButtonElement>(`#sign-${n}`));

  let now: Signature = { strokes: [human(178, 1.06)], name: '', example: true };
  const before: Signature[] = [];
  let pen = 'chalk' as PenTool;
  let k = 1;
  let inks: Ink[] = [];
  let word: HTMLElement | null = null;
  let playing = 0;
  let arrived = false;

  const lay = (d: string) => {
    const s = sketch(paper, d, { pen, color: PENS[pen].color, width: PENS[pen].width * Math.max(k, 0.34), viewBox: [1440, 500], seed: 5, draw: 'manual' });
    s.seek(1);
    return s;
  };

  /** Put `now` on the line, finished. */
  function show() {
    cancelAnimationFrame(playing);
    playing = 0;
    inks.forEach((i) => i.remove());
    word?.remove();
    word = null;
    inks = now.strokes.map(lay);
    if (now.name) {
      word = document.createElement('p');
      word.className = 'name';
      word.textContent = now.name;
      paper.append(word);
      const size = (pen == 'fountain' ? 200 : 250) * Math.max(k, 0.42);
      const set = (px: number) => {
        inks.forEach((i) => i.remove());
        inks = [write(word, { pen, color: PENS[pen].color, size: px, draw: 'manual' })];
        inks[0].seek(1);
      };
      set(size);
      const room = pad.clientWidth - 2 * parseFloat(getComputedStyle($('#sign-title')).paddingLeft);
      if (word.offsetWidth > room) set((size * room) / word.offsetWidth);
      // Its baseline on the line.
      const cs = getComputedStyle(word);
      const c = document.createElement('canvas').getContext('2d')!;
      c.font = `400 ${cs.fontSize} ${cs.fontFamily}`;
      const m = c.measureText(now.name);
      const em = parseFloat(cs.fontSize);
      word.style.top = `${-(em + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2}px`;
      word.style.left = `${Math.max((pad.clientWidth - room) / 2, Math.min(190 * k, pad.clientWidth - room / 40 - word.offsetWidth))}px`;
    }
    desk();
  }

  /** What can be done with it now. */
  function desk() {
    const signed = !now.example && !!(now.strokes.length || now.name);
    again.hidden = !(now.strokes.length || now.name);
    clear.hidden = save.hidden = !signed;
    undo.hidden = !before.length;
    $('#sign-how').textContent = now.example ? 'Sign over it with a mouse, a pen or a finger.' : signed ? 'Looks like you.' : 'Sign on the line with a mouse, a pen or a finger.';
    paper.setAttribute('aria-label', now.example ? 'An example signature on the line: human' : now.name ? `Signed: ${now.name}` : signed ? 'Your signature' : 'An empty line');
  }

  /** Write it again, one stroke after the other, at the speed of a hand. */
  function play() {
    show();
    if (still()) return;
    const lengths = now.name ? [now.name.length * 150] : now.strokes.map((_, i) => span(i));
    const total = lengths.reduce((a, b) => a + b, 0);
    const ms = Math.min(3200, Math.max(500, total * 0.62));
    inks.forEach((i) => i.seek(0));
    let start = 0;
    let at = 0;
    let done = 0;
    const tick = (t: number) => {
      const gone = Math.min(1, (t - (start ||= t)) / ms) * total;
      while (at < inks.length && gone >= done + lengths[at] - 0.01) {
        inks[at].seek(1);
        done += lengths[at++];
      }
      if (at >= inks.length) return void (playing = 0);
      inks[at].seek((gone - done) / lengths[at]);
      playing = requestAnimationFrame(tick);
    };
    playing = requestAnimationFrame(tick);
  }
  /** About how long a stroke is: from knot to knot. */
  function span(i: number) {
    const v = (now.strokes[i].match(/-?[\d.]+/g) || []).map(Number);
    let sum = 1;
    for (let j = 2; j + 5 < v.length; j += 6) sum += Math.hypot(v[j + 4] - v[j - 2], v[j + 5] - v[j - 1]);
    return sum;
  }

  const change = (next: Signature) => {
    before.push(now);
    now = next;
    show();
  };

  // ── The hand ───────────────────────────────────────────────────────────────
  let live: { id: number; dots: Dot[]; ink?: Ink } | null = null;
  let frame = 0;
  const point = (e: PointerEvent): Dot => {
    const o = paper.getBoundingClientRect();
    // The ink stays off the headline above and the words below.
    const q = pad.getBoundingClientRect();
    const edge = Math.min(16, 22 * k + 4);
    return [(e.clientX - o.left) / k, (Math.min(q.bottom - edge, Math.max(q.top + edge, e.clientY)) - o.top) / k];
  };
  let ready = 0;
  const draw = () => {
    frame = 0;
    if (!live) return;
    const t = performance.now();
    if (t < ready) return void (frame = requestAnimationFrame(draw));
    const old = live.ink;
    live.ink = lay(curve(live.dots));
    old?.remove();
    // A long stroke on a slow machine is laid less often, so the page keeps up with the hand.
    const cost = performance.now() - t;
    ready = cost > 10 ? t + cost * 2 : 0;
  };
  pad.addEventListener('pointerdown', (e) => {
    if (live || e.button) return;
    e.preventDefault();
    field.blur();
    pad.setPointerCapture(e.pointerId);
    if (!inkOn()) flip(true, 0);
    arrived = true;
    if (now.example) {
      // The example leaves for good: it is not something to undo back to.
      now = { strokes: [], name: '' };
      show();
    } else if (now.name) {
      field.value = '';
      change({ strokes: [], name: '' });
      before.pop();
      before.push({ strokes: [], name: '' });
    } else if (playing) show();
    live = { id: e.pointerId, dots: [point(e)] };
    frame ||= requestAnimationFrame(draw);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!live || e.pointerId != live.id) return;
    const all = e.getCoalescedEvents?.() ?? [];
    let grew = false;
    for (const q of all.length ? all : [e]) grew = reach(live.dots, point(q), 3 / k) || grew;
    if (grew) frame ||= requestAnimationFrame(draw);
  });
  const lift = (e: PointerEvent) => {
    if (!live || e.pointerId != live.id) return;
    cancelAnimationFrame(frame);
    frame = 0;
    const d = curve(live.dots);
    const old = live.ink;
    inks.push(lay(d));
    old?.remove();
    live = null;
    before.push(now);
    now = { strokes: [...now.strokes, d], name: '' };
    desk();
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);

  // ── The desk ───────────────────────────────────────────────────────────────
  field.addEventListener('input', () => {
    const name = field.value.trim();
    arrived = true;
    if (now.name) {
      now = { strokes: [], name };
      show();
    } else if (name) {
      if (now.example) now = { strokes: [], name: '' };
      change({ strokes: [], name });
    }
  });
  field.addEventListener('keydown', (e) => {
    if (e.key != 'Enter' || !now.name) return;
    e.preventDefault();
    play();
  });
  $$<HTMLInputElement>('#sign-pens input').forEach((r) => {
    if (r.checked) pen = r.value as PenTool;
    r.addEventListener('change', () => {
      pen = r.value as PenTool;
      show();
    });
  });
  again.addEventListener('click', play);
  undo.addEventListener('click', () => {
    now = before.pop()!;
    field.value = now.name;
    show();
    say('Undone');
    if (undo.hidden) field.focus({ preventScroll: true });
  });
  clear.addEventListener('click', () => {
    field.value = '';
    change({ strokes: [], name: '' });
    say('Cleared');
    undo.focus({ preventScroll: true });
  });
  save.addEventListener('click', async () => {
    show();
    const blob = await png(paper, word);
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'signature.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    say('Saved as signature.png');
  });

  const fit = () => {
    const up = paper.getBoundingClientRect().top - pad.getBoundingClientRect().top;
    k = Math.min(pad.clientWidth / 1440, up / 312);
    paper.style.width = `${1440 * k}px`;
    if (arrived && !live) show();
  };
  await fonts('40px "Long Cang"', '40px "La Belle Aurore"', '40px "Zhi Mang Xing"', '40px Caprasimo');
  fit();
  let was = `${pad.clientWidth} ${pad.clientHeight}`;
  new ResizeObserver(() => {
    const size = `${pad.clientWidth} ${pad.clientHeight}`;
    if (size != was) fit();
    was = size;
  }).observe(pad);
  seen(pad, () => {
    if (arrived) return;
    arrived = true;
    play();
  }, 0.6);
}
