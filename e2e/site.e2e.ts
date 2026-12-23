import type { Page } from '@playwright/test';
import { expect, inkIn, test } from './test';

const open = async (page: Page) => {
  // On the dev server, keep hot reload from replacing the page in the middle of a test.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto('./', { waitUntil: 'load' });
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
};
const toFoot = (page: Page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
  });

for (const width of [390, 1440, 2000]) {
  test(`loads quietly and does not scroll sideways at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await toFoot(page);
    await page.waitForTimeout(300);
    const { over, wide } = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return {
        over: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - w,
        wide: Array.from(document.querySelectorAll('body *'))
          .filter((e) => e.getBoundingClientRect().right > w + 1)
          .slice(0, 5)
          .map((e) => `${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''}`),
      };
    });
    expect(over, `sticking out: ${wide.join(', ')}`).toBeLessThanOrEqual(0);
  });
}

test('the header switch turns the ink off and on', async ({ page }) => {
  await open(page);
  const input = page.getByRole('switch', { name: 'Ink' });
  await expect.poll(() => inkIn(page)).toBeGreaterThan(100);
  await expect(input).toBeChecked();
  // The label is what a visitor clicks; the input itself may be visually hidden.
  await page.locator('label:has(#ink-switch)').click();
  await expect(input).not.toBeChecked();
  await expect.poll(() => inkIn(page)).toBe(0);
  await page.locator('label:has(#ink-switch)').click();
  await expect.poll(() => inkIn(page)).toBeGreaterThan(100);
});

test('the skill can be copied', async ({ page }) => {
  await open(page);
  const button = page.locator('#skill').locator('button[data-copy], button[data-copy-from]').first();
  await expect(button).toBeVisible();
  const text = await button.evaluate((b: HTMLElement) => b.dataset.copy ?? document.querySelector(b.dataset.copyFrom!)?.textContent ?? '');
  expect(text.trim().length).toBeGreaterThan(10);
});

test('every internal link has somewhere to go', async ({ page }) => {
  await open(page);
  const { links, dead } = await page.evaluate(() => {
    const hrefs = Array.from(document.querySelectorAll('a[href^="#"]'), (a) => a.getAttribute('href')!);
    return { links: hrefs.length, dead: hrefs.filter((h) => h == '#' || !document.getElementById(decodeURIComponent(h.slice(1)))) };
  });
  expect(links).toBeGreaterThan(0);
  expect(dead).toEqual([]);
});
