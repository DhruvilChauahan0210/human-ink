# Red pen: one page, before and after

An invented bike shop. `before.html` is the page it usually gets, and `after.html` is the page after the red pen. Every fact in the second one was already in the small print of the first.

From this folder:

```sh
RED=../../skills/red-pen/scripts/red-pen.mjs
node $RED look before.html --out before && cp before.marks.json before/marks.json && node $RED mark before/marks.json
node $RED look after.html --out after && cp after.marks.json after/marks.json && node $RED mark after/marks.json
node $RED pair before after --out before-after.png
```

The typeface is Archivo, under the SIL Open Font License: see `archivo.LICENSE.txt`.
