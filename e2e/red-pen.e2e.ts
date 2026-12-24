import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from './test';

// The skill as somebody would run it: the committed scripts, with nothing built and nothing installed.
const RED = 'skills/red-pen/scripts/red-pen.mjs';
const red = (...args: string[]) => execFileSync(process.execPath, [RED, ...args], { encoding: 'utf8', stdio: 'pipe' });
type Box = { x: number; y: number; w: number; h: number };
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test.describe.configure({ mode: 'serial' });
let dir = '';
test.beforeAll(() => void (dir = mkdtempSync(join(tmpdir(), 'red-pen-test-'))));
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

for (const name of ['before', 'after']) {
  test(`${name}: looks, marks, and covers no words`, async ({ page }) => {
    const out = join(dir, name);
    const said = red('look', `examples/red-pen/${name}.html`, '--out', out);
    expect(said).toContain('On a phone nothing sticks out sideways.');
    if (name == 'before') expect(said).toContain('Stock phrases: elevate, next-level, seamless, streamlined.');
    cpSync(`examples/red-pen/${name}.marks.json`, join(out, 'marks.json'));
    expect(red('mark', join(out, 'marks.json'))).toContain(name == 'before' ? 'Score: 3/10' : 'Score: 9/10');
    expect(statSync(join(out, 'red-pen.png')).size).toBeGreaterThan(50_000);

    // The file opens by itself, from disk, and says where the notes went.
    await page.goto(pathToFileURL(join(out, 'red-pen.html')).href + '#still');
    const drawn = await page.evaluate(() => (window as unknown as { ready: Promise<{ lost: string[]; notes: Box[]; duration: number }> }).ready);
    const { words } = JSON.parse(readFileSync(join(out, 'page.json'), 'utf8')) as { words: (Box & { t: string })[] };
    expect(drawn.lost).toEqual([]);
    expect(drawn.notes.length).toBe(name == 'before' ? 5 : 3);
    for (const n of drawn.notes) expect(words.filter((w) => overlap(n, w)).map((w) => w.t)).toEqual([]);
    for (const [i, a] of drawn.notes.entries()) for (const b of drawn.notes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
  });
}

test('both pages in one picture', () => {
  const to = join(dir, 'both.png');
  red('pair', join(dir, 'before'), join(dir, 'after'), '--out', to);
  expect(statSync(to).size).toBeGreaterThan(100_000);
});

test('a page that tries to break out of the marked file does not', async ({ page }) => {
  const at = join(dir, 'odd.html');
  writeFileSync(at, '<!doctype html><title></title><script>window.bad=1</script></title><p style="margin:200px">Buy &lt;/script&gt;&lt;script&gt;window.bad=1&lt;/script&gt; now</p>');
  const out = join(dir, 'odd');
  red('look', at, '--out', out);
  writeFileSync(join(out, 'marks.json'), JSON.stringify({ marks: [{ find: 'Buy', note: '</script><script>window.bad=1</script>' }] }));
  red('mark', join(out, 'marks.json'));
  await page.goto(pathToFileURL(join(out, 'red-pen.html')).href + '#still');
  await page.evaluate(() => (window as unknown as { ready: Promise<unknown> }).ready);
  expect(await page.evaluate(() => 'bad' in window)).toBe(false);
});

test('mistakes are said in plain words, without a stack trace', () => {
  const fail = (...args: string[]) => {
    try {
      red(...args);
    } catch (e) {
      return String((e as { stderr: string }).stderr);
    }
    return 'it worked';
  };
  expect(fail('look', 'no such page')).toBe('no such page is neither an address nor a file here.\n');
  expect(fail('mark', join(dir, 'nothing.json'))).toMatch(/^There is no .*nothing\.json\.\n$/);
});
