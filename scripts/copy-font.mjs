// The handwriting face the notes use, beside the built library: Nanum Pen Script (SIL OFL 1.1), latin only.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const from = 'node_modules/@fontsource/nanum-pen-script/';
mkdirSync('dist', { recursive: true });
copyFileSync(from + 'files/nanum-pen-script-latin-400-normal.woff2', 'dist/hand.woff2');
copyFileSync(from + 'LICENSE', 'dist/hand.LICENSE.txt');
writeFileSync('dist/hand.css', `/* Nanum Pen Script, SIL Open Font License 1.1: see hand.LICENSE.txt */
@font-face{font-family:"Human Ink Hand";src:url("./hand.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}
`);

// hands.css: the plain hand, and the ones the other pens write in. A browser fetches only those a page uses.
const hands = { 'La Belle Aurore': 'la-belle-aurore', 'Long Cang': 'long-cang', 'Zhi Mang Xing': 'zhi-mang-xing' };
let css = '/* SIL Open Font License 1.1: see hands.LICENSE.txt */\n@import "./hand.css";\n';
let licence = '';
for (const [name, id] of Object.entries(hands)) {
  const dir = `node_modules/@fontsource/${id}/`;
  copyFileSync(`${dir}files/${id}-latin-400-normal.woff2`, `dist/${id}.woff2`);
  css += `@font-face{font-family:"${name}";src:url("./${id}.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}\n`;
  licence += `${name}\n\n${readFileSync(`${dir}LICENSE`, 'utf8').trim()}\n\n\n`;
}
writeFileSync('dist/hands.css', css);
writeFileSync('dist/hands.LICENSE.txt', licence);
