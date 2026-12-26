import type { Page } from '@playwright/test';
import { boxOf, bringTo, expect, frames, inkBox, inkIn, test } from './test';

const open = async (page: Page) => {
  await page.goto('/marks.html');
  await page.waitForSelector('html[data-ready]');
};

/** Is what is painted now the whole mark? Compares it with the same mark after seek(1). */
const finished = async (page: Page) => {
  const now = await inkIn(page);
  await page.evaluate(() => Object.values(window.ink).forEach((i) => i.seek(1)));
  const whole = await inkIn(page);
  expect(whole).toBeGreaterThan(50);
  expect(now / whole).toBeCloseTo(1, 2);
};

test.describe('drawing', () => {
  test('a mark below the fold follows the scroll and stays', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.circle('#price')));
    await page.waitForTimeout(300);
    expect(await inkIn(page)).toBe(0);
    await bringTo(page, '#price', 0.72);
    const partly = await inkIn(page);
    await bringTo(page, '#price', 0.3);
    const whole = await inkIn(page);
    expect(partly).toBeGreaterThan(whole * 0.1);
    expect(partly).toBeLessThan(whole * 0.9);
    await page.evaluate(() => scrollTo(0, 0));
    await frames(page, 4);
    expect(await inkIn(page)).toBeCloseTo(whole, 0);
    await finished(page);
  });

  test('once: false takes it back', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.underline('#price', { once: false })));
    await bringTo(page, '#price', 0.3);
    expect(await inkIn(page)).toBeGreaterThan(50);
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(() => inkIn(page)).toBe(0);
  });

  test('a mark on the first screen draws itself', async ({ page }) => {
    await open(page);
    const start = await page.evaluate(() => {
      window.ink.a = window.hi.circle('#first', { duration: 400 });
      return document.querySelectorAll('svg.human-ink path[d]:not([d=""])').length;
    });
    expect(start).toBe(0);
    await expect.poll(() => inkIn(page)).toBeGreaterThan(50);
    await page.waitForTimeout(600);
    await finished(page);
  });

  for (const how of ['End key', 'scrollTo'] as const) {
    test(`a jump to the bottom finishes everything (${how})`, async ({ page }) => {
      await open(page);
      await page.evaluate(() => {
        const { circle, highlight, arrow, note } = window.hi;
        Object.assign(window.ink, {
          a: circle('#price'), b: arrow('#from', '#to'), c: note('#buy', 'go on'), d: highlight('#buy'), e: circle('#foot'),
        });
      });
      if (how == 'End key') await page.keyboard.press('End');
      else await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(() => page.evaluate(() => Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1)).toBe(true);
      await page.waitForTimeout(300);
      await expect(page.locator('.human-ink-note span')).toHaveCSS('clip-path', 'none');
      await finished(page);
    });
  }

  test('a mark at the very foot of the page finishes', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.circle('#foot')));
    expect(await inkIn(page)).toBe(0);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    await finished(page);
  });

  test('draw: view also works at the very foot of the page', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.circle('#foot', { draw: 'view', duration: 100 })));
    expect(await inkIn(page)).toBe(0);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    await finished(page);
  });

  test('a mark at the foot still finishes when the page gets shorter', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('main')!.style.paddingBottom = '700px';
      window.ink.a = window.hi.circle('#foot');
      document.querySelector<HTMLElement>('main')!.style.paddingBottom = '0';
    });
    await frames(page);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    await finished(page);
  });
});

