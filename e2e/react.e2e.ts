import { boxOf, expect, inkBox, inkIn, test } from './test';

test('React in StrictMode mounts, updates and unmounts cleanly', async ({ page }) => {
  await page.goto('/react.html');
  const svgs = page.locator('#root svg');
  const notes = page.locator('.human-ink-note');
  // The mark, the note's arrow, and the arrow: once each, although StrictMode mounts twice.
  await expect(svgs).toHaveCount(3);
  await expect(notes).toHaveCount(1);
  await expect.poll(() => inkIn(page)).toBeGreaterThan(100);
  await expect(page.locator('#written')).toHaveText('back in 5 minutes');

  // A render that changes no option keeps the same ink.
  await svgs.first().evaluate((s) => ((s as SVGSVGElement & { kept?: boolean }).kept = true));
  await page.click('#count');
  await expect(page.locator('#price')).toHaveText('$13');
  await expect(page.locator('#written')).toHaveText('back in 6 minutes');
  await expect(svgs).toHaveCount(3);
  expect(await svgs.first().evaluate((s) => (s as SVGSVGElement & { kept?: boolean }).kept)).toBe(true);

  // A changed option draws it again, once.
  await page.click('#type');
  await expect(svgs).toHaveCount(3);
  await expect(notes).toHaveCount(1);
  await expect.poll(() => inkIn(page, '#price + svg')).toBeGreaterThan(50);
  const [price, box] = [await boxOf(page, '#price'), await inkBox(page, '#price + svg')];
  expect(Math.abs(box.x + box.w / 2 - price.x - price.w / 2)).toBeLessThan(8);

  await page.click('#toggle');
  await expect(page.locator('#root section')).toHaveCount(0);
  await expect(page.locator('svg, .human-ink-note')).toHaveCount(0);
  await page.click('#toggle');
  await expect(svgs).toHaveCount(3);
  await expect(notes).toHaveCount(1);
});
