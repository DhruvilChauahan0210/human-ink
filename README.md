<a href="https://human-ink-ui.vercel.app">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/DhruvilChauahan0210/human-ink/main/docs/human-ink.png">
    <img src="https://raw.githubusercontent.com/DhruvilChauahan0210/human-ink/main/docs/human-ink.webp" width="100%" alt="Five invented websites side by side, while the word human is written across all of them in chalk, fountain pen, brush, pencil and marker">
  </picture>
</a>

# Human Ink

Circles, underlines, arrows and handwritten notes for your web page, drawn with a pen as the page scrolls.

[See it on a page](https://human-ink-ui.vercel.app) · [Examples](#examples) · [Compared with Rough Notation](https://human-ink-ui.vercel.app/rough-notation)

## Try it

Save this as `index.html` and open it. There is nothing to install.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/human-ink@0.2/dist/hand.css">

<h1 style="margin: 25vh 10vw; font: 700 12vmin/1.5 system-ui">
  Coffee is<br>
  <span data-ink="circle" data-ink-note="cake is extra">free</span>
</h1>

<script type="module">
  import { inkAll } from 'https://esm.sh/human-ink@0.2';
  inkAll();
</script>
```

## Install

```sh
npm install human-ink
```

Or give your coding agent the skill. It covers where ink helps, where it does not, and how little to use:

```sh
npx skills add DhruvilChauahan0210/human-ink
```

## Red pen

Your coding agent reads your page like a strict teacher, marks it by hand, gives it a score, and then fixes it.

<img src="https://raw.githubusercontent.com/DhruvilChauahan0210/human-ink/main/docs/red-pen.webp" width="100%" alt="Two pages of an invented bike shop. The first, purple and vague, is marked in red pen: Elevate is crossed out, solutions is circled, a line of small print has the note THIS is your headline, and the score is 3 out of 10. The second says: Leave your bike before ten. Ride it home tomorrow. It gets 9 out of 10.">

```sh
npx skills add DhruvilChauahan0210/human-ink --skill red-pen
```

Then ask:

```text
/red-pen localhost:3000
/red-pen https://example.com, and then fix it
```

You get a picture, and a web page where the pen writes it out in front of you. With ffmpeg installed you can have a film as well.

- It uses the Chrome, Edge, Brave or Chromium you already have, with an empty profile of its own. Nothing else to install but Node 20, and no keys.
- Notes go in the empty parts of the page, not over your words. A page with no room gets a margin.
- The score is five questions, two points each: is it clear, is it specific, is there one next step, is it yours, is it easy to read. [The whole skill](https://github.com/DhruvilChauahan0210/human-ink/blob/main/skills/red-pen/SKILL.md) is one page.
- When it fixes a page it may use only the facts that are already there. [Both pages above](https://github.com/DhruvilChauahan0210/human-ink/tree/main/examples/red-pen) are in the examples.

## Examples

| | Code | Open in StackBlitz |
|---|---|---|
| Plain HTML | [examples/html](https://github.com/DhruvilChauahan0210/human-ink/tree/main/examples/html) | [Run it](https://stackblitz.com/github/DhruvilChauahan0210/human-ink/tree/main/examples/html) |
| React and Vite | [examples/react-vite](https://github.com/DhruvilChauahan0210/human-ink/tree/main/examples/react-vite) | [Run it](https://stackblitz.com/github/DhruvilChauahan0210/human-ink/tree/main/examples/react-vite) |
| Next.js | [examples/nextjs](https://github.com/DhruvilChauahan0210/human-ink/tree/main/examples/nextjs) | `npm install`, then `npm run dev` |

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

`data-ink-pen` picks a pen, `data-ink-color` sets the colour and `data-ink-size` the size of the note. This one needs a bundler such as Vite; the page under [Try it](#try-it) does not.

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

## Pens

Every mark, arrow and note takes a `pen`. Without one you get the plain ink.

```js
import 'human-ink/hands.css'; // the handwriting of every pen

circle('#price', { pen: 'brush' });
note('#price', 'ask for Mina', { pen: 'fountain', side: 'right' });
```

| `pen` | What it leaves | Suits |
|---|---|---|
| `ink` | an even felt pen, the default | anything |
| `fountain` | thin going up, thick coming down, ink pooling where it slows | stationery, books, law |
| `pencil` | soft graphite in layers, lighter at the edges | architects, drafts, schools |
| `marker` | a fat, even line that multiplies with the page | shops, workshops, posters |
| `brush` | hairs that split and run dry | music, food, events |
| `chalk` | dust, on a dark page | menus, cafes, blackboards |

In HTML it is `data-ink-pen="brush"`, in React `pen="brush"`. A pen brings its own colour, and `color` or `--ink` changes it. One pen to a page looks like one person.

`sketch(target, paths, options)` draws your own lines with any pen: path data made of absolute `M` and `C`, one string to a stroke.

```js
sketch('#logo', 'M10 60C40 10 80 10 110 60', { pen: 'brush', viewBox: [120, 80], width: 8 });
```

`viewBox` is the size of the box you drew in. It is scaled to the element's width.

## Notes and arrows

`note(target, text, options)` writes beside an element and draws an arrow to it. If the note would leave the screen it moves to another side. It cannot see your other text, so leave it some room and check the page at phone width.

`arrow(from, to, options)` joins two elements and follows them when the layout changes. `write(target)` turns an element's own text into handwriting, where it stands.

## Options

All optional.

| For | Options |
|---|---|
| All ink | `pen`, `color`, `seed`; `width` and `roughness` for the pen |
| When it draws | `draw` (`auto`, `scroll`, `view`, `manual`), `start`, `end`, `once`, `duration`, `delay` |
| Marks | `padding`, `passes`, `multiline`, `brackets` |
| Arrows | `fromSide`, `toSide`, `bend`, `loop`, `gap`, `head`, `within` |
| `sketch` | `viewBox` |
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

Each mark is a path laid over your element, turned into the outline a pen would leave: thin where it lands and lifts, heavier in the curves, a little unsteady. The other pens lay down a bundle of finer strands in the same way, and an SVG filter adds the tooth of the paper. The scroll position sets how much of that outline is painted. When the layout changes, the mark is measured and drawn again in its new place.

## Credits

- Built on [svg-scroll-draw](https://github.com/DhruvilChauahan0210/ink-scroll), by the same author. Its scroll engine moves the pen.
- The handwriting is [Nanum Pen Script](https://fonts.google.com/specimen/Nanum+Pen+Script). The other pens write in [La Belle Aurore](https://fonts.google.com/specimen/La+Belle+Aurore), [Long Cang](https://fonts.google.com/specimen/Long+Cang) and [Zhi Mang Xing](https://fonts.google.com/specimen/Zhi+Mang+Xing). All are under the SIL Open Font License 1.1.
- The idea of sketched annotations on the web owes a lot to [Rough Notation](https://github.com/rough-stuff/rough-notation). [How the two differ](https://human-ink-ui.vercel.app/rough-notation).

## From the same maker

[svg-scroll-draw](https://svg-scroll-draw.vercel.app) draws any SVG as you scroll ([code](https://github.com/DhruvilChauahan0210/ink-scroll)).

MIT licensed.
