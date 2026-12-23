import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as h from '../src/index';
import { drawn, inks, layout, motion, page, place, wait } from './dom';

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
