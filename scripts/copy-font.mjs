// The handwriting face the notes use, beside the built library: Nanum Pen Script (SIL OFL 1.1), latin only.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
const from = 'node_modules/@fontsource/nanum-pen-script/';
mkdirSync('dist', { recursive: true });
copyFileSync(from + 'files/nanum-pen-script-latin-400-normal.woff2', 'dist/hand.woff2');
copyFileSync(from + 'LICENSE', 'dist/hand.LICENSE.txt');
writeFileSync('dist/hand.css', `/* Nanum Pen Script, SIL Open Font License 1.1: see hand.LICENSE.txt */
@font-face{font-family:"Human Ink Hand";src:url("./hand.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}
`);
