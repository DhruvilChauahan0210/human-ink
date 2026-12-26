import { mark, type Ink } from 'human-ink';
import { $, $$, flip, fonts, inkOn, onInk, say, seen, still } from '../page';
import { ART } from './play-art';
import { file, picture } from './play-image';
import { around, face, PENS, set, shown, type Body, type Face, type Fit, type Layout } from './play-layout';
import { clean, crop, cut, FIRST, fitting, follow, KINDS, letters, MOST, NAMES, plain, read, tongue, write, type Kind, type Mark, type Name, type State, type Word } from './play-state';

/** `suits`: the mark a pen makes unless told otherwise. `poster`: how it marks the first words. `tip`: its point, in the drawing. */
const PLAN: Record<Name, { label: string; suits: Kind; font: string; tip: [number, number]; poster: Mark[] }> = {
  fountain: { label: 'Fountain pen', suits: 'underline', font: 'italic 300 90px "Newsreader Variable"', tip: [60, 4], poster: [{ from: 3, to: 3, type: 'underline', passes: 2 }] },
  pencil: { label: 'Pencil', suits: 'circle', font: '500 90px "Familjen Grotesk Variable"', tip: [60, 6], poster: [{ from: 4, to: 5, type: 'circle', passes: 2 }] },
  marker: { label: 'Marker', suits: 'box', font: '900 90px "Archivo Variable"', tip: [74, 8], poster: [{ from: 3, to: 3, type: 'box' }] },
  highlighter: { label: 'Highlighter', suits: 'highlight', font: '800 90px "Hanken Grotesk Variable"', tip: [77, 7], poster: [{ from: 2, to: 3, type: 'highlight' }] },
  brush: { label: 'Brush', suits: 'circle', font: '400 90px Anton', tip: [64, 2], poster: [{ from: 3, to: 3, type: 'circle' }] },
  // Open, struck out: the bread has run out.
  chalk: { label: 'Chalk', suits: 'strike', font: '400 90px Caprasimo', tip: [62, 25], poster: [{ from: 0, to: 0, type: 'strike' }, { from: 4, to: 5, type: 'underline' }] },
};
const HINT = 'Pick a pen, click a word.';
const LATIN = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\p{M}\s\u200d]*$/u;
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;

/** One mark on the page. It keeps its place in its own drawing when the poster is set again. */
interface Drawn { key: string; p: number; raf: number; ink?: Ink; wrap?: HTMLElement; box?: { x: number; y: number; size: number } }

