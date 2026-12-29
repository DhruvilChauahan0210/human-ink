import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { data, list } from './src/arrows/questions';
import { ALL, file, shelf, type Shelf } from './src/arrows/shelf';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** `<!-- include: hero -->` in index.html is src/sections/hero.html. */
const include: Plugin = {
  name: 'include',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replace(/<!-- include: ([\w-]+) -->/g, (_, n) => readFileSync(at(`./src/sections/${n}.html`), 'utf8')),
  },
  configureServer(s) {
    s.watcher.add(at('./src/sections'));
    s.watcher.on('change', (f) => /\.html$/.test(f) && s.ws.send({ type: 'full-reload' }));
  },
};

/** `<!-- shelf: arrows -->` is the ready-made arrows, `<!-- shelf: circles 4 -->` the first four circles; each is a file of its own too, so that a picture search can find it. */
const shelves: Plugin = {
  name: 'shelves',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!-- shelf: (\w+)(?: (\d+))? -->/g, (_, n, few) => shelf(n as Shelf, process.env.BASE_PATH || '/', few && +few)).replace(/<!-- questions: (\w+) -->/, (_, n) => list(n)).replace(/<!-- faq: (\w+) -->/, (_, n) => data(n)) },
  configureServer(s) {
    s.middlewares.use((req, res, next) => {
      const m = ALL.find((q) => req.url?.split('?')[0].endsWith(`/marks/${q.slug}.svg`));
      if (!m) return next();
      res.setHeader('Content-Type', 'image/svg+xml');
      res.end(file(m));
    });
  },
  generateBundle() {
    for (const m of ALL) this.emitFile({ type: 'asset', fileName: `marks/${m.slug}.svg`, source: file(m) });
  },
};

/** The typefaces of the opening screen, asked for with the page; and the page is first shown with its first ink on it. */
const OPENING = [/^caprasimo-latin-4.*2$/, /^anton-latin-4.*2$/, /^newsreader-latin-standard-(normal|italic).*2$/, /^familjen-grotesk-latin-w.*2$/, /^archivo-latin-wdth.*2$/, /^hanken-grotesk-latin-w.*2$/];
const first: Plugin = {
  name: 'first',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { bundle, path }) => {
      if (path != '/index.html') return;
      const files = Object.keys(bundle ?? {});
      const tags = OPENING.flatMap((want) => {
        const found = files.filter((f) => want.test(f.split('/').pop()!));
        if (!found.length) throw new Error(`No typeface like ${want}`);
        return found;
      }).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `${process.env.BASE_PATH || '/'}${f}` }, injectTo: 'head-prepend' as const }));
      return { html: html.replace('<script type="module"', '<script type="module" blocking="render"'), tags };
    },
  },
};

export default defineConfig({
  root: at('.'),
  base: process.env.BASE_PATH || '/',
  plugins: [include, shelves, first],
  resolve: { alias: { 'human-ink': at('../src/index.ts') } },
  build: { outDir: at('./dist'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: [at('./index.html'), at('./rough-notation.html'), at('./hand-drawn-arrows.html'), at('./hand-drawn-circles.html'), at('./hand-drawn-underlines.html')] } },
  // NO_HMR: for taking pictures while someone else edits.
  server: { fs: { allow: [at('..')] }, hmr: process.env.NO_HMR ? false : undefined },
});