test.describe('staying beside the target', () => {
  /** The circle rings the price, the arrow ends at #to, the note's arrow and words sit by the button. */
  const check = async (page: Page) => {
    const near = (a: number, b: number, by: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} vs ${b}`).toBeLessThanOrEqual(by);
    const [price, ring] = [await boxOf(page, '#price'), await inkBox(page, '#price + svg')];
    near(ring.x + ring.w / 2, price.x + price.w / 2, 10, 'circle centre x');
    near(ring.y + ring.h / 2, price.y + price.h / 2, 10, 'circle centre y');
    expect(ring.w).toBeGreaterThan(price.w * 0.95);
    expect(ring.w).toBeLessThan(price.w + 60);

    const [from, to, arrow] = [await boxOf(page, '#from'), await boxOf(page, '#to'), await inkBox(page, '.row > svg')];
    near(arrow.x, from.x + from.w, 30, 'arrow start x');
    near(arrow.x + arrow.w, to.x, 30, 'arrow end x');
    expect(arrow.y).toBeLessThan(to.y + to.h + 30);
    expect(arrow.y + arrow.h).toBeGreaterThan(to.y - 30);

    const [buy, words] = [await boxOf(page, '#buy'), await boxOf(page, '.human-ink-note')];
    const apart = Math.hypot(
      Math.max(0, words.x - buy.x - buy.w, buy.x - words.x - words.w),
      Math.max(0, words.y - buy.y - buy.h, buy.y - words.y - words.h),
    );
    expect(apart, 'note to button').toBeGreaterThan(20);
    expect(apart, 'note to button').toBeLessThan(100);
    expect(words.x).toBeGreaterThanOrEqual(0);
    expect(words.x + words.w).toBeLessThanOrEqual(page.viewportSize()!.width);
  };
  const inkUp = (page: Page) =>
    page.evaluate(() => {
      const { circle, arrow, note } = window.hi;
      Object.assign(window.ink, { a: circle('#price'), b: arrow('#from', '#to'), c: note('#buy', 'one click', { side: 'right' }) });
      Object.values(window.ink).forEach((i) => i.seek(1));
    });

  test('resizing from 1200 to 390 and back', async ({ page }) => {
    await open(page);
    await inkUp(page);
    await check(page);
    for (const width of [390, 1200]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(250);
      await check(page);
    }
  });

  test('content put in above', async ({ page }) => {
    await open(page);
    await inkUp(page);
    await page.evaluate(() => (document.querySelector<HTMLElement>('#spacer')!.style.height = '333px'));
    await page.waitForTimeout(250);
    await check(page);
    // Inside the marked paragraph too: the price moves sideways and maybe down a line.
    await page.evaluate(() => document.querySelector('#price')!.before('quite a few more words than it had before, all of them '));
    await page.waitForTimeout(250);
    await check(page);
  });
});

test.describe('less motion', () => {
  test('marks are finished with no scroll', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await page.evaluate(() => {
      Object.assign(window.ink, { a: window.hi.circle('#first'), b: window.hi.circle('#price'), c: window.hi.note('#buy', 'hello') });
    });
    await frames(page);
    await expect(page.locator('.human-ink-note span')).toHaveCSS('clip-path', 'none');
    await finished(page);
  });

  test('turning it on in the middle of a page finishes them', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.circle('#price')));
    await bringTo(page, '#price', 0.72);
    const partly = await inkIn(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => inkIn(page)).toBeGreaterThan(partly * 1.1);
    await finished(page);
  });
});

test('setInk(false) hides everything and setInk(true) brings it back', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const { circle, highlight, arrow, note } = window.hi;
    Object.assign(window.ink, { a: circle('#first'), b: highlight('#price'), c: arrow('#from', '#to'), d: note('#buy', 'hello') });
    Object.values(window.ink).forEach((i) => i.seek(1));
  });
  const whole = await inkIn(page);
  await page.evaluate(() => window.hi.setInk(false));
  await expect.poll(() => inkIn(page)).toBe(0);
  expect(await page.evaluate(() => window.hi.isInkOn())).toBe(false);
  await expect(page.locator('.human-ink-note span')).toHaveCSS('clip-path', 'inset(0px 100% 0px 0px)');
  await page.evaluate(() => window.hi.setInk(true, 0));
  expect(await inkIn(page)).toBeCloseTo(whole, 0);
  await expect(page.locator('.human-ink-note span')).toHaveCSS('clip-path', 'none');
});

test('clicks go through marks and notes to the button beneath', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const { box, highlight, cross, note } = window.hi;
    Object.assign(window.ink, {
      a: box('#buy', { padding: 0 }), b: cross('#buy'), c: highlight('#buy'),
      // Pulled back over the button on purpose.
      d: note('#buy', 'on top of it', { side: 'right', distance: -90 }),
    });
    Object.values(window.ink).forEach((i) => i.seek(1));
    document.querySelector('#buy')!.addEventListener('click', () => (document.title = String(+(document.title || 0) + 1 || 1)));
    document.querySelector('#buy')!.scrollIntoView({ block: 'center' });
  });
  await frames(page);
  const buy = await boxOf(page, '#buy');
  const words = await boxOf(page, '.human-ink-note');
  expect(words.x, 'the note is over the button').toBeLessThan(buy.x + buy.w);
  // The middle, a corner under the box's line, and a spot under the note's words.
  await page.mouse.click(buy.x + buy.w / 2, buy.y + buy.h / 2);
  await page.mouse.click(buy.x + 2, buy.y + 2);
  await page.mouse.click((Math.max(words.x, buy.x) + buy.x + buy.w) / 2, buy.y + buy.h / 2);
  await expect(page).toHaveTitle('3');
});

test('ink is hidden from screen readers, notes are read', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const { circle, highlight, arrow, note } = window.hi;
    circle('#first'); highlight('#price'); arrow('#from', '#to');
    note('#buy', 'no monthly fee');
    note('#price', 'just a doodle', { decorative: true });
  });
  const svgs = page.locator('main svg');
  expect(await svgs.count()).toBeGreaterThanOrEqual(5);
  expect(await svgs.evaluateAll((all) => all.every((s) => s.getAttribute('aria-hidden') == 'true'))).toBe(true);
  // By role, so through the accessibility tree; undrawn as it still is.
  await expect(page.getByRole('note')).toHaveCount(1);
  await expect(page.getByRole('note')).toHaveText('no monthly fee');
});

test('remove() leaves the DOM as it was', async ({ page }) => {
  await open(page);
  const left = await page.evaluate(async () => {
    const h = window.hi;
    // An empty style attribute left behind changes nothing.
    const html = () => document.body.innerHTML.replaceAll(' style=""', '');
    const make: Record<string, () => { remove(): void }> = {
      circle: () => h.circle('#price'),
      underline: () => h.underline('#price'),
      highlight: () => h.highlight('#price'),
      strike: () => h.strike('#price'),
      bracket: () => h.bracket('#price'),
      'first screen': () => h.circle('#first'),
      arrow: () => h.arrow('#from', '#to'),
      note: () => h.note('#buy', 'hello\nthere'),
      write: () => h.write('#from'),
    };
    const out: Record<string, [string, string]> = {};
    for (const [name, fn] of Object.entries(make)) {
      const before = html();
      const ink = fn();
      if (html() == before) out[name] = ['nothing was added', ''];
      await new Promise((r) => setTimeout(r, 60));
      ink.remove();
      await new Promise((r) => setTimeout(r, 60));
      const after = html();
      if (after != before) {
        let i = 0;
        while (before[i] == after[i]) i++;
        out[name] = [before.slice(Math.max(0, i - 30), i + 60), after.slice(Math.max(0, i - 30), i + 60)];
      }
    }
    return out;
  });
  expect(left).toEqual({});
});

test.describe('inside a scrolling panel', () => {
  test('that is not positioned: ink scrolls along, and the panel is given back', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      document.body.innerHTML = '<div id="panel" style="height:300px;overflow:auto"><p style="font:32px sans-serif;margin:120px 40px 900px">It is <span id="deep">$12</span> <b id="b">now</b></p></div>';
      const { circle, note, arrow } = window.hi;
      Object.assign(window.ink, { a: circle('#deep'), b: note('#b', 'hm'), c: arrow('#deep', '#b') });
      Object.values(window.ink).forEach((i) => i.seek(1));
    });
    const off = async () => (await inkBox(page, '#deep + svg')).y - (await boxOf(page, '#deep')).y;
    const words = async () => (await boxOf(page, '.human-ink-note')).y - (await boxOf(page, '#b')).y;
    const [was, wasWords] = [await off(), await words()];
    await page.evaluate(() => (document.querySelector('#panel')!.scrollTop = 80));
    await frames(page);
    expect(await off()).toBeCloseTo(was, 0);
    expect(await words()).toBeCloseTo(wasWords, 0);
    expect(await page.evaluate(() => (Object.values(window.ink).forEach((i) => i.remove()), document.querySelector<HTMLElement>('#panel')!.style.position))).toBe('');
  });

  test('it stays held while any ink is left in it, and one with nothing to scroll is not touched', async ({ page }) => {
    await open(page);
    const position = (id: string) => page.evaluate((s) => document.querySelector<HTMLElement>(s)!.style.position, id);
    await page.evaluate(() => {
      document.body.innerHTML =
        '<div id="panel" style="height:300px;overflow:auto"><p style="font:32px sans-serif;margin:120px 40px 900px">It is <span id="deep">$12</span> <b id="b">now</b></p></div>' +
        '<div id="still" style="overflow:auto"><p>All of <span id="fits">this</span> fits</p></div>';
      const { circle } = window.hi;
      Object.assign(window.ink, { a: circle('#deep'), b: circle('#b'), c: circle('#fits') });
      Object.values(window.ink).forEach((i) => i.seek(1));
      window.ink.a.remove();
    });
    expect(await position('#still')).toBe('');
    expect(await position('#panel')).toBe('relative');
    const off = async () => (await inkBox(page, '#b + svg')).y - (await boxOf(page, '#b')).y;
    const was = await off();
    await page.evaluate(() => (document.querySelector('#panel')!.scrollTop = 80));
    await frames(page);
    expect(await off()).toBeCloseTo(was, 0);
    // What the page sets in the meantime is the page's.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('#panel')!.style.position = 'fixed';
      window.ink.b.remove();
    });
    expect(await position('#panel')).toBe('fixed');
  });

  for (const pageScrolls of [false, true]) {
    test(pageScrolls ? 'the page scrolls too' : 'the page itself does not scroll', async ({ page }) => {
      await open(page);
      await page.evaluate((tall) => {
        document.body.innerHTML = `<div id="panel" style="height:500px;overflow:auto;position:relative"><div style="height:1600px"></div><p style="font:32px sans-serif"><span id="deep">$12</span></p><div style="height:900px"></div></div>${tall ? '<div style="height:3000px"></div>' : ''}`;
        document.body.style.margin = '0';
        window.ink.a = window.hi.circle('#deep');
      }, pageScrolls);
      await page.waitForTimeout(300);
      expect(await inkIn(page)).toBe(0);
      await page.evaluate(() => {
        const panel = document.querySelector('#panel')!;
        panel.scrollTop = 1560;
      });
      await page.waitForTimeout(1500);
      await finished(page);
    });
  }
});

/** What the users of Rough Notation asked for, and what /rough-notation says works here. */
test.describe('asked for elsewhere', () => {
  const near = (a: number, b: number, by: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} vs ${b}`).toBeLessThanOrEqual(by);

  test('onDone: by itself, by the scroll, and as an event', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const said: string[] = ((window as unknown as { said: string[] }).said = []);
      const { circle, note } = window.hi;
      circle('#first', { duration: 200, onDone: () => said.push('first') });
      note('#price', 'hello', { onDone: () => said.push('note') });
      document.querySelector<HTMLElement>('#buy')!.dataset.ink = 'box';
      document.addEventListener('ink-done', (e) => said.push('event ' + (e.target as Element).id));
      window.hi.inkAll();
    });
    const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
    await expect.poll(said).toEqual(['first']);
    await bringTo(page, '#price', 0.72);
    await page.waitForTimeout(200);
    expect(await said()).toEqual(['first']);
    await bringTo(page, '#price', 0.3);
    await expect.poll(said).toEqual(['first', 'note']);
    await bringTo(page, '#buy', 0.3);
    await expect.poll(said).toEqual(['first', 'note', 'event buy']);
    await page.evaluate(() => scrollTo(0, 0));
    await bringTo(page, '#price', 0.3);
    expect(await said()).toHaveLength(3);
  });

  test('onDone can turn the text white on a black highlight', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('#first')!;
      window.hi.highlight(el, { color: '#000', duration: 100, onDone: () => (el.style.color = '#fff') });
    });
    await expect(page.locator('#first')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const { x, y, w, h } = await boxOf(page, '#first');
    const shot = (await page.screenshot({ clip: { x, y, width: w, height: h } })).toString('base64');
    const light = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!;
      c.drawImage(img, 0, 0);
      const d = c.getImageData(0, img.height * 0.4, img.width, img.height * 0.3).data;
      let [black, white] = [0, 0];
      for (let i = 0; i < d.length; i += 4) d[i] < 40 ? black++ : d[i] > 215 && white++;
      return { black: black / (d.length / 4), white: white / (d.length / 4) };
    }, shot);
    expect(light.black).toBeGreaterThan(0.3);
    expect(light.white).toBeGreaterThan(0.1);
  });

  test('delay, progress and roughness', async ({ page }) => {
    await open(page);
    await page.evaluate(() => void (window.ink.a = window.hi.underline('#first', { delay: 700, duration: 100 })));
    await page.waitForTimeout(400);
    expect(await inkIn(page)).toBe(0);
    await expect.poll(() => inkIn(page)).toBeGreaterThan(50);
    await page.waitForTimeout(200);
    const at = (p: number) => page.evaluate((q) => window.ink.a.seek(q), p).then(() => inkIn(page));
    expect((await at(0.5)) / (await at(1))).toBeCloseTo(0.5, 1);
    /** How tall an underline is: a ruler's is as thin as the pen. */
    const tall = (roughness: number) =>
      page.evaluate((r) => {
        const ink = window.hi.underline('#price', { roughness: r, seed: 4, draw: 'manual' });
        ink.seek(1);
        const h = document.querySelector('#price + svg path')!.getBoundingClientRect().height;
        ink.remove();
        return h;
      }, roughness);
    expect(await tall(3)).toBeGreaterThan((await tall(0)) * 1.3);
  });

  test('a web font that arrives late', async ({ page }) => {
    let send = () => {};
    const sent = new Promise<void>((r) => (send = r));
    await page.route('**/late.woff2', async (route) => {
      await sent;
      await route.fulfill({ path: 'node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2', contentType: 'font/woff2' });
    });
    await open(page);
    await page.evaluate(() => {
      const css = document.createElement('style');
      css.textContent = `@font-face { font-family: Late; src: url(/late.woff2); font-display: swap } h1 { font-family: Late, 'Courier New', monospace }`;
      document.head.append(css);
      const { underline, highlight, note } = window.hi;
      Object.assign(window.ink, { a: underline('#first'), b: highlight('#first'), c: note('#first', 'hm', { side: 'bottom' }) });
      Object.values(window.ink).forEach((i) => i.seek(1));
    });
    await page.waitForTimeout(200);
    const before = await boxOf(page, '#first');
    send();
    await expect.poll(async () => Math.abs((await boxOf(page, '#first')).w - before.w)).toBeGreaterThan(20);
    await page.waitForTimeout(200);
    const word = await boxOf(page, '#first');
    for (const s of ['#first + svg', 'svg:has(+ #first)']) {
      const ink = await inkBox(page, s);
      near(ink.x, word.x, 12, `${s} left`);
      near(ink.x + ink.w, word.x + word.w, 12, `${s} right`);
    }
    const words = await boxOf(page, '.human-ink-note');
    near(words.x + words.w / 2, word.x + word.w / 2, 12, 'note');
  });

  test('inside transform: scale(), also when the scale changes', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>('main')!;
      document.querySelectorAll<HTMLElement>('.gap').forEach((g) => (g.style.height = '40px'));
      main.style.cssText += ';transform-origin:0 0;margin:0;transform:scale(1.5)';
      const { circle, highlight, arrow, underline } = window.hi;
      Object.assign(window.ink, { a: circle('#price'), b: highlight('#first'), c: arrow('#from', '#to'), d: underline('#first') });
      Object.values(window.ink).forEach((i) => i.seek(1));
    });
    const check = async (k: number) => {
      const [price, ring] = [await boxOf(page, '#price'), await inkBox(page, '#price + svg')];
      near(ring.x + ring.w / 2, price.x + price.w / 2, 8 * k, 'circle x');
      near(ring.y + ring.h / 2, price.y + price.h / 2, 8 * k, 'circle y');
      expect(ring.w).toBeGreaterThan(price.w * 0.95);
      expect(ring.w).toBeLessThan(price.w + 40 * k);
      const [first, line, back] = [await boxOf(page, '#first'), await inkBox(page, '#first + svg'), await inkBox(page, 'svg:has(+ #first)')];
      for (const q of [line, back]) {
        near(q.x, first.x, 12 * k, 'line left');
        near(q.x + q.w, first.x + first.w, 12 * k, 'line right');
      }
      const [from, to, shaft] = [await boxOf(page, '#from'), await boxOf(page, '#to'), await inkBox(page, '.row > svg')];
      near(shaft.x, from.x + from.w, 25 * k, 'arrow start');
      near(shaft.x + shaft.w, to.x, 25 * k, 'arrow end');
    };
    await check(1.5);
    await page.evaluate(() => (document.querySelector<HTMLElement>('main')!.style.transform = 'scale(0.6)'));
    await page.waitForTimeout(200);
    await check(0.6);
  });

  test('a mark on wrapped lines stays on its own words', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      document.querySelector('#spacer')!.innerHTML =
        '<p style="width:260px;font:20px/1.6 Arial">Some words that come before it, <span id="wrap">then the part that is marked and runs over three lines</span> and some that come after it.</p>';
      window.ink.a = window.hi.highlight('#wrap');
      window.ink.a.seek(1);
    });
    const { lines, inks } = await page.evaluate(() => {
      const box = (r: DOMRect) => ({ x: r.left, r: r.right, y: r.top, b: r.bottom });
      return {
        lines: Array.from(document.querySelector('#wrap')!.getClientRects()).map(box),
        inks: Array.from(document.querySelectorAll('svg:has(+ #wrap) path')).map((p) => box(p.getBoundingClientRect())),
      };
    });
    expect(lines.length).toBeGreaterThan(2);
    expect(inks).toHaveLength(lines.length);
    lines.forEach((l, i) => {
      near(inks[i].x, l.x, 8, `line ${i} left`);
      near(inks[i].r, l.r, 8, `line ${i} right`);
      near((inks[i].y + inks[i].b) / 2, (l.y + l.b) / 2, 5, `line ${i} middle`);
    });
  });

  test('ink goes beneath a sticky header with a z-index of 2', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const bar = document.createElement('header');
      bar.style.cssText = 'position:sticky;top:0;height:90px;background:#fff;z-index:2';
      document.body.prepend(bar);
    });
    const top = async () => (await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 88 } })).toString('base64');
    await page.evaluate(() => scrollTo(0, document.querySelector('#price')!.getBoundingClientRect().top + scrollY - 40));
    const clean = await top();
    await page.evaluate(() => {
      const { highlight, circle, note } = window.hi;
      Object.assign(window.ink, { a: highlight('#price'), b: circle('#price'), c: note('#price', 'hello') });
      Object.values(window.ink).forEach((i) => i.seek(1));
    });
    expect(await inkIn(page)).toBeGreaterThan(50);
    expect((await top()) == clean).toBe(true);
  });

  test('content swapped in later is inked by calling inkAll again', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const main = document.querySelector('main')!;
      main.innerHTML = '<h1><span id="first" data-ink="circle">one word</span></h1>';
      window.hi.inkAll();
    });
    await expect.poll(() => inkIn(page)).toBeGreaterThan(50);
    // As Astro's router does it: a new body in the place of the old one.
    await page.evaluate(() => {
      const next = document.createElement('body');
      next.innerHTML = '<main><h1 style="padding-top:90px">The next page has <span id="first" data-ink="underline" data-ink-note="new">other words</span></h1><p id="more">x</p></main>';
      document.body.replaceWith(next);
      window.hi.inkAll();
      window.hi.inkAll();
    });
    await expect(page.locator('svg.human-ink')).toHaveCount(2);
    await expect.poll(() => inkIn(page, '#first + svg')).toBeGreaterThan(50);
    await page.waitForTimeout(1500);
    // And it follows the new page.
    await page.evaluate(() => document.querySelector('main')!.prepend(Object.assign(document.createElement('div'), { style: 'height:120px' })));
    await page.waitForTimeout(200);
    const [word, line] = [await boxOf(page, '#first'), await inkBox(page, '#first + svg')];
    near(line.x, word.x, 12, 'left');
    near(line.y, word.y + word.h * 0.85, 16, 'under the words');
  });
});

