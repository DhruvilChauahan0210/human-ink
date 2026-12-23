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
