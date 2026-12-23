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

export default defineConfig({
  root: at('.'),
  base: process.env.BASE_PATH || '/',
  plugins: [include],
  resolve: { alias: { 'human-ink': at('../src/index.ts') } },
  build: { outDir: at('./dist'), emptyOutDir: true, target: 'es2022' },
  // NO_HMR: for taking pictures while someone else edits.
  server: { fs: { allow: [at('..')] }, hmr: process.env.NO_HMR ? false : undefined },
});
