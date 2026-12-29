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

for (const [width, height] of [[390, 844], [768, 1024], [1366, 650], [1440, 900], [2000, 1125]]) {
  for (const [name, marks] of [['arrows', 24], ['circles', 12], ['underlines', 16]] as const) test(`${width}x${height}: the maker of ${name} fits, and its grips are on the paper`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, `./hand-drawn-${name}`);
    await toFoot(page);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.shelf img')].filter((i) => i.naturalWidth > 0).length)).toBe(marks);
    const seen = await page.evaluate(() => {
      const box = (q: string) => document.querySelector(q)!.getBoundingClientRect();
      const [title, desk, stage] = [box('#maker .title'), box('#maker .desk'), box('#maker .stage')];
      const grips = [...document.querySelectorAll('#maker .grip')].map((g) => g.getBoundingClientRect());
      return {
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        titleOnDesk: title.bottom - desk.top,
        out: grips.filter((g) => g.left + 24 < stage.left || g.left + 24 > stage.right || g.top + 24 < stage.top || g.top + 24 > stage.bottom).length,
        under: grips.filter((g) => g.left + 24 < title.right && g.left + 24 > title.left && g.top + 24 < title.bottom).length,
      };
    });
    expect(seen.over).toBeLessThanOrEqual(0);
    expect(seen.titleOnDesk).toBeLessThanOrEqual(0);
    expect(seen.out).toBe(0);
    expect(seen.under).toBe(0);
  });
}

test('an arrow is pulled, bent and moved with keys, and a new one drawn on the paper', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './hand-drawn-arrows');
  const ink = () => page.locator('#maker .ink').innerHTML();
  const at = async (end: string) => {
    const b = (await page.locator(`[data-end="${end}"]`).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const pull = async (from: number[], to: number[]) => {
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    await page.mouse.move(to[0], to[1], { steps: 6 });
    await page.mouse.up();
  };
  for (const end of ['b', 'a', 'm']) {
    const [was, from] = [await ink(), await at(end)];
    const to = [from[0] - 70, from[1] + (end == 'b' ? -90 : 60)];
    await pull(from, to);
    await expect.poll(ink).not.toBe(was);
    const now = await at(end);
    // The bend only goes across the shaft; the ends go where they are taken.
    if (end != 'm') expect(Math.hypot(now[0] - to[0], now[1] - to[1])).toBeLessThan(2);
  }
  const before = await at('b');
  await page.locator('[data-end="b"]').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => Math.round((await at('b'))[0] - before[0])).toBe(-30);
  await pull([760, 520], [1100, 300]);
  await expect.poll(async () => (await at('a')).map(Math.round)).toEqual([760, 520]);
  expect((await at('b')).map(Math.round)).toEqual([1100, 300]);
});

