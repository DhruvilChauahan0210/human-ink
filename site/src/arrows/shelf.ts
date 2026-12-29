/*
 * The ready-made ones. vite.config.ts writes each as a file, /marks/<slug>.svg, and puts
 * them in the page; the maker takes one over by its slug. No DOM here.
 */
import { drawing, type Kind, type Pen, type Spec } from './ink-file';

export interface Made { slug: string; name: string; spec: Spec }
export type Shelf = 'arrows' | 'circles' | 'scribbles' | 'underlines' | 'waves' | 'boxes';

/** What each pen writes with on this site: base.css has the same. */
const PAINT: Record<Pen, string> = { fountain: '#1c35ae', pencil: '#1d2023', marker: '#d4001a', highlighter: '#e2fb12', brush: '#3a0716', chalk: '#f4f7ea' };

/** `size`: how far it goes, across and down. */
const made = (slug: string, name: string, kind: Kind, pen: Pen, size: [number, number], seed: number, more: Partial<Spec> = {}): Made => {
  const [w, h] = size;
  // From left to right and from the top, unless a size is negative.
  const a: [number, number] = [w < 0 ? -w : 0, h < 0 ? -h : 0];
  return { slug, name, spec: { kind, pen, a, b: [a[0] + w, a[1] + h], bend: 0, thick: 1, shake: 1, head: 1, passes: 1, seed, color: PAINT[pen], grain: true, ...more } };
};

export const SHELVES: Record<Shelf, Made[]> = {
  arrows: [
    made('hand-drawn-curved-arrow', 'Curved arrow', 'arrow', 'brush', [300, 90], 7, { bend: -0.3 }),
    made('hand-drawn-arrow-right', 'Straight arrow, right', 'arrow', 'fountain', [290, -14], 12, { bend: 0.05, thick: 1.15 }),
    made('hand-drawn-loop-arrow', 'Loop arrow', 'loop', 'marker', [300, 70], 5, { bend: -0.2 }),
    made('hand-drawn-arrow-down', 'Arrow down', 'arrow', 'pencil', [26, 210], 21, { bend: 0.14, thick: 1.5 }),
    made('hand-drawn-arrow-left', 'Arrow left', 'arrow', 'marker', [-280, 50], 9, { bend: 0.24 }),
    made('hand-drawn-swoop-arrow', 'Swoop arrow', 'arrow', 'fountain', [250, 130], 31, { bend: -0.62, thick: 1.3 }),
    made('hand-drawn-arrow-up', 'Arrow up', 'arrow', 'brush', [40, -200], 17, { bend: 0.2 }),
    made('hand-drawn-curly-arrow', 'Curly arrow', 'loop', 'pencil', [280, 96], 44, { bend: 0.24, thick: 1.5 }),
    made('hand-drawn-thick-arrow', 'Thick arrow', 'arrow', 'brush', [280, 20], 3, { bend: -0.08, thick: 1.6 }),
    made('hand-drawn-arrow-down-left', 'Arrow down and left', 'arrow', 'fountain', [-200, 150], 26, { bend: -0.36, thick: 1.2 }),
    made('hand-drawn-marker-arrow', 'Marker arrow', 'arrow', 'marker', [270, -70], 14, { bend: 0.3, thick: 1.2 }),
    made('hand-drawn-pencil-arrow', 'Pencil arrow', 'arrow', 'pencil', [290, 40], 8, { bend: -0.16, thick: 1.6 }),
  ],
  circles: [
    made('hand-drawn-circle', 'Circle', 'circle', 'fountain', [210, 200], 4, { thick: 1.2 }),
    made('hand-drawn-oval', 'Oval', 'circle', 'fountain', [330, 130], 11, { thick: 1.2 }),
    made('hand-drawn-circle-twice', 'Circle, twice round', 'circle', 'fountain', [230, 190], 6, { passes: 2 }),
    made('scribble-circle', 'Scribble circle', 'circle', 'fountain', [300, 160], 19, { passes: 3, shake: 1.5, thick: 0.8 }),
    made('red-hand-drawn-circle', 'Red marker circle', 'circle', 'marker', [230, 200], 22, { thick: 1.1 }),
    made('hand-drawn-brush-circle', 'Brush circle', 'circle', 'brush', [210, 200], 8, { thick: 1.5 }),
    made('hand-drawn-pencil-circle', 'Pencil circle', 'circle', 'pencil', [220, 200], 30, { passes: 2, thick: 1.5 }),
    made('hand-drawn-red-oval', 'Red marker oval', 'circle', 'marker', [330, 120], 41, { thick: 1 }),
  ],
  // For the page about circles.
  scribbles: [
    made('hand-drawn-spiral', 'Spiral', 'spiral', 'pencil', [210, 200], 5, { thick: 1.6 }),
    made('scribbled-in-circle', 'Scribbled-in circle', 'filled', 'pencil', [210, 200], 12, { thick: 2.3 }),
    made('scribbled-in-red-dot', 'Scribbled-in red dot', 'filled', 'marker', [150, 145], 9),
    made('hand-drawn-brush-spiral', 'Brush spiral', 'spiral', 'brush', [220, 200], 14, { thick: 0.9 }),
  ],
  underlines: [
    made('hand-drawn-underline', 'Underline', 'underline', 'marker', [290, 0], 2),
    made('hand-drawn-double-underline', 'Double underline', 'underline', 'marker', [290, 0], 15, { passes: 2, thick: 0.75 }),
    made('hand-drawn-brush-underline', 'Brush underline', 'underline', 'brush', [290, -4], 23, { thick: 1.5 }),
    made('hand-drawn-pencil-underline', 'Pencil underline', 'underline', 'pencil', [290, 0], 33, { passes: 3, thick: 1.4 }),
    made('hand-drawn-pen-underline', 'Pen underline', 'underline', 'fountain', [290, 0], 6, { thick: 1.4 }),
    made('hand-drawn-highlighter-line', 'Highlighter line', 'underline', 'highlighter', [290, 0], 18, { thick: 1.5 }),
    made('hand-drawn-thick-underline', 'Thick underline', 'underline', 'marker', [290, -3], 28, { thick: 1.8 }),
    made('hand-drawn-short-underline', 'Short underline', 'underline', 'brush', [150, -3], 37, { thick: 1.3 }),
  ],
  // For the page about underlines.
  waves: [
    made('hand-drawn-wavy-underline', 'Wavy underline', 'wave', 'marker', [290, 0], 3, { thick: 0.7 }),
    made('hand-drawn-squiggle-underline', 'Squiggle underline', 'wave', 'fountain', [290, 0], 21, { thick: 1.3, shake: 1.8 }),
    made('hand-drawn-zigzag-underline', 'Zigzag underline', 'zigzag', 'pencil', [290, 0], 11, { thick: 1.6 }),
    made('hand-drawn-swoosh-underline', 'Swoosh underline', 'swoosh', 'brush', [290, 0], 7, { thick: 0.9 }),
    made('hand-drawn-signature-underline', 'Signature underline', 'swoosh', 'fountain', [290, -20], 16, { thick: 1.1 }),
    made('hand-drawn-double-wavy-underline', 'Double wavy underline', 'wave', 'marker', [290, 0], 25, { thick: 0.55, passes: 2 }),
    made('hand-drawn-pencil-squiggle', 'Pencil squiggle', 'wave', 'pencil', [290, 0], 34, { thick: 1.8, shake: 1.4 }),
    made('hand-drawn-brush-zigzag', 'Brush zigzag', 'zigzag', 'brush', [290, 0], 19, { thick: 0.7, shake: 1.3 }),
  ],
  boxes: [
    made('hand-drawn-box', 'Box', 'box', 'pencil', [290, 150], 10, { thick: 1.6 }),
    made('hand-drawn-brackets', 'Brackets', 'bracket', 'pencil', [270, 150], 13, { thick: 1.8 }),
    made('hand-drawn-cross', 'Cross', 'cross', 'marker', [150, 140], 16, { thick: 1.2 }),
    made('hand-drawn-square', 'Square, twice round', 'box', 'fountain', [170, 160], 27, { passes: 2 }),
  ],
};
export const ALL = Object.values(SHELVES).flat();