test('a highlight is a tint under light text, and changes with the theme', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.head.insertAdjacentHTML('beforeend', '<style>.dark{background:#111;color:#eee}</style>');
    window.ink.a = window.hi.highlight('#first');
    window.ink.a.seek(1);
  });
  const path = page.locator('svg:has(+ #first) path');
  await expect(path).toHaveCSS('mix-blend-mode', 'multiply');
  await expect(path).toHaveCSS('fill', 'rgb(255, 225, 77)');
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await expect(path).toHaveCSS('mix-blend-mode', 'normal');
  await expect(path).toHaveCSS('fill', 'rgba(255, 225, 77, 0.35)');
  expect(await inkIn(page)).toBeGreaterThan(50);
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await expect(path).toHaveCSS('mix-blend-mode', 'multiply');
});

test('a mark right in the body follows a change of the words before it', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.body.innerHTML = 'It is <span id="bare">free</span>';
    window.ink.a = window.hi.circle('#bare');
    window.ink.a.seek(1);
  });
  await frames(page);
  const was = await boxOf(page, '#bare');
  await page.evaluate(() => ((document.body.firstChild as Text).data = 'It is, for all of this month, '));
  await page.waitForTimeout(200);
  const [word, ring] = [await boxOf(page, '#bare'), await inkBox(page, '#bare + svg')];
  expect(word.x).toBeGreaterThan(was.x + 50);
  expect(Math.abs(ring.x + ring.w / 2 - word.x - word.w / 2)).toBeLessThan(8);
});