test('every pen draws every kind, and the saved files are whole', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './hand-drawn-arrows');
  const pick = (name: string, value: string) => page.locator(`#maker label:has([name="${name}"][value="${value}"])`).click();
  for (const pen of ['fountain', 'pencil', 'marker', 'highlighter', 'chalk', 'brush']) {
    await pick('pen', pen);
    for (const kind of ['arrow', 'loop', 'circle', 'underline', 'box', 'bracket', 'cross']) {
      const was = await page.locator('#maker .ink').innerHTML();
      await pick('kind', kind);
      if (kind != 'arrow' || pen == 'fountain') await expect.poll(() => page.locator('#maker .ink').innerHTML(), `${pen} ${kind}`).toMatch(/<path[^>]* d="M/);
      expect(was, `${pen} ${kind}`).not.toContain('NaN');
    }
  }
  const save = async (button: string) => {
    const got = page.waitForEvent('download');
    await page.locator(button).click();
    const file = await got;
    const parts: Buffer[] = [];
    for await (const c of await file.createReadStream()) parts.push(c as Buffer);
    return { name: file.suggestedFilename(), data: Buffer.concat(parts) };
  };
  await pick('kind', 'arrow');
  const svg = await save('#svg');
  expect(svg.name).toBe('hand-drawn-arrow.svg');
  expect(svg.data.toString()).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  expect(svg.data.toString()).not.toContain('var(');
  const png = await save('#png');
  expect(png.name).toBe('hand-drawn-arrow.png');
  expect(Math.max(png.data.readUInt32BE(16), png.data.readUInt32BE(20))).toBe(2000);
  // Ink in the middle of it, and nothing at all in its corner.
  const alpha = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let inked = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) inked++;
    return { corner: d[(c.height - 1) * c.width * 4 + 3], share: inked / (c.width * c.height) };
  }, png.data.toString('base64'));
  expect(alpha.corner).toBe(0);
  expect(alpha.share).toBeGreaterThan(0.01);
  const animated = await save('#moving');
  expect(animated.name).toBe('hand-drawn-arrow-animated.svg');
  expect(animated.data.toString()).toContain('@keyframes');
  expect(animated.data.toString()).toContain('prefers-reduced-motion');
  // From the shelves: a file that is there, and one to change.
  const made = page.locator('[data-slug="hand-drawn-loop-arrow"]');
  expect((await save('[data-slug="hand-drawn-loop-arrow"] [data-png]')).name).toBe('hand-drawn-loop-arrow.png');
  await made.locator('[data-change]').click();
  await expect(page.locator('[name="kind"][value="loop"]')).toBeChecked();
  await expect(page.locator('[data-end="b"]')).toBeInViewport();
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`what the arrow page says about following is true (${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await open(page, './hand-drawn-arrows');
    await page.locator('.live').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('.live')!.scrollIntoView({ block: 'center', behavior: 'instant' }));
    /** How far the ink is from the word it points at: nothing between them is more than its gap. */
    const gap = () => page.evaluate(() => {
      const w = document.querySelector('#that')!.getBoundingClientRect();
      const inks = [...document.querySelectorAll('#use svg.human-ink path')].map((p) => p.getBoundingClientRect()).filter((r) => r.width);
      if (!inks.length) return 999;
      const [l, r] = [Math.min(...inks.map((q) => q.left)), Math.max(...inks.map((q) => q.right))];
      const [t, b] = [Math.min(...inks.map((q) => q.top)), Math.max(...inks.map((q) => q.bottom))];
      return Math.hypot(Math.max(0, w.left - r, l - w.right), Math.max(0, w.top - b, t - w.bottom)) + Math.max(0, r - w.right);
    });
    await expect.poll(gap, { timeout: 8000 }).toBeLessThan(26);
    for (let i = 0; i < 3; i++) {
      await page.locator('#move').click();
      await expect.poll(gap).toBeLessThan(26);
    }
  });
}

/** A saved file, whole. */
const saved = async (page: Page, button: string) => {
  const got = page.waitForEvent('download');
  await page.locator(button).click();
  const file = await got;
  const parts: Buffer[] = [];
  for await (const c of await file.createReadStream()) parts.push(c as Buffer);
  return { name: file.suggestedFilename(), data: Buffer.concat(parts) };
};
const choose = (page: Page, name: string, value: string) => page.locator(`#maker label:has([name="${name}"][value="${value}"])`).click();
/** The colours of a PNG at shares of its size. */
const colours = (page: Page, png: Buffer, at: number[][]) => page.evaluate(async ([b64, spots]) => {
  const img = new Image();
  img.src = 'data:image/png;base64,' + b64;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  return { size: [c.width, c.height], at: (spots as number[][]).map(([x, y]) => [...d.slice((Math.floor(y * c.height) * c.width + Math.floor(x * c.width)) * 4).slice(0, 4)]) };
}, [png.toString('base64'), at] as const);

test('every pen draws every kind of circle and underline', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [where, kinds] of [['circles', ['spiral', 'filled', 'circle']], ['underlines', ['wave', 'zigzag', 'swoosh', 'underline']]] as const) {
    await open(page, `./hand-drawn-${where}`);
    for (const pen of ['pencil', 'highlighter', 'brush', 'chalk', 'marker', 'fountain']) {
      await choose(page, 'pen', pen);
      for (const kind of kinds) {
        const was = await page.locator('#maker .ink').innerHTML();
        await choose(page, 'kind', kind);
        await expect.poll(() => page.locator('#maker .ink').innerHTML(), `${pen} ${kind}`).not.toBe(was);
        const now = await page.locator('#maker .ink').innerHTML();
        expect(now, `${pen} ${kind}`).toMatch(/<path[^>]* d="M/);
        expect(now, `${pen} ${kind}`).not.toContain('NaN');
      }
    }
  }
});

test('something is circled on a picture, and saved with it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './hand-drawn-circles');
  // Nothing under it yet: the ink alone.
  expect((await saved(page, '#png')).name).toBe('hand-drawn-circle.png');
  const sent: string[] = [];
  page.on('request', (q) => /^http/.test(q.url()) && sent.push(q.url()));
  const picture = Buffer.from(await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 1000 });
    const g = c.getContext('2d')!;
    g.fillStyle = '#00ff00';
    g.fillRect(0, 0, 1600, 1000);
    return c.toDataURL().split(',')[1];
  }), 'base64');
  await page.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: picture });
  await expect(page.locator('#maker')).toHaveClass(/pictured/);
  const box = async (q: string) => (await page.locator(q).boundingBox())!;
  const share = async () => {
    const [p, a, b] = [await box('#picture'), await box('[data-end="a"]'), await box('[data-end="b"]')];
    return [a, b].flatMap((g) => [(g.x + 24 - p.x) / p.width, (g.y + 24 - p.y) / p.height]).map((n) => Math.round(n * 50) / 50);
  };
  await expect.poll(share).toEqual([0.3, 0.3, 0.7, 0.7]);
  await choose(page, 'pen', 'marker');
  // It holds its place on the picture when the window changes.
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(share).toEqual([0.3, 0.3, 0.7, 0.7]);
  const both = await saved(page, '#png');
  expect(both.name).toBe('circled-picture.png');
  const seen = await colours(page, both.data, [[0.5, 0.5], [0.02, 0.02], ...Array.from({ length: 80 }, (_, i) => [0.26 + i * 0.001, 0.5])]);
  expect(seen.size).toEqual([1600, 1000]);
  expect(seen.at[0]).toEqual([0, 255, 0, 255]);
  expect(seen.at[1]).toEqual([0, 255, 0, 255]);
  // The left side of the ring, in red.
  expect(seen.at.slice(2).some(([r, g]) => r > 150 && g < 100)).toBe(true);
  // As the page says: nothing of it is sent.
  expect(sent.filter((u) => !/\/(assets|src|node_modules|@)/.test(u))).toEqual([]);
  await page.setInputFiles('#file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('no') });
  await expect(page.locator('#hint')).toContainText('cannot open that file');
  await page.locator('#away').click();
  await expect(page.locator('#maker')).not.toHaveClass(/pictured/);
  expect((await saved(page, '#png')).name).toBe('hand-drawn-circle.png');
});

