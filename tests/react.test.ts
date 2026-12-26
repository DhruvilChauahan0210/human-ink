import { StrictMode, act, createElement as e, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Arrow, Ink, Write } from '../src/react';
import { inks, layout, motion, page, place } from './dom';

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

test('onDone: the latest one, once for a mark and its note, though StrictMode draws twice', async () => {
  const $ = page('<div id="root"></div>');
  const root = createRoot($('#root'));
  const calls: string[] = [];
  motion.reduced = true;
  const App = ({ n }: { n: number }) => {
    const [a, b] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)];
    const say = (s: string) => () => void calls.push(s + n);
    return e('p', null,
      e(Ink, { type: 'circle', note: 'hi', onDone: say('ink'), noteOptions: { onDone: say('note') } }, 'one'),
      e('b', { ref: a }, 'a'), e('b', { ref: b }, 'b'), e(Arrow, { from: a, to: b, onDone: say('arrow') }),
      e(Write, { children: 'words', onDone: say('write') }));
  };
  await act(async () => root.render(e(StrictMode, null, e(App, { n: 1 }))));
  expect(calls.sort()).toEqual(['arrow1', 'ink1', 'note1', 'write1']);
  const kept = inks();
  await act(async () => root.render(e(StrictMode, null, e(App, { n: 2 }))));
  expect(inks()).toEqual(kept);
  expect(calls).toHaveLength(4);
  // Another option is another mark, and that one is drawn to its end too.
  await act(async () => root.render(e(StrictMode, null, e(Ink, { type: 'circle', onDone: () => void calls.push('red'), color: 'red' }, 'one'))));
  await act(async () => root.render(e(StrictMode, null, e(Ink, { type: 'circle', onDone: () => void calls.push('blue'), color: 'blue' }, 'one'))));
  expect(calls.slice(4)).toEqual(['red', 'blue']);
  await act(async () => root.unmount());
  motion.reduced = false;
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