test('sketch on a picture draws over it, and gives its style back', async ({ page }) => {
  await open(page);
  const was = await page.evaluate(() => {
    document.querySelector('#spacer')!.innerHTML = '<p>Logo <img id="logo" alt="" width="200" height="100" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E"></p><p id="plain">x</p>';
    const html = document.querySelector('#spacer')!.innerHTML;
    window.ink.a = window.hi.sketch('#logo', 'M0 0C40 10 80 40 100 50', { viewBox: [100, 50] });
    window.ink.b = window.hi.sketch('#plain', 'M0 0C40 10 80 40 100 50');
    Object.values(window.ink).forEach((i) => i.seek(1));
    return html;
  });
  const [img, ink] = [await boxOf(page, '#logo'), await inkBox(page, '#logo + svg')];
  for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(img[k] - ink[k]), k).toBeLessThan(10);
  expect(await page.evaluate(() => (Object.values(window.ink).forEach((i) => i.remove()), document.querySelector('#spacer')!.innerHTML))).toBe(was);
});

test('on paper, narrower than the window, marks are measured again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await open(page);
  await page.evaluate(() => {
    document.querySelector('main')!.style.maxWidth = 'none';
    document.querySelector('#price')!.before('a good many words before it, so that the price is far to the right on a wide screen and on another line on paper, ');
    window.ink.a = window.hi.circle('#price');
    const w = window as unknown as { paper?: number[] };
    matchMedia('print').addEventListener('change', (e) => {
      if (!e.matches) return;
      const [t, i] = [document.querySelector('#price')!, document.querySelector('#price + svg path')!].map((n) => n.getBoundingClientRect());
      w.paper = [innerWidth, document.body.clientWidth, i.left + i.width / 2 - t.left - t.width / 2, i.top + i.height / 2 - t.top - t.height / 2];
    });
  });
  const was = await boxOf(page, '#price');
  await page.pdf({ format: 'A4' });
  const [, width, x, y] = await page.evaluate(() => (window as unknown as { paper: number[] }).paper);
  expect(width).toBeLessThan(900);
  expect(Math.abs(x)).toBeLessThan(12);
  expect(Math.abs(y)).toBeLessThan(12);
  // And back: undrawn, as far as the scroll has it.
  await frames(page);
  expect(await inkIn(page)).toBe(0);
  expect((await boxOf(page, '#price')).x).toBeCloseTo(was.x, 0);
});

