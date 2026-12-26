import type { Page } from '@playwright/test';
import { expect, inkIn, test } from './test';

const open = async (page: Page, path = './') => {
  // On the dev server, keep hot reload from replacing the page in the middle of a test.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(path, { waitUntil: 'load' });
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
};
const toFoot = (page: Page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
  });

for (const [width, height] of [[390, 844], [768, 1024], [1366, 650], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`${width}x${height}: loads quietly, no sideways scroll, no tiny text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await toFoot(page);
    await page.waitForTimeout(300);
    const { over, tiny } = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      scrollTo({ left: 500, top: 0, behavior: 'instant' });
      const slid = scrollX;
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const small = new Set<string>();
      while (walk.nextNode()) {
        const e = walk.currentNode.parentElement!;
        if (!walk.currentNode.textContent!.trim() || !e.checkVisibility({ visibilityProperty: true }) || e.closest('script,style,.sr,.skip')) continue;
        if (parseFloat(getComputedStyle(e).fontSize) < 12.99) small.add(`${e.tagName} ${e.textContent!.trim().slice(0, 30)} ${getComputedStyle(e).fontSize}`);
      }
      return { over: Math.max(slid, document.documentElement.scrollWidth - w), tiny: [...small] };
    });
    expect(over).toBeLessThanOrEqual(0);
    expect(tiny).toEqual([]);
  });
}

test('the switch turns the ink off and on', async ({ page }) => {
  await open(page);
  const input = page.getByRole('switch', { name: 'Ink' });
  await expect.poll(() => inkIn(page, '#hero svg.human-ink')).toBeGreaterThan(100);
  await input.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-ink-off', '');
  await expect.poll(() => inkIn(page, '#hero svg.human-ink')).toBe(0);
  await page.keyboard.press('Space');
  await expect.poll(() => inkIn(page, '#hero svg.human-ink')).toBeGreaterThan(100);
  // Faster than any hand: it ends where the last flip left it.
  for (let i = 0; i < 7; i++) await page.keyboard.press('Space');
  await expect.poll(() => inkIn(page, '#hero svg.human-ink')).toBe(0);
});

test('less motion: everything is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  expect(await inkIn(page)).toBeGreaterThan(1000);
  const before = await inkIn(page);
  await page.waitForTimeout(600);
  expect(Math.abs((await inkIn(page)) - before)).toBeLessThan(before * 0.01);
});

test('the text of a shared poster is only ever text', async ({ page }) => {
  let ran = false;
  await page.exposeFunction('pwned', () => (ran = true));
  await open(page);
  // Whatever shape the link has, put markup in the place of the words.
  const evil = '<img src=x onerror=pwned()>';
  await page.locator('#play').getByRole('button', { name: /change the words/i }).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(evil);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const link = page.url();
  expect(link).toMatch(/img/);
  await page.goto('about:blank');
  await open(page, link);
  await page.waitForTimeout(400);
  expect(await page.locator('#play img').count()).toBe(0);
  expect(ran).toBe(false);
  await expect(page.locator('#play')).toContainText('<img', { ignoreCase: true });
});

test('the install command, the skill and its prompt can be copied', async ({ page }) => {
  await open(page);
  const texts = await page.locator('[data-copy],[data-copy-from]').evaluateAll((bs) =>
    bs.map((b) => (b as HTMLElement).dataset.copy ?? document.querySelector((b as HTMLElement).dataset.copyFrom!)?.textContent ?? ''),
  );
  expect(texts.map((t) => t.trim())).toEqual(expect.arrayContaining(['npm i human-ink', 'npx skills add DhruvilChauahan0210/human-ink']));
  expect(texts.every((t) => t.trim().length > 5)).toBe(true);
});

test('every internal link has somewhere to go', async ({ page }) => {
  await open(page);
  const dead = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href^="#"]'), (a) => a.getAttribute('href')!).filter((h) => h == '#' || !document.getElementById(h.slice(1))),
  );
  expect(dead).toEqual([]);
});

test('a finger can swipe over the poster without marking it, and tap to mark', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  await page.evaluate(() => scrollTo({ top: document.querySelector<HTMLElement>('#play')!.offsetTop, behavior: 'instant' }));
  const box = (await page.locator('#play [data-w="0"]').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const cdp = await context.newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at == null ? [] : [{ x, y: at }] });
  const was = await page.evaluate(() => scrollY);
  await send('touchStart', y);
  for (let k = 1; k <= 12; k++) await send('touchMove', y - k * 12);
  await send('touchEnd');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(was + 60);
  expect(new URL(page.url()).hash).toBe('');
  await page.locator('#play [data-w="0"]').tap();
  await expect.poll(() => new URL(page.url()).hash).toContain('c0');
  await context.close();
});

test('with the ink off, choosing a mark or a pen turns it on', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const ink = page.locator('#ink-switch');
  for (const pick of ['box', 'Pencil']) {
    await ink.click();
    await expect(ink).toHaveAttribute('aria-checked', 'false');
    await page.locator('#play').getByRole('radio', { name: pick }).click();
    await expect(ink).toHaveAttribute('aria-checked', 'true');
  }
});

test('the skill page keeps its ink inside the margin', async ({ browser }) => {
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.goto('/');
    await page.waitForSelector('html[data-ready]', { state: 'attached' });
    await page.locator('#skill .after .shop').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const spare = await page.evaluate(() => {
      const shop = document.querySelector('#skill .after .shop')!;
      const edge = shop.getBoundingClientRect().right - parseFloat(getComputedStyle(shop.querySelector('.nav')!).paddingRight);
      const ink = [...shop.querySelectorAll('[data-ink-stroke], .human-ink-note')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      return { n: ink.length, least: edge - Math.max(...ink.map((r) => r.right)) };
    });
    expect(spare.n).toBeGreaterThan(5);
    expect(spare.least, `at ${width}`).toBeGreaterThanOrEqual(0);
    await page.close();
  }
});

test('changing the words brings the whole poster into view and keeps it there', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  await page.evaluate(() => {
    const e = document.querySelector<HTMLElement>('#play')!;
    scrollTo({ top: e.offsetTop + e.offsetHeight * 0.5, behavior: 'instant' });
  });
  await page.locator('#play-edit').click();
  // A phone's keyboard takes the lower part of the screen.
  await page.evaluate(() => {
    Object.defineProperty(visualViewport!, 'height', { get: () => innerHeight - 340 });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await page.keyboard.type('We deliver bread before you wake up');
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('#play')!.getBoundingClientRect().top))).toBe(0);
  const own = await page.locator('#play .own').boundingBox();
  expect(own!.y).toBeGreaterThanOrEqual(0);
  expect(own!.y + own!.height).toBeLessThanOrEqual(844 - 340);
});

test('the line starts before the rest of the page is made ready, and a reader who scrolls gets it at once', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => document.querySelector('#hero .ink clipPath path')?.getAttribute('d'));
  expect(await page.evaluate(() => document.documentElement.dataset.ready)).toBeUndefined();
  await page.mouse.wheel(0, 300);
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 2500 });
  expect(await page.locator('[data-later]').count()).toBe(0);
});

for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
  test(`${width}x${height}: the comparison with Rough Notation fits, and all its ink is drawn`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, './rough-notation');
    await toFoot(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const drawn = (s: string) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.querySelector('path[d]:not([d=""])')).length, s);
    await expect.poll(() => drawn('#human svg.human-ink'), { timeout: 9000 }).toBe(7);
    expect(await drawn('#rough svg.rough-annotation')).toBe(7);
    // Six pens, the circle in the table and the arrow of its note.
    await expect.poll(() => drawn(':is(#pens, #table) svg.human-ink')).toBe(8);
  });
}

test('what the comparison says about words that move is true', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './rough-notation');
  await page.locator('#same .pair').scrollIntoViewIfNeeded();
  /** How far the middle of the circle is from the middle of its word. */
  const off = (side: string) => page.evaluate((s) => {
    const word = document.querySelector(`${s} [data-type="circle"]`)!;
    const mid = (r: DOMRect[]) => (Math.min(...r.map((q) => q.top)) + Math.max(...r.map((q) => q.bottom))) / 2;
    const ink = [...word.parentElement!.querySelectorAll('svg path')].map((p) => p.getBoundingClientRect());
    return ink.length ? Math.abs(mid(ink) - mid([word.getBoundingClientRect()])) : 999;
  }, side);
  for (const side of ['#rough', '#human']) await expect.poll(() => off(side)).toBeLessThan(12);
  // Rough Notation measures once more, 400 ms after it starts.
  await page.waitForTimeout(700);
  await page.locator('#push').click();
  await page.waitForTimeout(700);
  expect(await off('#human')).toBeLessThan(12);
  expect(await off('#rough')).toBeGreaterThan(30);
  await page.locator('#again').click();
  await expect.poll(() => off('#rough')).toBeLessThan(12);
});

test('search engines find every page, and only pages that exist', async ({ request }) => {
  expect(await (await request.get('./robots.txt')).text()).toContain('Sitemap: https://human-ink-ui.vercel.app/sitemap.xml');
  const pages = [...(await (await request.get('./sitemap.xml')).text()).matchAll(/<loc>https:\/\/human-ink-ui\.vercel\.app(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(pages).toEqual(['/', '/rough-notation']);
  for (const p of pages) expect(await (await request.get(p)).text(), p).toContain(`<link rel="canonical" href="https://human-ink-ui.vercel.app${p}">`);
  const data = (await (await request.get('/')).text()).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
  expect(JSON.parse(data)['@type']).toBe('SoftwareSourceCode');
});
