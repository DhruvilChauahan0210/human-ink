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