/** How far the middle of the ink is from the middle of its element. */
const off = async (page: Page, el: string, ink = `${el} + svg`) => {
  const [a, b] = [await boxOf(page, el), await inkBox(page, ink)];
  return Math.hypot(b.x + b.w / 2 - a.x - a.w / 2, b.y + b.h / 2 - a.y - a.h / 2);
};

test('a panel that fills up later: ink moves with its words, and scrolls along', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="panel" style="height:300px;overflow:auto"><p style="font:32px Arial;margin:60px 40px 20px">It is <span id="deep">$12</span></p></div>';
    window.ink.a = window.hi.circle('#deep');
    window.ink.a.seek(1);
  });
  const position = () => page.evaluate(() => document.querySelector<HTMLElement>('#panel')!.style.position);
  expect(await position()).toBe('');
  const add = (where: 'prepend' | 'append', height: number) =>
    page.evaluate(([w, h]) => document.querySelector('#panel')![w as 'append'](Object.assign(document.createElement('div'), { style: `height:${h}px` })), [where, height] as const);
  await add('append', 900);
  await frames(page);
  expect(await position()).toBe('relative');
  await add('prepend', 90);
  await frames(page);
  expect(await off(page, '#deep')).toBeLessThan(6);
  await page.evaluate(() => (document.querySelector('#panel')!.scrollTop = 80));
  await frames(page);
  expect(await off(page, '#deep')).toBeLessThan(6);
  await page.evaluate(() => window.ink.a.remove());
  expect(await position()).toBe('');
});

