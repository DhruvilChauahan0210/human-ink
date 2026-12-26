import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as lib from '../src/index';
import { drawn, inks, layout, motion, page, place, wait } from './dom';

/** The library, keeping what it makes: a mark left alive would run its timers after the page is gone. */
const made: lib.Ink[] = [];
const h = new Proxy({ ...lib }, {
  get(t, k) {
    const f = Reflect.get(t, k);
    if (typeof f != 'function') return f;
    return (...a: unknown[]) => {
      const out = f(...a);
      made.push(...[out].flat().filter((i) => i?.remove));
      return out;
    };
  },
});

let $: ReturnType<typeof page>;
const M = { draw: 'manual' } as const;
const HTML = '<main><p>It is <b id="a">$12</b> a month, <i id="b" style="color: red">really</i></p></main>';

beforeEach(() => {
  motion.reduced = false;
  layout();
  $ = page(HTML);
  place($('#a'), 400, 100, 60, 24);
  place($('#b'), 400, 300, 60, 24);
});
afterEach(() => {
  made.splice(0).forEach((i) => i.remove());
  h.setInk(true, 0);
  vi.restoreAllMocks();
});

describe('marks', () => {
  test.each(['circle', 'underline', 'highlight', 'box', 'bracket', 'strike', 'cross', 'strike-through', 'crossed-off'] as const)('%s draws, is hidden from readers and clicks, and cleans up', async (type) => {
    const ink = h.mark('#a', type, M);
    expect(inks()).toHaveLength(1);
    expect(inks()[0].getAttribute('aria-hidden')).toBe('true');
    expect((inks()[0] as SVGElement).style.pointerEvents).toBe('none');
    expect(drawn()).toBe(0);
    ink.seek(1);
    expect(drawn()).toBeGreaterThan(0);
    ink.remove();
    await wait(40);
    expect(document.body.innerHTML).toBe(HTML);
    ink.replay();
    ink.remove();
    await wait(40);
    expect(document.body.innerHTML).toBe(HTML);
  });

  test('two marks on one element keep to their own ink', () => {
    const [a, b] = [h.circle('#a', M), h.underline('#a', { ...M, color: 'blue' })];
    a.seek(1);
    expect(drawn()).toBe(1);
    b.seek(1);
    a.remove();
    expect(inks()).toHaveLength(1);
    expect(inks()[0].querySelector('path')!.style.fill).toBe('blue');
    b.remove();
    expect(document.body.innerHTML).toBe(HTML);
  });

  test('two highlights share the borrowed position, and give it back once', () => {
    const [a, b] = [h.highlight('#a', M), h.highlight('#a', M)];
    a.remove();
    expect($('#a').style.position).toBe('relative');
    b.remove();
    expect(document.body.innerHTML).toBe(HTML);
  });

  test('a highlight multiplies on a light page and not on a dark one', () => {
    $('#a').style.color = 'rgb(250, 250, 250)';
    h.highlight('#a', M);
    h.highlight('#b', M);
    expect(inks().map((s) => s.querySelector('path')!.style.mixBlendMode)).toEqual(['normal', 'multiply']);
  });

  test('a missing or hidden element is fine', () => {
    expect(() => h.circle('#nope').remove()).not.toThrow();
    expect(() => h.arrow('#a', null).seek(1)).not.toThrow();
    place($('#a'), 0, 0, 0, 0);
    h.circle('#a', M).seek(1);
    h.note('#a', 'hello', M).seek(1);
    expect(drawn()).toBe(0);
    expect($('.human-ink-note').style.visibility).toBe('hidden');
  });
});

