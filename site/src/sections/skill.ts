/*
 * The same shop page twice: as it was, and with the three marks an agent makes once it has
 * read the skill. Where there is room for one page only, a switch takes the marks off and on.
 */
import { box, bracket, circle, note, underline, type Ink } from 'human-ink';
import { $, $$, flip, fonts, inkOn, say, seen, still } from '../page';

type Marks = Record<string, Ink[]>;
const ORDER = ['promise', 'book', 'price'];
/** One after another, each finished before the next: a change you can watch happen. */
const STEP = 1250;
const TOLD: Record<string, string> = { promise: 'Underlined', book: 'Arrow drawn', price: 'Circled' };

export async function init() {
  const root = $('#skill');
  const shop = $('.after .shop', root);
  $('.before', root).append(shop.cloneNode(true));
  await fonts('700 40px "Archivo Variable"', '40px "Zhi Mang Xing"');

  const at = (name: string) => $(`[data-m="${name}"]`, shop);
  const narrow = matchMedia('(max-aspect-ratio: 1/1), (max-width: 999px)');
  const pen = { pen: 'marker', color: 'var(--paint)', draw: 'manual', maxWidth: 900 } as const;

  // ── The three ──
  let marks: Marks = {};
  const three = () => ORDER.flatMap((k) => marks[k]);
  /** The notes and the underline grow with the page, so another width means other marks. */
  function build() {
    if (marks.price) three().forEach((m) => m.remove());
    const k = narrow.matches ? Math.min(1.45, innerWidth / 390) : innerWidth / 1440;
    const size = (n: number) => Math.max(24, n * k);
    marks = {
      promise: [underline(at('promise'), { ...pen, duration: 600, width: Math.max(5, 7 * k) })],
      book: [note(at('book'), 'muddy is fine', { ...pen, duration: 1100, side: 'right', distance: 40 * k, size: size(innerWidth < 350 ? 30 : narrow.matches ? 38 : 42), tilt: -4 })],
      price: [
        circle(at('price'), { ...pen, duration: 800, width: Math.max(7, 10 * k) }),
        note(at('price'), narrow.matches ? 'yes, tandems too' : 'yes,\ntandems too', {
          ...pen, duration: 1100, delay: 800, tilt: -5, size: size(narrow.matches ? 40 : 42),
          ...(narrow.matches ? { side: 'bottom', distance: 40 * k, shift: -40 * k } : { side: 'right', distance: 34 * k }),
        }),
      ],
    };
  }
  build();

  let timers: ReturnType<typeof setTimeout>[] = [];
  const later = (fn: () => void, ms: number) => void timers.push(setTimeout(fn, still() ? 0 : ms));
  const quiet = () => (timers.forEach(clearTimeout), (timers = []));
  const tabs = $$<HTMLButtonElement>('[data-show]', root);
  let marked = false;
  const press = (which: string) => {
    marked = which == 'after';
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.show == which)));
  };

  const before = () => {
    quiet();
    excess(false);
    three().forEach((m) => m.seek(0));
    press('before');
  };
  const after = (wait = 0) => {
    quiet();
    excess(false);
    three().forEach((m) => m.seek(0));
    ORDER.forEach((k, i) => later(() => marks[k].forEach((m) => m.replay()), wait + i * STEP));
    later(() => press('after'), wait);
  };

  // ── What it would do if nobody taught it to stop ──
  let extra: Ink[] = [];
  const more = $<HTMLButtonElement>('#skill-more', root);
  const verdict = $('#skill-verdict', root);
  const calm = verdict.textContent!;
  const names = [$('.after figcaption', root), tabs[1]];
  const name = names[0].textContent!;
  function excess(on: boolean) {
    if (on == !!extra.length) return;
    extra.forEach((m) => m.remove());
    extra = [];
    more.textContent = on ? 'Stop at three' : 'Let it keep going';
    verdict.textContent = on ? 'Where would you look now?' : calm;
    names.forEach((n) => (n.textContent = on ? 'If nobody taught it to stop' : name));
    if (!on) return;
    const o = { ...pen, duration: 450 };
    extra = [
      underline(at('rely'), { ...o, passes: 2 }),
      box(at('brand'), o),
      circle(at('street'), { ...o, padding: [2, 3] }),
      box(at('pic'), o),
      circle(at('about'), o),
      underline(at('any'), o),
      box(at('full'), o),
      bracket($('.lede', shop), o),
      underline(at('repairs'), o),
      box(at('book'), o),
      note(at('rely'), 'wow!', { ...o, side: 'right', arrow: false, distance: 14, size: 30 }),
    ];
    extra.forEach((m, i) => later(() => m.replay(), i * 160));
  }

  const awake = () => void (inkOn() || flip(true));
  tabs.forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.show == 'before') return before();
    awake();
    after();
  }));
  $$<HTMLButtonElement>('[data-redraw]', root).forEach((b) => b.addEventListener('click', () => {
    awake();
    quiet();
    excess(false);
    // Whatever was still waiting its turn is finished; the one asked for is drawn again.
    three().forEach((m) => m.seek(1));
    press('after');
    marks[b.dataset.redraw!].forEach((m) => m.replay());
    say(TOLD[b.dataset.redraw!]);
  }));
  more.addEventListener('click', () => {
    awake();
    quiet();
    three().forEach((m) => m.seek(1));
    press('after');
    excess(!extra.length);
  });

  let width = innerWidth;
  let settle: ReturnType<typeof setTimeout>;
  addEventListener('resize', () => {
    if (innerWidth == width) return;
    width = innerWidth;
    clearTimeout(settle);
    settle = setTimeout(() => {
      quiet();
      excess(false);
      build();
      if (marked) three().forEach((m) => m.seek(1));
    }, 200);
  });

  // Arrive on the plain page, then watch it being marked.
  press('before');
  seen(shop, () => after(500), 0.6);
}