test('a highlight round a word that is circled already leaves the circle in its place', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.querySelector('#spacer')!.innerHTML = '<p style="font:32px Arial;margin-left:200px">We say <span id="all">it is <b id="one">free</b> today</span></p>';
    window.ink.a = window.hi.circle('#one');
    window.ink.b = window.hi.highlight('#all');
    Object.values(window.ink).forEach((i) => i.seek(1));
  });
  await frames(page);
  expect(await off(page, '#one')).toBeLessThan(6);
  await page.evaluate(() => window.ink.b.remove());
  await frames(page);
  expect(await off(page, '#one')).toBeLessThan(6);
});

for (const css of ['transform:rotate(2deg)', 'transform:rotate(-8deg) scale(1.3)', 'rotate:-3deg;scale:.8', 'transform:rotate(180deg)', 'transform:scaleX(-1)'])
  test(`on a card that is turned: ${css}`, async ({ page }) => {
    await open(page);
    /** The mark in its own pixels, the same whichever way the card is turned; and how far off it is on screen. */
    const at = (style: string) =>
      page.evaluate((s) => {
        document.querySelector('#spacer')!.innerHTML = `<div style="${s};width:600px;margin:90px 0;font:30px Arial"><p>one two three four five <b id="t">eight</b> and more</p></div>`;
        const ink = window.hi.circle('#t');
        ink.seek(1);
        const { x, y, width, height } = document.querySelector<SVGPathElement>('#t + svg path')!.getBBox();
        return [x, y, width, height];
      }, style);
    const [straight, card] = [await at('position:relative'), await at(css)];
    card.forEach((n, i) => expect(Math.abs(n - straight[i]), `${card} vs ${straight}`).toBeLessThan(2));
    expect(await off(page, '#t')).toBeLessThan(8);
  });

