// node scripts/shot.mjs <url> <out.png> [width] [height] [scrollY ...]: screenshots at each scroll position.
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const [url, out, w = 1440, h = 900, ...ys] = process.argv.slice(2);
const dir = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const shell = existsSync(dir) && readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell')).map((d) => join(dir, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')).find(existsSync);
const b = await chromium.launch(shell ? { executablePath: shell } : {});
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text()));
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(2500);
for (const y of ys.length ? ys : ['0']) {
  // Scroll in steps, as a reader would.
  await p.evaluate(async (to) => {
    const from = scrollY;
    for (let i = 1; i <= 12; i++) { scrollTo(0, from + ((to - from) * i) / 12); await new Promise((r) => setTimeout(r, 40)); }
  }, +y);
  await p.waitForTimeout(700);
  await p.screenshot({ path: ys.length > 1 ? out.replace('.png', `-${y}.png`) : out });
}
await b.close();
