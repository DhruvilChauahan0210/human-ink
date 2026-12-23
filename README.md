![The same page twice: as generated, and with a few pen marks on it](https://raw.githubusercontent.com/DhruvilChauahan0210/human-ink/main/docs/before-after.png)

# Human Ink

Make your AI-built site look human. Circles, underlines, arrows and handwritten notes that draw themselves as the page scrolls.

[See it on a page](https://human-ink.pages.dev)

## Install

```sh
npm install human-ink
```

Or give your coding agent the skill. It covers where ink helps, where it does not, and how little to use:

```sh
npx skills add DhruvilChauahan0210/human-ink
```

## Use it

### In HTML

```html
<p>One payment of <span data-ink="circle" data-ink-note="yes, that's all of it" data-ink-side="right">$12</span></p>

<script type="module">
  import 'human-ink/hand.css';
  import { inkAll } from 'human-ink';
  inkAll();
</script>
```

`data-ink-color` sets the colour and `data-ink-size` the size of the note. Without a bundler, load both files from a CDN:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/human-ink/dist/hand.css">
<script type="module">
  import { inkAll } from 'https://esm.sh/human-ink';
  inkAll();
</script>
```

### In JavaScript

```js
import 'human-ink/hand.css';
import { circle, underline, arrow, note } from 'human-ink';

circle('#price');
note('#price', "yes, that's all of it", { side: 'right' });
underline('#promise', { color: '#1c44c4' });
arrow('#plan', '#buy');
```

Pass a selector or an element. You get back `{ seek, replay, hide, show, remove }`.

### In React

```jsx
import 'human-ink/hand.css';
import { Ink } from 'human-ink/react';

<p>One payment of <Ink type="circle" note="yes, that's all of it" side="right">$12</Ink></p>
```

`<Arrow from={ref} to={ref} />` joins two refs, and `<Write>` writes its own text by hand. All three render on the server and add the ink after mount.

## The marks

| Function | `data-ink` | React `type` | Good for |
|---|---|---|---|
| `circle` | `circle` | `circle` | one number or word |
| `underline` | `underline` | `underline` | a phrase to remember |
| `highlight` | `highlight` | `highlight` | the line a skim reader must catch, on a light background |
| `box` | `box` | `box` | a short label |
| `bracket` | `bracket` | `bracket` | a few lines that belong together |
| `strike` | `strike` | `strike` | an old price or wording |
| `cross` | `cross` | `cross` | something ruled out |

## Notes and arrows

`note(target, text, options)` writes beside an element and draws an arrow to it. If the note would leave the screen it moves to another side. It cannot see your other text, so leave it some room and check the page at phone width.

`arrow(from, to, options)` joins two elements and follows them when the layout changes. `write(target)` turns an element's own text into handwriting, where it stands.

## Options

All optional.

| For | Options |
|---|---|
| All ink | `color`, `seed`; `width` and `roughness` for the pen |
| When it draws | `draw` (`auto`, `scroll`, `view`, `manual`), `start`, `end`, `once`, `duration`, `delay` |
| Marks | `padding`, `passes`, `multiline`, `brackets` |
| Arrows | `fromSide`, `toSide`, `bend`, `loop`, `gap`, `head`, `within` |
| Notes | `side`, `arrow`, `distance`, `shift`, `tilt`, `size`, `font`, `maxWidth`, `decorative`, and an arrow's `bend`, `loop`, `gap`, `head` |

By default ink follows the scroll, and anything on the first screen draws by itself. The types carry a line on each option.

Set the look for a whole page in CSS:

```css
:root {
  --ink: #de2d17;
  --ink-highlight: #ffe14d;
  --ink-font: "Human Ink Hand", cursive;
}
```

## Before and after

```js
import { setInk } from 'human-ink';

setInk(false); // all ink off
setInk(true);  // and back
```

## Accessibility

- Screen readers read notes. Marks and arrows are hidden from them. Use `decorative: true` for a note that says nothing new.
- Keep anything essential in the page's own text, so it still makes sense with the ink off.
- With `prefers-reduced-motion`, ink is there from the start and nothing moves.

## How it works

Each mark is a path laid over your element, turned into the outline a pen would leave: thin where it lands and lifts, heavier in the curves, a little unsteady. The scroll position sets how much of that outline is painted. When the layout changes, the mark is measured and drawn again in its new place.

## Credits

- Built on [svg-scroll-draw](https://github.com/DhruvilChauahan0210/ink-scroll), by the same author. Its scroll engine moves the pen.
- The handwriting is [Nanum Pen Script](https://fonts.google.com/specimen/Nanum+Pen+Script), under the SIL Open Font License 1.1.
- The idea of sketched annotations on the web owes a lot to [Rough Notation](https://github.com/rough-stuff/rough-notation).

MIT licensed.