test('on a turned card that opens from nothing', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.querySelector('#spacer')!.innerHTML = '<div style="scale:.9"><div id="card" style="transform:rotate(4deg) scale(0);transition:transform .1s;font:30px Arial"><p>it is <b id="t">free</b></p></div></div>';
    window.ink.a = window.hi.circle('#t');
    window.ink.a.seek(1);
  });
  expect(await page.locator('#t + svg').innerHTML()).not.toMatch(/NaN|Infinity/);
  await page.evaluate(() => (document.querySelector<HTMLElement>('#card')!.style.transform = 'rotate(4deg)'));
  await expect.poll(() => off(page, '#t')).toBeLessThan(6);
  expect((await inkBox(page, '#t + svg')).w).toBeGreaterThan((await boxOf(page, '#t')).w);
});

test('a picture that loads late, and what stands under it', async ({ page }) => {
  let send = () => {};
  const sent = new Promise<void>((r) => (send = r));
  await page.route('**/late.svg', async (route) => {
    await sent;
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>' });
  });
  await open(page);
  await page.evaluate(() => {
    document.querySelector('#spacer')!.innerHTML = '<p><img id="i" alt="" src="/late.svg"></p><p><img id="k" alt="" src="/late.svg"></p><p>and <b id="u">word</b></p>';
    const { circle, sketch } = window.hi;
    Object.assign(window.ink, { a: circle('#i'), b: sketch('#k', 'M0 0C40 10 80 40 100 50', { viewBox: [100, 50] }), c: circle('#u') });
    Object.values(window.ink).forEach((i) => i.seek(1));
  });
  send();
  await expect.poll(async () => (await boxOf(page, '#i')).w).toBe(300);
  await frames(page);
  const late = [await inkBox(page, '#i + svg'), await inkBox(page, '#k + svg')];
  expect(late[1].w).toBeCloseTo(300, -1);
  expect(await off(page, '#u')).toBeLessThan(6);
  // The same as when it is drawn on a picture that is there.
  await page.evaluate(() => {
    window.ink.a.remove();
    window.ink.a = window.hi.circle('#i');
    window.ink.a.seek(1);
  });
  expect(late[0]).toEqual(await inkBox(page, '#i + svg'));
});

