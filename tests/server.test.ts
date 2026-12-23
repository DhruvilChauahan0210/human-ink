// @vitest-environment node
import { createElement as e } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';

test('without a DOM both entries load, do nothing and render the children', async () => {
  expect(typeof document).toBe('undefined');
  const h = await import('../src/index');
  const r = await import('../src/react');
  for (const ink of [h.circle('#a'), h.arrow('#a', '#b'), h.note('#a', 'x'), h.write('#a')]) {
    ink.seek(1);
    ink.replay();
    ink.remove();
  }
  expect(h.inkAll()).toEqual([]);
  h.setInk(false);
  h.setInk(true);
  expect(renderToString(e(r.Ink, { type: 'circle', note: 'hello', className: 'x' }, '$12'))).toBe('<span class="x">$12</span>');
  expect(renderToString(e(r.Write, { children: 'by hand', as: 'p' }))).toBe('<p>by hand</p>');
  expect(renderToString(e(r.Arrow, { from: { current: null }, to: { current: null } }))).toBe('');
});
