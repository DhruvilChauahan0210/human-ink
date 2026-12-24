// The licences of the two handwriting faces inside skills/red-pen/scripts/sheet.js, beside it.
import { readFileSync, writeFileSync } from 'node:fs';
const faces = { 'Nanum Pen Script': 'nanum-pen-script', 'La Belle Aurore': 'la-belle-aurore' };
writeFileSync('skills/red-pen/scripts/FONTS-LICENSE.txt', Object.entries(faces).map(([name, id]) => `${name}\n\n${readFileSync(`node_modules/@fontsource/${id}/LICENSE`, 'utf8').replace(/\r/g, '').trim()}\n`).join('\n\n'));