test('the theme may be set on a part of the page', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.head.insertAdjacentHTML('beforeend', '<style>main{transition:color .1s}main.dark{background:#111;color:#eee}</style>');
    window.ink.a = window.hi.highlight('#first');
    window.ink.a.seek(1);
    document.querySelector('main')!.classList.add('dark');
  });
  await expect(page.locator('svg:has(+ #first) path')).toHaveCSS('mix-blend-mode', 'normal');
});

test('remove() takes every listener and observer along', async ({ page }) => {
  await page.addInitScript(() => {
    const live: Record<string, number> = ((window as unknown as { live: object }).live = {});
    const known = new WeakMap<object, Set<string>>();
    const ids = new WeakMap<object, number>();
    let n = 0;
    const { addEventListener: add, removeEventListener: drop } = EventTarget.prototype;
    const count = (by: 1 | -1, on: object, type: string, fn: object | null, o: unknown) => {
      if (!fn) return;
      if (!ids.has(fn)) ids.set(fn, ++n);
      if (!known.has(on)) known.set(on, new Set());
      const [set, k] = [known.get(on)!, `${type} ${ids.get(fn)} ${typeof o == 'object' ? !!(o as AddEventListenerOptions)?.capture : !!o}`];
      if (set.has(k) == by > 0) return;
      if (by > 0) set.add(k);
      else set.delete(k);
      live[type] = (live[type] ?? 0) + by;
    };
    EventTarget.prototype.addEventListener = function (this: EventTarget, t: string, f: EventListener, o?: boolean) {
      count(1, this ?? window, t, f, o);
      add.call(this ?? window, t, f, o);
    };
    EventTarget.prototype.removeEventListener = function (this: EventTarget, t: string, f: EventListener, o?: boolean) {
      count(-1, this ?? window, t, f, o);
      drop.call(this ?? window, t, f, o);
    };
    for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver'] as const) {
      const Own = window[name] as unknown as new (f: () => void) => { observe(...a: unknown[]): void; disconnect(): void };
      (window as unknown as Record<string, unknown>)[name] = class extends Own {
        on = 0;
        turn(to: number) {
          live[name] = (live[name] ?? 0) + to - this.on;
          this.on = to;
        }
        observe(...a: unknown[]) {
          this.turn(1);
          super.observe(...a);
        }
        disconnect() {
          this.turn(0);
          super.disconnect();
        }
      };
    }
  });
  await open(page);
  const live = () => page.evaluate(() => Object.fromEntries(Object.entries((window as unknown as { live: Record<string, number> }).live).filter(([, n]) => n)));
  const was = await live();
  await page.evaluate(() => {
    const { circle, highlight, note, arrow, sketch, write, underline } = window.hi;
    Object.assign(window.ink, {
      a: circle('#first'), b: highlight('#price'), c: note('#price', 'x'), d: arrow('#from', '#to'), e: sketch('#buy', 'M0 0C1 1 2 2 30 30'),
      f: write('#foot'), g: underline('#price', { draw: 'view' }), h: circle('#buy', { once: false }), i: circle('#from', { draw: 'manual' }),
    });
  });
  const mid = await live();
  expect(mid.ResizeObserver).toBeGreaterThan(8);
  expect(mid.beforeprint).toBe(9);
  await bringTo(page, '#price', 0.3);
  await page.evaluate(() => Object.values(window.ink).forEach((i) => i.remove()));
  await frames(page);
  expect(await live()).toEqual(was);
});