export async function init() {
  const root = $('#play');
  const stage = $('.stage', root);
  const poster = $('.poster', root);
  const own = $('.own', root);
  const [under, over] = [$('.under', root), $('.over', root)];
  const tools = $('.tools', root);
  const kinds = $('.kinds', root);
  const [hint, edit, link, save, copy] = ['hint', 'edit', 'link', 'save', 'copy'].map((n) => $(`#play-${n}`));

  let pen: Name = 'brush';
  let kind: Kind = 'circle';
  let text = FIRST;
  let words: Word[] = cut(text);
  /** Until you mark something yourself, each pen shows its own poster. */
  let mine: Mark[] | undefined;
  let last: Mark | undefined;
  let look: Face;
  let laid: Layout;
  let spans: HTMLElement[] = [];
  let drawn: Drawn[] = [];
  let arrived = false;
  let writing = false;

  const marks = () => mine ?? (text == FIRST ? PLAN[pen].poster : []);

  // ── Setting the poster ─────────────────────────────────────────────────────

  function build() {
    words = cut(text);
    stage.lang = tongue(text);
    stage.classList.toggle('wide-script', !LATIN.test(text));
    poster.dir = RTL.test(/[\p{L}]/u.exec(text)?.[0] ?? '') ? 'rtl' : 'ltr';
    spans = words.map((w, i) => {
      const s = document.createElement('span');
      s.textContent = w.text;
      s.dataset.w = String(i);
      s.tabIndex = i ? -1 : 0;
      s.setAttribute('role', 'button');
      return s;
    });
  }

  const room = () => ({ w: stage.clientWidth, h: stage.clientHeight - 6, edge: parseFloat(getComputedStyle(stage).marginLeft) * 0.72 });
  const baseline = (size: number, line: number) => line / 2 + ((look.asc - look.desc) / 2) * size;

  /** Set everything again. `glide`: move there rather than jump. */
  function lay(glide = false) {
    const held = spans.indexOf(document.activeElement as HTMLElement);
    const before = glide && !still() ? { size: laid.size, rows: $$('.row', poster).map((r) => ({ of: r.dataset.of, at: r.getBoundingClientRect() })) } : undefined;
    look = face(stage);
    const { w, h, edge } = room();
    laid = set(words, marks(), pen, look, w, h, edge, poster.dir == 'ltr');
    const { size } = laid;
    stage.style.fontSize = size + 'px';
    const top = Math.max(0, (h - laid.height) / 2);
    poster.replaceChildren(...laid.rows.flatMap((r, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.of = `${r.from}-${r.to}`;
      // On whole pixels, so that every browser, and the saved image, puts the letters on the same line.
      const line = Math.round(size);
      row.style.lineHeight = line + 'px';
      row.style.top = Math.round(top + r.y - baseline(size, line)) + 'px';
      row.style[poster.dir == 'rtl' ? 'right' : 'left'] = r.x + 'px';
      for (let k = r.from; k <= r.to; k++) {
        if (k > r.from && words[k].space) row.append(' ');
        spans[k].style.marginInlineStart = r.gaps[k - r.from] ? r.gaps[k - r.from] + 'px' : '';
        row.append(spans[k]);
      }
      return i ? ['\n', row] : [row];
    }));
    if (held >= 0) spans[held].focus({ preventScroll: true });
    if (before) $$('.row', poster).forEach((r) => {
      const was = before.rows.find((b) => b.of == r.dataset.of);
      const now = r.getBoundingClientRect();
      if (!was || (Math.abs(was.at.left - now.left) < 1 && Math.abs(was.at.top - now.top) < 1 && was.at.width == now.width)) return;
      glideFrom(r, was.at.left - now.left, was.at.top - now.top, before.size / size);
    });
    ink(top, glide);
    spans.forEach((s, i) => s.setAttribute('aria-pressed', String(marks().some((m) => i >= m.from && i <= m.to))));
    code();
  }

  function glideFrom(el: HTMLElement, x: number, y: number, scale: number) {
    el.style.transformOrigin = '0 0';
    el.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }

  // ── Ink ────────────────────────────────────────────────────────────────────

  const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
  function run(d: Drawn, ms: number, wait = 0) {
    cancelAnimationFrame(d.raf);
    if (still()) return void d.ink?.seek((d.p = 1));
    let t0 = 0;
    const step = (now: number) => {
      t0 ||= now + wait;
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      d.ink?.seek((d.p = ease(t)));
      if (t < 1) d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
  }

  /** An empty box where the ink goes, and the library's own mark on it. */
  function put(into: HTMLElement, type: Kind, fit: Fit, x: number, y: number): Ink {
    const box = document.createElement('i');
    box.className = 'aimed';
    box.style.cssText = `left:${x + fit.x}px;top:${y + fit.y}px;width:${fit.w}px;height:${fit.h}px;font-size:${fit.size}px`;
    into.append(box);
    return mark(box, type, { ...fit.options, draw: 'manual', color: 'var(--paint)' });
  }

  /** The words of a piece as they stand on the page; more than one group when two directions of writing mix. */
  function bodies(from: number, to: number, row: Layout['rows'][number]) {
    const s = stage.getBoundingClientRect();
    const spot = (i: number) => {
      const r = spans[i].getBoundingClientRect();
      const g = laid.glyphs[i];
      // Rows may be on their way: measure where they will be.
      return { i, l: r.left - s.left - g.l * laid.size, r: r.left - s.left + g.r * laid.size };
    };
    const line = Array.from({ length: row.to - row.from + 1 }, (_, k) => spot(row.from + k)).sort((a, b) => a.l - b.l);
    const groups: (typeof line)[] = [];
    let open = false;
    for (const w of line) {
      const mineToo = w.i >= from && w.i <= to;
      if (mineToo) open ? groups[groups.length - 1].push(w) : groups.push([w]);
      open = mineToo;
    }
    return groups.map((g) => {
      const l = Math.min(...g.map((w) => w.l));
      const body: Body = {
        w: Math.max(...g.map((w) => w.r)) - l,
        asc: Math.max(...g.map((w) => laid.glyphs[w.i].asc)) * laid.size,
        desc: Math.max(0, ...g.map((w) => laid.glyphs[w.i].desc)) * laid.size,
      };
      return { l, body };
    });
  }

  function ink(top: number, glide: boolean) {
    const old = drawn;
    drawn = [];
    // Measured at rest, before anything starts to glide.
    const anims = $$('.row', poster).flatMap((r) => r.getAnimations());
    const times = anims.map((a) => a.currentTime);
    anims.forEach((a) => a.finish());
    const plan = laid.pieces.flatMap((p) => bodies(p.from, p.to, laid.rows[p.row]).map((b, n) => ({ p, b, n })));
    anims.forEach((a, i) => ((a.currentTime = times[i]), a.play()));
    let wait = glide ? 180 : 120;
    for (const { p, b, n } of plan) {
      const key = [pen, p.type, p.from, p.to, p.passes ?? 1, n].join();
      const was = old.find((d) => d.key == key);
      const wrap = document.createElement('div');
      wrap.className = 'mk';
      (p.type == 'highlight' ? under : over).append(wrap);
      const y = top + laid.rows[p.row].y;
      const it: Drawn = was ?? { key, p: 0, raf: 0 };
      was?.ink?.remove();
      was?.wrap?.remove();
      it.ink = put(wrap, p.type, around(p.type, pen, p.passes ?? 1, b.body, laid.size, { cap: look.cap, x: look.x, upper: look.upper }), b.l, y);
      it.wrap = wrap;
      it.ink.seek(it.p);
      if (was?.box && glide && !still()) {
        const k = was.box.size / laid.size;
        if (k != 1 || was.box.x != b.l || was.box.y != y) glideFrom(wrap, was.box.x - b.l * k, was.box.y - y * k, k);
      }
      it.box = { x: b.l, y, size: laid.size };
      drawn.push(it);
      if (!was && arrived) {
        const ms = (p.type == 'circle' || p.type == 'box' ? 850 : 460) * (p.passes == 2 ? 1.5 : 1) + (p.to - p.from) * 120;
        run(it, ms, wait);
        wait += ms * 0.9;
      }
    }
    for (const d of old) if (!drawn.includes(d)) away(d);
  }

  function away(d: Drawn) {
    cancelAnimationFrame(d.raf);
    const out = () => (d.ink?.remove(), d.wrap?.remove());
    if (still() || !d.wrap) return out();
    d.wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(out, out);
  }

  // ── The reader's own hand ──────────────────────────────────────────────────

  /** The switch says off a moment before the ink is gone: that counts as off. */
  const wake = () => (inkOn() && $('#ink-switch').ariaChecked == 'true') || flip(true);
  const quote = (a: number, b: number) => words.slice(a, b + 1).map((w, i) => (i && w.space ? ' ' : '') + w.text).join('');

  function touch(from: number, to: number) {
    if (from > to) [from, to] = [to, from];
    wake();
    const now = marks();
    const rest = now.filter((m) => m.from > to || m.to < from);
    if (from == to && rest.length < now.length) {
      mine = rest;
      last = rest[rest.length - 1];
      say(`Mark taken off ${quote(from, to)}`);
    } else {
      last = { from, to, type: kind };
      mine = fitting([...rest, last], words.length);
      say(`${quote(from, to)}: ${kind}, ${PLAN[pen].label.toLowerCase()}`);
    }
    lay(true);
    keep();
  }

  const at = (e: PointerEvent | MouseEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#play [data-w]');
    return el ? +el.dataset.w! : -1;
  };
  let start = -1;
  let end = -1;
  const aim = (a = start, b = end) => spans.forEach((s, i) => s.classList.toggle('aim', a != b && i >= Math.min(a, b) && i <= Math.max(a, b)));
  /** What a double click puts back: its first click already marked the word. */
  let undo: { mine?: Mark[]; last?: Mark; when: number } | undefined;
  poster.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    start = end = at(e);
  });
  addEventListener('pointermove', (e) => {
    if (start < 0 || !e.isPrimary) return;
    const i = at(e);
    if (i >= 0 && i != end) (end = i), aim();
  }, { passive: true });
  addEventListener('pointerup', (e) => {
    if (start < 0 || !e.isPrimary) return;
    const [a, b] = [start, end];
    start = end = -1;
    aim();
    const now = performance.now();
    // The second tap of two on the same spot: write there instead.
    if (undo && now - undo.when < 380) {
      ({ mine, last } = undo);
      undo = undefined;
      return begin(a);
    }
    undo = a == b ? { mine, last, when: now } : undefined;
    touch(a, b);
  });
  // A swipe up or down is the page's: the browser takes it, and this lets go.
  addEventListener('pointercancel', () => ((start = end = -1), aim()));

  // Arrows walk the words, with Shift they take in more than one; Enter or Space marks.
  let anchor = -1;
  poster.addEventListener('keydown', (e) => {
    const i = spans.indexOf(e.target as HTMLElement);
    if (i < 0) return;
    const on = poster.dir == 'rtl' ? -1 : 1;
    const step = { ArrowRight: on, ArrowLeft: -on, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      const to = Math.min(spans.length - 1, Math.max(0, i + step));
      anchor = e.shiftKey ? (anchor < 0 ? i : anchor) : -1;
      spans.forEach((s, k) => (s.tabIndex = k == to ? 0 : -1));
      anchor < 0 ? aim(0, 0) : aim(anchor, to);
      spans[to].focus();
    } else if (e.key == 'Enter' || e.key == ' ') {
      e.preventDefault();
      if (e.repeat) return;
      const from = anchor < 0 ? i : anchor;
      anchor = -1;
      aim(0, 0);
      touch(from, i);
    }
  });

  // ── Writing your own ───────────────────────────────────────────────────────

  /** As big as the words can go while they are typed; the browser breaks the lines. */
  function fit() {
    const raw = typed();
    stage.lang = tongue(raw);
    stage.classList.toggle('wide-script', !LATIN.test(raw));
    own.dir = RTL.test(/[\p{L}]/u.exec(raw)?.[0] ?? '') ? 'rtl' : 'ltr';
    look = face(stage);
    const { w, h: all, edge } = room();
    // A phone's keyboard covers the lower part: the words keep to what is left.
    const v = window.visualViewport;
    const top = stage.getBoundingClientRect().top;
    const [from, to] = v ? [Math.max(0, v.offsetTop - top), v.offsetTop + v.height - top - 10] : [0, all];
    const h = Math.max(120, Math.min(all, to) - from);
    const now = cut(clean(raw) || 'Your words');
    const l = set(now, [], pen, look, w, h, edge, false);
    // Lines begun and still empty.
    const blank = raw.split('\n').filter((x) => !x.trim()).length - (raw.trim() ? 0 : 1);
    let size = blank > 0 ? (l.size * l.rows.length) / (l.rows.length + blank) : l.size;
    for (let i = 0; i < 24; i++) {
      own.style.fontSize = size + 'px';
      own.style.lineHeight = l.pitch * size + 'px';
      if (own.scrollHeight <= h + size * 0.25 && own.scrollWidth <= own.clientWidth + 1) break;
      size *= 0.96;
    }
    const tall = own.scrollHeight;
    own.style.top = from + Math.max(0, (h - tall) / 2) + 'px';
  }

  /** The poster fills the screen while it is written on: nobody types into what they cannot see. */
  const show = () => root.scrollIntoView({ behavior: 'instant', block: 'start' });
  visualViewport?.addEventListener('resize', () => {
    if (!writing) return;
    show();
    fit();
  });
  // Browsers scroll to the caret after every letter. The poster is all in view already, so it stays put.
  let letter = 0;
  own.addEventListener('beforeinput', () => (letter = performance.now()));
  addEventListener('scroll', () => writing && performance.now() - letter < 400 && show(), { passive: true });

  /** `word`: start with that one selected; otherwise all of it. */
  function begin(word = -1) {
    if (writing) return;
    writing = true;
    show();
    drawn.forEach((d) => (cancelAnimationFrame(d.raf), d.ink?.remove(), d.wrap?.remove()));
    drawn = [];
    own.textContent = text;
    own.hidden = false;
    own.contentEditable = 'plaintext-only';
    if (!own.isContentEditable) own.contentEditable = 'true';
    own.setAttribute('role', 'textbox');
    own.setAttribute('aria-multiline', 'true');
    own.setAttribute('aria-label', 'Your words. Escape when done.');
    own.spellcheck = false;
    stage.classList.add('writing');
    document.documentElement.style.scrollBehavior = 'auto';
    edit.textContent = 'Done';
    hint.textContent = 'Type away. Enter starts a new line.';
    fit();
    own.focus({ preventScroll: true });
    const node = own.firstChild!;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (word >= 0) {
      const from = words.slice(0, word).reduce((n, w) => text.indexOf(w.text, n) + w.text.length, 0);
      const a = text.indexOf(words[word].text, from);
      range.setStart(node, a);
      range.setEnd(node, a + words[word].text.length);
    }
    const s = getSelection()!;
    s.removeAllRanges();
    s.addRange(range);
  }

  function done(back = false) {
    if (!writing) return;
    writing = false;
    const next = clean(typed()) || FIRST;
    own.hidden = true;
    own.removeAttribute('contenteditable');
    own.textContent = '';
    stage.classList.remove('writing');
    document.documentElement.style.scrollBehavior = '';
    edit.textContent = 'Change the words';
    tell();
    if (next != text) {
      const was = words;
      const now = cut(next);
      // Marks stay on the words that stay. With none left, the longest word gets one.
      mine = follow(marks(), was, now);
      if (!mine.length) {
        const from = now.reduce((b, w, i) => (letters(w.text).length > letters(now[b].text).length ? i : b), 0);
        // Never struck out: that says the opposite of what they wrote.
        const type = PLAN[pen].suits;
        mine = [{ from, to: from, type: type == 'strike' ? 'underline' : type }];
      }
      if (next == FIRST) mine = undefined;
      text = next;
      last = marks()[0];
    }
    build();
    lay();
    keep();
    if (back) edit.focus({ preventScroll: true });
  }

  /** What is in the field, whichever way this browser keeps its line breaks. */
  function typed(from: Node = own): string {
    return Array.from(from.childNodes).map((n, i) =>
      n.nodeName == 'BR' ? (n.nextSibling ? '\n' : '') : n.nodeType == 3 ? (n as Text).data : (i ? '\n' : '') + typed(n)).join('');
  }
  const insert = (s: string) => document.execCommand('insertText', false, s);
  const left = () => {
    const s = getSelection();
    return MOST - letters(typed()).length + letters(s?.toString() ?? '').length;
  };
  own.addEventListener('beforeinput', (e) => {
    if (e.isComposing || !/^insert/.test(e.inputType)) return;
    if (/Paste|Drop/.test(e.inputType)) return;
    if (/LineBreak|Paragraph/.test(e.inputType)) {
      if ((typed()).split('\n').length >= 5) e.preventDefault();
    } else if (letters(e.data ?? '').length > left()) e.preventDefault();
  });
  own.addEventListener('paste', (e) => {
    e.preventDefault();
    const s = crop(plain(e.clipboardData?.getData('text/plain') ?? '').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, ''), Math.max(0, left()));
    s.split('\n').forEach((l, i) => {
      if (i && typed().split('\n').length < 5) document.execCommand('insertLineBreak');
      else if (i) insert(' ');
      if (l) insert(l);
    });
  });
  own.addEventListener('drop', (e) => e.preventDefault());
  own.addEventListener('input', () => {
    // Some browsers leave a break behind in an emptied field.
    if (!own.textContent) own.replaceChildren();
    fit();
  });
  own.addEventListener('keydown', (e) => {
    if (e.key == 'Escape' && !e.isComposing) e.preventDefault(), done(true);
  });
  own.addEventListener('blur', () => setTimeout(() => writing && document.hasFocus() && document.activeElement != own && done()));
  edit.addEventListener('pointerdown', (e) => writing && e.preventDefault());
  edit.addEventListener('click', () => (writing ? done(true) : begin()));

  // ── The desk ───────────────────────────────────────────────────────────────

  /** Radio buttons made of buttons: one tab stop, arrows move and choose. */
  function radios(box: HTMLElement, pick: (value: string) => void) {
    box.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[role=radio]');
      if (b) pick(b.dataset.v!);
    });
    box.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = $$('[role=radio]', box);
      const v = all[(all.findIndex((b) => b.ariaChecked == 'true') + step + all.length) % all.length].dataset.v!;
      pick(v);
      $(`[data-v=${v}]`, box).focus();
    });
  }
  const check = (box: HTMLElement, v: string) =>
    $$('[role=radio]', box).forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.v == v));
      b.tabIndex = b.dataset.v == v ? 0 : -1;
    });
  function radio(v: string, label?: string) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v = v;
    b.setAttribute('role', 'radio');
    if (label) b.title = label, b.setAttribute('aria-label', label);
    else b.textContent = v;
    return b;
  }

  /** The chosen kind of mark wears itself. */
  const badge: Drawn = { key: '', p: 0, raf: 0 };
  function setKind(k: Kind, draw = true) {
    kind = k;
    const list = pen == 'highlighter' ? (['highlight', ...KINDS.slice(0, 4)] as Kind[]) : KINDS.slice(0, 4);
    if (kinds.children.length != list.length) kinds.replaceChildren(...list.map((t) => radio(t)));
    check(kinds, k);
    badge.ink?.remove();
    badge.wrap?.remove();
    const b = $(`[data-v=${k}]`, kinds);
    const cs = getComputedStyle(b);
    const size = parseFloat(cs.fontSize);
    const range = document.createRange();
    range.selectNodeContents(b.firstChild!);
    const [r, o] = [range.getBoundingClientRect(), b.getBoundingClientRect()];
    const word: Body = { w: r.width, asc: size * 0.74, desc: /[gpq]/.test(k) ? size * 0.2 : 0 };
    badge.wrap = document.createElement('span');
    badge.wrap.setAttribute('aria-hidden', 'true');
    if (k == 'highlight') badge.wrap.style.cssText = 'position:absolute;inset:0;z-index:-1';
    b.append(badge.wrap);
    badge.ink = put(badge.wrap, k, around(k, pen, 1, word, size, { cap: 0.7, x: 0.5, upper: false }), r.left - o.left, r.top - o.top + r.height / 2 + size * 0.34);
    if (draw) run(badge, 380);
    else badge.ink.seek((badge.p = 1));
  }

  /** The pen in the hand: the same drawing, tilted, its point on the pointer. */
  function cursor() {
    const [x, y] = PLAN[pen].tip;
    const inner = ART[pen].replace(/^<svg[^>]*>|<\/svg>$/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><g transform="translate(6 6) rotate(-38) scale(.3) translate(${-x} ${-y})">${inner}</g></svg>`;
    poster.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 6 6, pointer`;
  }

  function dress(next: Name, draw = true) {
    pen = next;
    root.dataset.pen = pen;
    check(tools, pen);
    cursor();
    setKind(PLAN[pen].suits, draw);
  }

  let turn = 0;
  async function setPen(next: Name) {
    done();
    wake();
    if (next == pen) return;
    const mineNow = ++turn;
    await fonts(PLAN[next].font);
    if (mineNow != turn) return;
    // Your own marks stay, gone over with the new pen.
    if (mine && next != 'highlighter') mine = mine.map((m) => (m.type == 'highlight' ? { ...m, type: 'underline' as Kind } : m));
    dress(next);
    last = marks()[0];
    lay();
    keep();
    say(PLAN[pen].label);
  }

  function code() {
    const el = $('#play-code');
    copy.hidden = !last;
    if (!last) return void (el.textContent = 'Mark a word to see its code.');
    const id = quote(last.from, last.to).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    const name = !id ? 'word' : /^\p{N}/u.test(id) ? 'word-' + id : id;
    const extra = last.passes ? `, passes: ${last.passes}` : '';
    el.textContent =
      last.type == 'highlight' ? `highlight('#${name}', { color: '#e2fb12' })`
      : pen == 'highlighter' ? `${last.type}('#${name}', { pen: 'marker', color: '#e2fb12' })`
      : `${last.type}('#${name}', { pen: '${pen}'${extra} })`;
  }

  // ── The link, and the picture ──────────────────────────────────────────────

  const state = (): State => ({ pen, text, marks: mine ?? (text == FIRST ? undefined : marks()) });
  const address = () => location.href.split('#')[0] + write(state());
  /** Put the poster in the address bar. */
  function keep() {
    link.dataset.copy = address();
    try {
      history.replaceState(history.state, '', write(state()));
    } catch {
      // Too many changes in a row for this browser: the next one will do.
    }
  }
  function take(s: State) {
    ({ pen, text } = s);
    mine = s.marks;
    last = marks()[0];
    build();
    dress(pen, false);
  }
  addEventListener('hashchange', async () => {
    const s = read(location.hash);
    if (!s) return;
    done();
    await fonts(PLAN[s.pen].font);
    take(s);
    lay();
    link.dataset.copy = address();
    root.scrollIntoView({ behavior: 'instant' });
  });

  // Compared with the screen in Chromium and WebKit only, so Firefox does without.
  save.hidden = 'mozInnerScreenX' in window;
  save.addEventListener('click', async () => {
    done();
    wake();
    // Finished, whatever was still being drawn.
    drawn.forEach((d) => (cancelAnimationFrame(d.raf), d.ink?.seek((d.p = 1))));
    stage.getAnimations({ subtree: true }).forEach((a) => a.finish());
    save.textContent = 'Saving';
    try {
      const c = await picture({
        section: root, stage, face: look, size: laid.size, line: 'human-ink-ui.vercel.app',
        words: laid.rows.flatMap((r, i) => {
          // The baseline as the browser rounded it: where an empty box stands on the line.
          const foot = document.createElement('span');
          foot.style.cssText = 'display:inline-block;width:0;height:0';
          $$('.row', poster)[i].append(foot);
          const y = foot.getBoundingClientRect().bottom;
          foot.remove();
          return spans.slice(r.from, r.to + 1).map((s, k) => ({ text: shown(look, words[r.from + k].text), x: s.getBoundingClientRect().left, y }));
        }),
      });
      await file(c, `${text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'poster'}.png`);
      save.textContent = 'Saved';
    } catch (e) {
      console.error(e);
      save.textContent = 'Not saved';
    }
    setTimeout(() => (save.textContent = 'Save image'), 1600);
  });

  $('#play-clear').addEventListener('click', () => {
    done();
    mine = [];
    last = undefined;
    lay(true);
    keep();
    say('All marks cleared');
  });

  const tell = () => (hint.textContent = inkOn() ? HINT : 'The ink is off. Pick a pen to turn it on.');
  onInk(() => writing || tell());

  // ── Begin ──────────────────────────────────────────────────────────────────

  tools.replaceChildren(...NAMES.map((n) => {
    const b = radio(n, PLAN[n].label);
    // Our own drawings, not anybody's text.
    b.innerHTML = ART[n];
    return b;
  }));
  radios(tools, (v) => void setPen(v as Name));
  radios(kinds, (v) => (wake(), setKind(v as Kind)));

  const shared = read(location.hash);
  if (shared) root.scrollIntoView({ behavior: 'instant' });
  await fonts(PLAN[shared?.pen ?? pen].font, '700 30px "Hanken Grotesk Variable"');
  take(shared ?? { pen, text });
  lay();
  tell();
  link.dataset.copy = address();
  if (shared) root.scrollIntoView({ behavior: 'instant' });
  // The other pens' type, so that picking one is instant.
  void fonts(...NAMES.map((n) => PLAN[n].font));

  const arrive = () => {
    arrived = true;
    let wait = 150;
    drawn.forEach((d) => (run(d, 850, wait), (wait += 700)));
  };
  if (still()) {
    arrived = true;
    drawn.forEach((d) => d.ink?.seek((d.p = 1)));
  } else seen(root, arrive);

  let size = [stage.clientWidth, stage.clientHeight].join();
  new ResizeObserver(() => {
    if (size == (size = [stage.clientWidth, stage.clientHeight].join())) return;
    if (writing) return fit();
    lay();
    setKind(kind, false);
  }).observe(stage);
}