describe('drawing', () => {
  test('on the first screen it draws by itself; below, it waits', async () => {
    place($('#b'), 400, 3000, 60, 24);
    h.circle('#a', { duration: 30 });
    h.circle('#b', { duration: 30 });
    await wait(120);
    expect(drawn($('#a').parentElement!)).toBe(1);
  });

  test('less motion: finished at once, but a manual mark still starts at nothing', () => {
    motion.reduced = true;
    place($('#b'), 400, 3000, 60, 24);
    h.circle('#b');
    expect(drawn()).toBe(1);
    const m = h.circle('#a', M);
    expect(drawn()).toBe(1);
    const whole = () => $('#a').nextElementSibling!.querySelector('path')!.getAttribute('d');
    m.seek(0.1);
    const some = whole();
    expect(some).toBeTruthy();
    m.seek(1);
    expect(whole()).toBe(some);
    m.seek(0);
    expect(drawn()).toBe(1);
  });

  test('setInk takes it off and brings it back, for marks made meanwhile too', () => {
    const a = h.circle('#a', M);
    a.seek(1);
    h.setInk(false, 0);
    expect(h.isInkOn()).toBe(false);
    expect(drawn()).toBe(0);
    h.circle('#b', M).seek(1);
    a.seek(0.8);
    expect(drawn()).toBe(0);
    h.setInk(true, 0);
    expect(drawn()).toBe(2);
  });

  test('switched off half way through a run, it ends off; on again, it is whole', async () => {
    const a = h.circle('#a', { duration: 60 });
    await wait(20);
    h.setInk(false, 10);
    await wait(120);
    expect(drawn()).toBe(0);
    h.setInk(true, 10);
    await wait(60);
    const d = () => document.querySelector('svg.human-ink path')!.getAttribute('d');
    const now = d();
    a.seek(1);
    expect(now).toBe(d());
  });

  test('it is whole on paper', () => {
    h.circle('#a', M);
    dispatchEvent(new Event('beforeprint'));
    expect(drawn()).toBe(1);
    dispatchEvent(new Event('afterprint'));
    expect(drawn()).toBe(0);
  });

  test('it follows its element, drawn as far as it was', async () => {
    h.circle('#a', M).seek(1);
    const d = () => document.querySelector('svg.human-ink path')!.getAttribute('d')!;
    const was = d();
    place($('#a'), 400, 160, 60, 24);
    dispatchEvent(new Event('resize'));
    await wait(40);
    expect(d()).not.toBe(was);
    expect(d()).toBeTruthy();
  });
});

