---
name: human-ink
description: Make a website look less AI-generated and more human with a few hand-drawn pen marks (circles, underlines, highlights, arrows, handwritten notes) that draw themselves on scroll. Use when someone says a page looks generic, templated, soulless, "like AI made it" or like every other landing page, asks for personality or a human touch, or asks for hand-drawn, sketched, handwritten or annotated details, arrows or margin notes. For landing pages, pricing, portfolios, launch and about pages. Not for legal text, checkout forms, dashboards or dense docs.
---

# Human Ink

People mark up what they care about. Generated pages treat everything the same. Your job is to find the few things on this page a person would point at, and mark only those.

## When not to

Leave these alone: legal and policy text, checkout and other forms, dashboards and data tables, dense documentation, error and warning states, anything about health, money lost or grief. If the page already has a strong hand-made style, ink may only clutter it. Say so.

## First, fix the page

Ink cannot rescue empty copy. Before adding any, look for these and fix them, or tell the owner:

- A headline that would fit any company. Say what this product does, for whom.
- Three identical cards. Make the important one bigger, or turn them into a sentence.
- Small capitals labels above every heading, gradients, emoji as icons. Take them out.
- Claims with nothing behind them. Replace with something specific and true, or cut.

Keep the owner's facts. If a fix needs a fact you do not have, ask.

## How much

- At most one mark per screenful. About three to five on a whole page. Zero is fine.
- Never two of the same kind in a row.
- A mark with a note or an arrow on it counts as one.
- If everything is marked, nothing is.

## Choose what to mark

Read the whole page as a visitor. In each section ask: if I were showing this to a friend, what one thing would I put my finger on? If nothing comes to mind, leave that section clean. Mark meaning, not decoration: the price, the catch that is not there, the one step that matters.

| Mark | Use it for | Not for |
|---|---|---|
| `circle` | one number or word | a phrase that wraps |
| `underline` | a phrase to remember | a link, or text beside links |
| `highlight` | the line a skim reader must catch; under light text it is a tint | whole paragraphs |
| arrow | joining a thing to the action | pointing at what is already obvious |
| note | what the typed copy is too stiff to say | repeating the copy |
| `strike` | a real change of price or wording | a made-up "was" price |

`box`, `bracket` and `cross` exist too. Bracket suits a short block of lines. Use them rarely.

## Write the note

Three to seven words. Lower case is fine. Specific and true. Answer a doubt the reader has at that exact spot: is there a catch, how long does it take, who reads this?

- Good, if true: "yes, that's the whole price", "goes to my inbox, not a queue", "you can skip this one"
- Bad: "amazing!", "game changer", "trusted by thousands", "click here"

**Never invent** facts, numbers, names, guarantees, discounts or reviews. A note reads as the owner's own voice, so a false one is a lie in their handwriting. Use only what the page or the owner says. Otherwise ask, or leave the note out. List every note you wrote so they can check it.

## Choose the pen

One pen for the whole page, chosen for what the page is about, not for show. Set it with `pen`.

| Pen | Fits |
|---|---|
| `ink` (default) | most pages |
| `fountain` | stationery, books, law, anything formal |
| `pencil` | architects, drafts, schools, technical drawing |
| `marker` | shops, workshops, bold type |
| `brush` | music, food, events; needs large type |
| `chalk` | dark backgrounds only |

If unsure, keep the default. Chalk on white and marker on black do not show.

## Colour and room

- One pen colour for the page, one that contrasts with the brand colour as well as the background. Blue brand: red pen. Red brand: blue pen. Highlighter yellow may join it.
- A note needs real empty space. It changes sides to stay on the screen, but does not know about your other text: beside a word in mid-sentence it covers the rest of the line. Mark the end of a line, or use `side: 'top'` or `'bottom'` with margin there.
- On a phone a side note usually lands below, about 64px down. Leave margin for it.
- A circle reaches past its word. If it feels tight or loose, set `padding: [3, 6]` (top and bottom, sides).
- An ancestor with `overflow: hidden` cuts ink off.

