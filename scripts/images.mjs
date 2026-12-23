// The README's before/after and the site's share image, photographed from the real page:
// node scripts/images.mjs [url]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const url = process.argv[2] || 'http://localhost:3240';
const dir = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const shell = existsSync(dir) && readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell')).map((d) => join(dir, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')).find(existsSync);
const b = await chromium.launch(shell ? { executablePath: shell } : {});
mkdirSync('docs', { recursive: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(2500);
const end = await p.evaluate(() => document.querySelector('.hero').getBoundingClientRect().height - innerHeight - 60);
for (let i = 1; i <= 20; i++) { await p.evaluate((y) => scrollTo(0, y), (end * i) / 20); await p.waitForTimeout(40); }
await p.waitForTimeout(600);
const clip = await p.locator('.mock').first().boundingBox();
// Only the generated page and what is drawn on it, not the headline beside it.
await p.addStyleTag({ content: '.hero-text{visibility:hidden!important}' });
const on = await p.screenshot({ clip });
await p.click('#ink-switch', { force: true });
await p.waitForTimeout(900);
const off = await p.screenshot({ clip });
const page = await b.newPage({ viewport: { width: 1800, height: 1000 } });
const uri = (x) => `data:image/png;base64,${x.toString('base64')}`;
await page.setContent(`<body style="margin:0;background:#fff"><div id="x" style="display:flex;gap:28px;padding:20px;width:1760px;box-sizing:content-box"><img src="${uri(off)}" style="width:866px"><img src="${uri(on)}" style="width:866px"></div>`);
await page.waitForTimeout(200);
await page.locator('#x').screenshot({ path: 'docs/before-after.png' });
const og = await b.newPage({ viewport: { width: 1200, height: 630 } });
await og.goto(url, { waitUntil: 'load' });
await og.addStyleTag({ content: '.top{display:none!important}' });
await og.waitForTimeout(3000);
await og.screenshot({ path: 'site/public/og.png' });
await b.close();