describe('onDone', () => {
  test('once, when it is drawn to the end, and not again', async () => {
    const onDone = vi.fn();
    const a = h.circle('#a', { duration: 30, onDone });
    expect(onDone).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    a.replay();
    await wait(120);
    a.seek(0);
    a.seek(1);
    await wait(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    a.remove();
  });

  test('for a whole note, an arrow and writing too', async () => {
    const onDone = vi.fn();
    const all = [h.note('#a', 'one\ntwo', { ...M, onDone }), h.arrow('#a', '#b', { ...M, onDone }), h.write('#b', { ...M, onDone })];
    all.forEach((i) => i.seek(0.99));
    await wait(0);
    expect(onDone).not.toHaveBeenCalled();
    all.forEach((i) => i.seek(1));
    await wait(0);
    expect(onDone).toHaveBeenCalledTimes(3);
    all.forEach((i) => i.remove());
  });

  test('not when it is removed, printed, hidden or switched off', async () => {
    const onDone = vi.fn();
    h.circle('#a', { duration: 30, onDone }).remove();
    const b = h.circle('#b', { ...M, onDone });
    dispatchEvent(new Event('beforeprint'));
    dispatchEvent(new Event('afterprint'));
    h.setInk(false, 0);
    b.seek(1);
    b.hide();
    h.setInk(true, 0);
    await wait(80);
    expect(onDone).not.toHaveBeenCalled();
    b.show();
    await wait(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    b.remove();
  });

  test('with less motion at once, but after the mark has been handed over', async () => {
    motion.reduced = true;
    place($('#a'), 400, 3000, 60, 24);
    const a: lib.Ink = h.circle('#a', { onDone: () => a.remove() });
    expect(inks()).toHaveLength(1);
    await Promise.resolve();
    expect(inks()).toHaveLength(0);
  });

  test('several marks each say it once; one that is replaced before its end says nothing', async () => {
    const said: string[] = [];
    const say = (s: string) => ({ duration: 30, onDone: () => void said.push(s) });
    h.circle('#a', say('replaced')).remove();
    h.circle('#a', say('circle'));
    h.underline('#a', say('underline'));
    h.arrow('#a', '#b', say('arrow'));
    motion.reduced = true;
    h.box('#b', say('replaced')).remove();
    h.box('#b', say('box'));
    await wait(0);
    motion.reduced = false;
    await vi.waitFor(() => expect(said).toHaveLength(4));
    await wait(60);
    expect(said.sort()).toEqual(['arrow', 'box', 'circle', 'underline']);
  });

  test('data-ink says it with one event, when mark and note are both there', async () => {
    $ = page('<p><b id="x" data-ink="circle" data-ink-note="really">$20</b> <i data-ink="nonsense">x</i></p>');
    place($('#x'), 400, 100, 60, 24);
    const heard = vi.fn();
    $('p').addEventListener('ink-done', (e) => heard((e.target as Element).id));
    const [mark, note] = h.inkAll();
    mark.seek(1);
    await wait(0);
    expect(heard).not.toHaveBeenCalled();
    note.seek(1);
    await wait(0);
    expect(heard.mock.calls).toEqual([['x']]);
    [mark, note].forEach((i) => i.remove());
  });
});

describe('arrow and note', () => {
  test('an arrow is a shaft and two flicks, and goes away', () => {
    const a = h.arrow('#a', '#b', M);
    a.seek(1);
    expect(drawn()).toBe(3);
    a.remove();
    expect(document.body.innerHTML).toBe(HTML);
  });

  test('a note is read out, unless it is decoration', () => {
    const a = h.note('#a', 'no monthly fee', M);
    const n = $('.human-ink-note');
    expect(n.textContent).toBe('no monthly fee');
    expect(n.getAttribute('role')).toBe('note');
    expect(n.style.pointerEvents).toBe('none');
    a.remove();
    const b = h.note('#a', 'swirl', { ...M, decorative: true });
    expect($('.human-ink-note').getAttribute('aria-hidden')).toBe('true');
    expect($('.human-ink-note').getAttribute('role')).toBeNull();
    b.remove();
    expect(document.body.innerHTML).toBe(HTML);
  });

  test('it moves to another side when there is no room', () => {
    const side = (x: number, y = 300) => {
      place($('#a'), x, y, 60, 24);
      const n = h.note('#a', 'hm', M);
      const s = $('.human-ink-note').dataset.side;
      n.remove();
      return s;
    };
    expect(side(400)).toBe('right');
    expect(side(900)).toBe('left');
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
    expect(side(400)).toBe('bottom');
    vi.restoreAllMocks();
  });

  test('its size follows the target, between 26 and 44', () => {
    const size = (px: number, o = {}) => {
      $('#a').style.fontSize = px + 'px';
      const n = h.note('#a', 'hm', { ...M, ...o });
      const s = $('.human-ink-note').style.fontSize;
      n.remove();
      return s;
    };
    expect([size(16), size(90), size(200), size(16, { size: 50 })]).toEqual(['26px', '36px', '44px', '50px']);
  });

  test('beside a word in a heading or a link it stays out of the name', () => {
    $ = page('<section><h1>For <a href="/"><b id="x">people</b></a></h1></section>');
    place($('#x'), 10, 10, 50, 20);
    h.note('#x', 'like you', M);
    expect($('h1').textContent).toBe('For people');
    expect($('section').textContent).toContain('like you');
  });

  test('write gives the element its own content back', () => {
    $ = page('<p id="w" style="color: red">Back in<br>five <em>minutes</em></p>');
    const was = document.body.innerHTML;
    const w = h.write('#w', { ...M, size: 30 });
    expect($('#w').textContent!.split('\n')).toEqual(['Back in', 'five minutes']);
    expect($('#w span').style.clipPath).toContain('inset');
    w.seek(1);
    expect(Array.from(document.querySelectorAll<HTMLElement>('#w span')).map((s) => s.style.clipPath)).toEqual(['', '']);
    w.remove();
    expect(document.body.innerHTML).toBe(was);
  });
});

test('inkAll reads the attributes, once', () => {
  $ = page('<p><b id="x" data-ink="strike" data-ink-note="gone" data-ink-side="left" data-ink-size="40" data-ink-color="blue">$20</b> <i data-ink="nonsense">x</i></p>');
  place($('#x'), 400, 100, 60, 24);
  const all = h.inkAll();
  expect(all).toHaveLength(2);
  expect($('.human-ink-note').dataset.side).toBe('left');
  expect($('.human-ink-note').style.fontSize).toBe('40px');
  expect($('.human-ink-note').style.color).toBe('blue');
  expect(h.inkAll()).toEqual([]);
  expect(inks()).toHaveLength(2);
  all.forEach((i) => i.remove());
  expect(inks()).toHaveLength(0);
});
