import { test as base, expect, type Page } from '@playwright/test';

/** Every test also fails on a console error, a console warning or an uncaught exception. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const said: string[] = [];
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && said.push(`${m.type()}: ${m.text()} (${m.location().url})`));
      page.on('pageerror', (e) => said.push(`pageerror: ${e.message}`));
      await use();
      expect(said, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** How much ink there is in total inside `selector`: the length of every painted outline. */
export const inkIn = (page: Page, selector = 'svg.human-ink') =>
  page.evaluate(
    (s) =>
      Array.from(document.querySelectorAll<SVGPathElement>(`${s} path`)).reduce(
        (sum, p) => sum + (p.getAttribute('d') ? p.getTotalLength() : 0),
        0,
      ),
    selector,
  );

export const frames = (page: Page, n = 3) =>
  page.evaluate(async (k) => {
    for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r));
  }, n);

/** Put an element's top at `share` of the screen's height, and let the ink follow. */
export async function bringTo(page: Page, selector: string, share: number) {
  await page.evaluate(
    ([s, at]) => {
      const el = document.querySelector(s as string)!;
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * (at as number), behavior: 'instant' });
    },
    [selector, share] as const,
  );
  await frames(page, 4);
}

export interface Rect { x: number; y: number; w: number; h: number }
/** The painted ink's box on screen. */
export const inkBox = (page: Page, selector: string): Promise<Rect> =>
  page.evaluate((s) => {
    const r = Array.from(document.querySelectorAll<SVGPathElement>(`${s} path`))
      .filter((p) => p.getAttribute('d'))
      .map((p) => p.getBoundingClientRect());
    const [x, y] = [Math.min(...r.map((q) => q.left)), Math.min(...r.map((q) => q.top))];
    return { x, y, w: Math.max(...r.map((q) => q.right)) - x, h: Math.max(...r.map((q) => q.bottom)) - y };
  }, selector);

export const boxOf = (page: Page, selector: string): Promise<Rect> =>
  page.evaluate((s) => {
    const q = document.querySelector(s)!.getBoundingClientRect();
    return { x: q.left, y: q.top, w: q.width, h: q.height };
  }, selector);
