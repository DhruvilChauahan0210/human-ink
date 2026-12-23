// The README's picture and the site's share image, photographed from the real page:
// node scripts/images.mjs [url]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const url = process.argv[2] || 'http://localhost:3240';
const dir = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const shell = existsSync(dir) && readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell')).map((d) => join(dir, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')).find(existsSync);
const b = await chromium.launch(shell ? { executablePath: shell } : {});
mkdirSync('docs', { recursive: true });
for (const [path, width, height, deviceScaleFactor] of [['docs/human-ink.png', 1440, 900, 1.25], ['site/public/og.png', 1200, 630, 1]]) {
  // Less motion: everything is drawn from the start.
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' });
  // The share card is seen small: only the sentence and the five sites.
  if (path.includes('og')) await p.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const css = document.createElement('style');
    css.textContent = '#hero .cap, #hero .mid { display: none !important } #hero { --cap: 0px !important }';
    document.head.append(css);
  }));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForSelector('html[data-ready]', { state: 'attached' });
  await p.waitForTimeout(800);
  await p.screenshot({ path });
  await p.close();
}
// The icon a phone or a chat shows for the link.
const icon = await b.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(`<body style="margin:0;background:#fff"><img style="display:block;margin:26px;width:128px" src="data:image/svg+xml,${encodeURIComponent(readFileSync('site/public/favicon.svg', 'utf8'))}">`);
await icon.screenshot({ path: 'site/public/touch-icon.png' });
await b.close();
