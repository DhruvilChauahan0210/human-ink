# Changelog

The section of a version is also the text of its GitHub release.

## 0.3.0

New

- `onDone`, on every mark, arrow, note and sketch, and on `<Ink>`, `<Arrow>` and `<Write>`: called once, when it is first drawn to its end. With `inkAll()` each element sends one `ink-done` event, when its mark and its note are both drawn.

Changed

- A highlight under light text is now a tint (35% of the yellow), where it was solid yellow and hard to read. A `color` or `--ink-highlight` of your own is used as it is.
- A highlight, and any `marker` ink, changes with the theme: with the system setting, or a class, `data-theme`, `data-mode` or `data-bs-theme` on anything round it.
- A scrolling panel with no `position` gets `position: relative` in its `style` while there is ink in it. `remove()` gives it back.
- `remove()` on a `sketch` now gives the element its own `position` back.
- One mark is 12.9 kB with everything it needs (was 12.2), all of the library 16.5 kB (was 15.6), minified and gzipped.

Fixed

- Ink in a scrolling panel with no `position` stayed behind when the panel scrolled. Also when the panel fills up later.
- Ink did not follow what was put in above it in a panel of a fixed height.
- Inside an element that is turned or mirrored, ink was beside its words. Now it is right, except near 45 degrees, where its size is a guess, and in 3D.
- A highlight round a word that was circled first moved the circle.
- In Safari's engine, a mark drawn before a web font was in stayed the size of the first font.
- On paper, marks were where they are on the screen. They are measured again for the page.
- `sketch` on a picture showed nothing. It now draws over it.

## 0.2.0 and before

See the [releases](https://github.com/DhruvilChauahan0210/human-ink/releases).