## Steps

1. `npm install human-ink`
2. Import `human-ink/hand.css` once, for the handwriting font. With a `pen` other than the default, import `human-ink/hands.css` instead.
3. Set the pen colour, then add the marks. Wrap only the words you mean in a `span`.
4. Look at the page at 390 and 1440 pixels wide, scrolled to every mark. Nothing may cover text.
5. Remove one mark: the weakest.
6. Tell the owner what you marked, why, and the exact words of each note.

```css
:root { --ink: #d92b14; --ink-highlight: #ffe14d; }
```

### HTML attributes

```html
<p>One payment of <span data-ink="circle" data-ink-note="yes, that's all of it" data-ink-side="right">$12</span></p>

<script type="module">
  import 'human-ink/hand.css';
  import { inkAll } from 'human-ink';
  inkAll();
</script>
```

This needs a bundler such as Vite. Attributes: `data-ink` (the mark), `data-ink-note`, `data-ink-side`, `data-ink-size`, `data-ink-color`, `data-ink-pen`. A note works without a mark. For any other option use JavaScript.

### JavaScript

```js
import 'human-ink/hand.css';
import { circle, underline, highlight, strike, arrow, note } from 'human-ink';

circle('#price');
note('#price', "yes, that's all of it", { side: 'right' });
underline('#promise');
arrow('#plan', '#buy', { bend: 0.3 });
```

Targets are a selector or an element. A selector marks the first match. Every call returns `{ seek, replay, hide, show, remove }`; call `remove()` when a single-page app leaves the view.

### React and Next.js

Import `human-ink/hand.css` once, in `app/layout.tsx` for Next.js. `human-ink/react` already has `'use client'`, so `<Ink>` works inside a server component. `<Arrow>` takes refs, so the component that uses it must be a client one.

```jsx
import { Ink } from 'human-ink/react';

<p>One payment of <Ink type="circle" note="yes, that's all of it" side="right">$12</Ink></p>
```

```jsx
'use client';
import { useRef } from 'react';
import { Arrow } from 'human-ink/react';

export function Buy() {
  const price = useRef(null);
  const button = useRef(null);
  return (
    <div>
      <b ref={price}>$12</b>
      <a ref={button} href="/buy">Buy it</a>
      <Arrow from={price} to={button} />
    </div>
  );
}
```

Extra note options go in `noteOptions={{ distance: 40 }}`.

## Options

- Any ink: `pen`, `color`, `width` (of the ink, px), `roughness` (0 ruler, 1 person), `seed`.
- When it draws: `draw` (`auto`, `scroll`, `view`, `manual`), `start` (`'top 88%'`), `end` (`'top 55%'`), `once` (true), `duration` (ms), `delay` (ms), `onDone` (a function, called once, when it is first drawn to its end). `auto` follows the scroll, or draws by itself on the first screen.
- Marks: `padding`, `passes`, `multiline`, `brackets`.
- Arrows: `fromSide`, `toSide`, `bend`, `loop`, `gap`, `head`, `within`.
- Notes: `side`, `arrow` (true), `distance`, `shift`, `tilt`, `size` (26 to 44, from the text it points at), `font`, `maxWidth` (220), `decorative`, `bend`, `loop`, `gap`, `head`. `\n` starts a new line.
- `setInk(false)` takes all ink off the page, `setInk(true)` puts it back.
- `sketch(target, paths, { viewBox, pen, width })` draws your own lines: path data of absolute `M` and `C`. For a signature or a small drawing, never for text.

The defaults are good. Change one only when you can see why.

## Accessibility

- Screen readers read notes, but not marks or arrows. Set `decorative: true` only if a note says nothing new.
- The page must make sense with ink off. Never put a price, condition or instruction only in a note.
- A struck price needs words too: `<del>$20</del> now $12`, not a line alone.
- To note a button or link, target the whole element, not a `span` inside it, or the note joins its name.
- Reduced motion is handled: ink appears already drawn.
