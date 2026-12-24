import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
  plugins: [include, first],
  resolve: { alias: { 'human-ink': at('../src/index.ts') } },
  build: { outDir: at('./dist'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: [at('./index.html'), at('./rough-notation.html')] } },
  // NO_HMR: for taking pictures while someone else edits.
  server: { fs: { allow: [at('..')] }, hmr: process.env.NO_HMR ? false : undefined },
});