/** The file itself, with a name for a screen reader. */
export const file = (m: Made) => drawing(m.spec, { title: `Hand-drawn ${m.name.toLowerCase()}` }).svg + '\n';

/** The markup of one shelf, or of its first few. The words round the picture are what a search engine reads. */
export function shelf(which: Shelf, base: string, few?: number): string {
  return SHELVES[which].slice(0, few).map((m) => {
    const { box } = drawing(m.spec);
    const src = `${base}marks/${m.slug}.svg`;
    return `<li data-slug="${m.slug}">` +
      `<img src="${src}" width="${box.w}" height="${box.h}" style="--w:${box.w}" alt="${alt(m)}" loading="lazy" decoding="async">` +
      `<h3>${m.name}</h3><p><a href="${src}" download="${m.slug}.svg" aria-label="${m.name}, SVG">SVG</a> <button type="button" data-png aria-label="${m.name}, PNG">PNG</button> <button type="button" data-change aria-label="Change it: ${m.name}">Change it</button></p></li>`;
  }).join('\n');
}
const TOOL: Record<Pen, string> = { fountain: 'a fountain pen', pencil: 'a pencil', marker: 'a marker', highlighter: 'a highlighter', brush: 'a brush', chalk: 'chalk' };
const alt = (m: Made) => `${/^hand/.test(m.slug) ? 'Hand-drawn ' + m.name.toLowerCase() : m.name}, drawn with ${TOOL[m.spec.pen]}`;
