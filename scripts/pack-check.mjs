// node scripts/pack-check.mjs: pack the built package, install it in an empty project, and use it as a stranger would.
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'human-ink-pack-'));
const sh = (cmd, cwd = dir) => execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
try {
  const [pack] = [JSON.parse(sh(`npm pack --ignore-scripts --json --pack-destination "${dir}"`, process.cwd()))].flatMap((j) => (Array.isArray(j) ? j : Object.values(j)));
  writeFileSync(join(dir, 'package.json'), '{"name":"stranger","private":true}');
  sh(`npm install --no-audit --no-fund --ignore-scripts "./${pack.filename}" react react-dom`);

  const check = `
    const names = ['mark','circle','underline','highlight','box','strike','cross','bracket','arrow','note','write','sketch','inkAll','setInk','isInkOn'];
    for (const n of names) assert.equal(typeof h[n], 'function', n);
    h.circle('#nothing').remove();
    assert.equal(server.renderToString(React.createElement(r.Ink, { type: 'circle', note: 'hi' }, '$12')), '<span>$12</span>');
    assert.equal(server.renderToString(React.createElement(r.Write, { children: 'hi' })), '<span>hi</span>');
    h.setInk(false);
    assert.equal(r.isInkOn(), false, 'both entries share one switch');
  `;
  writeFileSync(join(dir, 'a.mjs'), `
    import assert from 'node:assert/strict';
    import { existsSync, readFileSync, statSync } from 'node:fs';
    import { fileURLToPath } from 'node:url';
    import React from 'react';
    import server from 'react-dom/server';
    import * as h from 'human-ink';
    import * as r from 'human-ink/react';
    ${check}
    const css = fileURLToPath(import.meta.resolve('human-ink/hand.css'));
    assert.match(readFileSync(css, 'utf8'), /url\\("\\.\\/hand\\.woff2"\\)/);
    assert.ok(statSync(css.replace(/hand\\.css$/, 'hand.woff2')).size > 5000);
    for (const f of ['index.d.ts', 'index.d.cts', 'react.d.ts', 'react.d.cts', 'hand.LICENSE.txt', 'hands.css', 'hands.LICENSE.txt', 'la-belle-aurore.woff2', 'long-cang.woff2', 'zhi-mang-xing.woff2']) assert.ok(existsSync(css.replace(/hand\\.css$/, f)), f);
    assert.match(readFileSync(css.replace(/hand\\.css$/, 'react.js'), 'utf8'), /^['"]use client/);
  `);
  writeFileSync(join(dir, 'b.cjs'), `
    const assert = require('node:assert/strict');
    const React = require('react');
    const server = require('react-dom/server');
    const h = require('human-ink');
    const r = require('human-ink/react');
    ${check}
  `);
  sh('node a.mjs');
  sh('node b.cjs');
  console.log(`pack-check: ok (${pack.filename}, ${pack.files.length} files, ${Math.round(pack.size / 1024)} kB packed)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
