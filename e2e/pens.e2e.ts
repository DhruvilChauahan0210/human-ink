import type { Page } from '@playwright/test';
import { expect, test } from './test';

const PENS = ['ink', 'fountain', 'pencil', 'marker', 'brush', 'chalk'] as const;
const FACES = ['Impact, sans-serif', 'Georgia, serif', 'italic Georgia, serif'];

/** Pixels that are dark both with only the word showing and with only the ink. */
async function shared(page: Page) {
  const shot = async (css: string) => {
    const s = await page.addStyleTag({ content: css });
    const png = (await page.screenshot()).toString('base64');
    await s.evaluate((e) => (e as Element).remove());
    return png;
  };
  const word = await shot('svg.human-ink{visibility:hidden}');
  const ink = await shot('#w{-webkit-text-fill-color:transparent}');
  return page.evaluate(async (pngs) => {
    const [a, b] = await Promise.all(pngs.map(async (p) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${p}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
      c.drawImage(img, 0, 0);
      return c.getImageData(0, 0, img.width, img.height).data;
    }));
    let both = 0;
    let inked = 0;
    for (let i = 1; i < a.length; i += 4) {
      const wet = b[i] < 200;
      inked += +wet;
      both += +(wet && a[i] < 200);
    }
    return { both, inked };
  }, [word, ink]);
}

for (const pen of PENS) {
  test(`${pen}: a circle and a box go round a word, never over it`, async ({ page }) => {
    await page.goto('/pens.html');
    await page.waitForFunction('window.h');
    for (const face of FACES) {
      for (const [type, size] of [['circle', 150], ['box', 150], ['circle', 40], ['box', 24]] as const) {
        await page.evaluate(([t, p, f, s]) => {
          const w = document.querySelector<HTMLElement>('#w')!;
          w.style.cssText = `font:${f.startsWith('italic') ? 'italic ' : ''}${s}px ${f.replace('italic ', '')}`;
          const g = window as never as { h: typeof import('../src/index'); was?: { remove(): void } };
          g.was?.remove();
          const ink = (g.was = g.h.mark(w, t, { pen: p, color: '#000', draw: 'manual' }));
          (ink as unknown as { seek(n: number): void }).seek(1);
        }, [type, pen, face, size] as const);
        const { both, inked } = await shared(page);
        expect(inked, `${type} ${size} ${face}: there is ink`).toBeGreaterThan(100);
        // The plain ink keeps the room it had in 0.1, where a letter's corner may just meet the line's soft edge.
        expect(both, `${type} ${size} ${face}: ink on the word`).toBeLessThanOrEqual(pen == 'ink' ? 4 : 0);
      }
    }
  });
}

for (const pen of PENS.slice(1)) {
  test(`${pen}: an underline stands clear of the letters, tails and all`, async ({ page }) => {
    await page.goto('/pens.html');
    await page.waitForFunction('window.h');
    for (const [size, words] of [[16, 'near the end'], [40, 'near the end'], [150, 'near the end'], [16, 'ready by day'], [40, 'ready by day'], [110, 'ready by day']] as const) {
      await page.evaluate(([p, s, words]) => {
        const w = document.querySelector<HTMLElement>('#w')!;
        w.textContent = words;
        w.style.cssText = `font:${s}px Arial, sans-serif`;
        const g = window as never as { h: typeof import('../src/index'); was?: { remove(): void } };
        g.was?.remove();
        const ink = g.h.underline(w, { pen: p, color: '#000', draw: 'manual' });
        g.was = ink;
        ink.seek(1);
      }, [pen, size, words] as const);
      const { both, inked } = await shared(page);
      expect(inked).toBeGreaterThan(20);
      expect(both, `${words} at ${size}px`).toBe(0);
    }
  });
}