test('the line fits the words that are typed, and is saved with or without them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, './hand-drawn-underlines');
  /** How far the ends of the line are from the ends of the words. */
  const off = () => page.evaluate(() => {
    const at = (q: string) => document.querySelector(q)!.getBoundingClientRect();
    const [w, a, b] = [at('#words'), at('[data-end="a"]'), at('[data-end="b"]')];
    return Math.max(Math.abs(a.left + 24 - w.left), Math.abs(b.left + 24 - w.right));
  });
  for (const pen of ['marker', 'fountain', 'highlighter', 'brush', 'chalk', 'pencil']) {
    await choose(page, 'pen', pen);
    for (const said of ['no', 'a much longer thing to underline']) {
      await page.locator('#text').fill(said);
      await expect.poll(off, `${pen}: ${said}`).toBeLessThan(14);
      const [w, s] = [(await page.locator('#words').boundingBox())!, (await page.locator('.stage').boundingBox())!];
      expect(w.x + w.width, `${pen}: ${said}`).toBeLessThanOrEqual(s.x + s.width);
    }
    await expect(page.locator('#kept')).toBeVisible();
  }
  expect((await saved(page, '#png')).name).toBe('hand-drawn-underline.png');
  await page.locator('#kept').check();
  const both = await saved(page, '#png');
  expect(both.name).toBe('hand-underlined-words.png');
  const seen = await colours(page, both.data, [[0.001, 0.01], ...Array.from({ length: 400 }, (_, i) => [i / 400, 0.4])]);
  expect(Math.max(...seen.size)).toBe(2000);
  expect(seen.at[0][3]).toBe(0);
  expect(seen.at.slice(1).filter((c) => c[3] > 200).length).toBeGreaterThan(40);
  // No words: a line all the same.
  await page.locator('#text').fill('');
  expect((await saved(page, '#png')).name).toBe('hand-drawn-underline.png');
});

for (const [where, word, button] of [['circles', '#price', '#move'], ['underlines', '#meant', '#move']]) {
  test(`what the page about ${where} says of the library is true`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, `./hand-drawn-${where}`);
    await page.locator('.live').scrollIntoViewIfNeeded();
    /** The ink is as long as the word, give or take a letter. */
    const off = () => page.evaluate((q) => {
      const w = document.querySelector(q)!.getBoundingClientRect();
      const inks = [...document.querySelectorAll('#use svg.human-ink path, body > svg.human-ink path')].map((p) => p.getBoundingClientRect()).filter((r) => r.width);
      if (!inks.length) return 999;
      return Math.max(Math.abs(Math.min(...inks.map((r) => r.left)) - w.left), Math.abs(Math.max(...inks.map((r) => r.right)) - w.right));
    }, word);
    for (let i = 0; i < 4; i++) {
      await expect.poll(off).toBeLessThan(60);
      await page.locator(button).click();
    }
  });
}

test('a finger pulls the end of the arrow, and scrolls from the paper', async ({ browser, browserName }) => {
  test.skip(browserName != 'chromium', 'touch is driven through Chromium');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await open(page, './hand-drawn-arrows');
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x: number, y: number, dx: number, dy: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const b = (await page.locator('[data-end="b"]').boundingBox())!;
  await swipe(b.x + 24, b.y + 24, -60, -50);
  await expect.poll(async () => Math.round((await page.locator('[data-end="b"]').boundingBox())!.x - b.x)).toBe(-60);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await swipe(200, 330, 0, -200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(60);
  await page.close();
});

test('search engines find every page, and only pages that exist', async ({ request }) => {
  expect(await (await request.get('./robots.txt')).text()).toContain('Sitemap: https://human-ink-ui.vercel.app/sitemap.xml');
  const pages = [...(await (await request.get('./sitemap.xml')).text()).matchAll(/<loc>https:\/\/human-ink-ui\.vercel\.app(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(pages).toEqual(['/', '/hand-drawn-arrows', '/hand-drawn-circles', '/hand-drawn-underlines', '/rough-notation']);
  for (const p of pages) expect(await (await request.get(p)).text(), p).toContain(`<link rel="canonical" href="https://human-ink-ui.vercel.app${p}">`);
  const data = (await (await request.get('/')).text()).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
  expect(JSON.parse(data)['@type']).toBe('SoftwareSourceCode');
});
