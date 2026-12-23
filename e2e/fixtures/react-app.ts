import { createElement as h, StrictMode, useRef, useState } from 'react';
// Not react.ts: Vite would take that for the package 'react'.
import { createRoot } from 'react-dom/client';
import { Arrow, Ink, Write, type MarkType } from 'human-ink/react';

function App() {
  const [on, setOn] = useState(true);
  const [n, setN] = useState(0);
  const [type, setType] = useState<MarkType>('circle');
  const from = useRef<HTMLSpanElement>(null);
  const to = useRef<HTMLSpanElement>(null);
  const button = (id: string, onClick: () => void) => h('button', { id, onClick, type: 'button' }, id);
  return h('div', null,
    button('toggle', () => setOn(!on)),
    button('count', () => setN(n + 1)),
    button('type', () => setType('box')),
    h('output', null, n),
    on && h('section', null,
      h('p', null, 'It costs ', h(Ink, { type, note: 'really', side: 'right', id: 'price', duration: 100 }, `$${12 + n}`), ' a month'),
      h('div', { className: 'row' }, h('span', { ref: from }, 'here'), h('span', { ref: to }, 'there')),
      h(Arrow, { from, to, duration: 100 }),
      h(Write, { duration: 100, id: 'written', children: `back in ${n + 5} minutes` }),
    ),
  );
}

createRoot(document.getElementById('root')!).render(h(StrictMode, null, h(App)));
