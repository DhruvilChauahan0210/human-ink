import { StrictMode, act, createElement as e, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Arrow, Ink, Write } from '../src/react';
import { inks, layout, page, place } from './dom';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(layout);
afterEach(() => void vi.restoreAllMocks());

function App({ note = 'hello', words = 'by hand' }) {
  const [a, b] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)];
  return e('div', null,
    e(Arrow, { from: a, to: b, draw: 'manual' }),
    e('p', null, 'One ', e(Ink, { type: 'highlight', note, className: 'x', draw: 'manual' }, 'two'), ' three'),
    e(Ink, { type: 'strike', as: 'del', draw: 'manual' }, 'four'),
    e('b', { ref: a }, 'from'), e('b', { ref: b }, 'to'),
    e(Write, { children: words, draw: 'manual' }),
  );
}

test('mounts, updates and unmounts in StrictMode with nothing left over', async () => {
  const $ = page('<div id="root"></div>');
  const errors = vi.spyOn(console, 'error');
  const root = createRoot($('#root'));
  const render = (props = {}) => act(async () => root.render(e(StrictMode, null, e(App, props))));
  await render();
  // Highlight, its note's arrow, strike, arrow: one each, though effects ran twice.
  expect(inks()).toHaveLength(4);
  expect(document.querySelectorAll('.human-ink-note')).toHaveLength(1);
  const kept = inks();
  await render();
  expect(inks()).toEqual(kept);
  await render({ note: 'bye', words: 'other words' });
  expect(inks()).toHaveLength(4);
  expect(document.querySelectorAll('.human-ink-note')).toHaveLength(1);
  expect($('.human-ink-note').textContent).toBe('bye');
  expect($('#root').textContent).toContain('other words');
  expect($('#root').textContent).not.toContain('by hand');
  await render({ note: '' });
  expect(document.querySelectorAll('.human-ink-note')).toHaveLength(0);
  await act(async () => root.unmount());
  expect(document.body.innerHTML).toBe('<div id="root"></div>');
  expect(errors).not.toHaveBeenCalled();
});

test('taking only the marked element away takes its ink along', async () => {
  const $ = page('<div id="root"></div>');
  const root = createRoot($('#root'));
  await act(async () => root.render(e('p', null, 'a ', e(Ink, { type: 'circle', note: 'hi', draw: 'manual' }, 'b'))));
  expect(inks()).toHaveLength(2);
  place($('p span'), 1, 1, 1, 1);
  await act(async () => root.render(e('p', null, 'a ')));
  expect($('#root').innerHTML).toBe('<p>a </p>');
  await act(async () => root.unmount());
});
