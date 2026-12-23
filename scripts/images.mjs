// The README's picture and the site's share image, photographed from the real page:
// node scripts/images.mjs [url]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const url = process.argv[2] || 'http://localhost:3240';
const dir = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const shell = existsSync(dir) && readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell')).map((d) => join(dir, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')).find(existsSync);
const b = await chromium.launch(shell ? { executablePath: shell } : {});
mkdirSync('docs', { recursive: true });
for (const [path, width, height, deviceScaleFactor] of [['docs/human-ink.png', 1440, 900, 1.25], ['site/public/og.png', 1200, 630, 1]]) {
  // Less motion: everything is drawn from the start.
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' });
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForSelector('html[data-ready]', { state: 'attached' });
  await p.waitForTimeout(800);
  await p.screenshot({ path });
  await p.close();
}
await b.close();
