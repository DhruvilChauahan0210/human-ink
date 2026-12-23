import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** `<!-- include: hero -->` in index.html is src/sections/hero.html; `{{SKILL}}` is the skill file, escaped. */
const include: Plugin = {
  name: 'include',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replace(/<!-- include: ([\w-]+) -->/g, (_, n) => readFileSync(at(`./src/sections/${n}.html`), 'utf8'))
        .replace('{{SKILL}}', () =>
          readFileSync(at('../skills/human-ink/SKILL.md'), 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;'),
        ),
  },
  configureServer(s) {
    s.watcher.add([at('./src/sections'), at('../skills')]);
    s.watcher.on('change', (f) => /\.(html|md)$/.test(f) && s.ws.send({ type: 'full-reload' }));
  },
};

export default defineConfig({
  root: at('.'),
  base: process.env.BASE_PATH || '/',
  plugins: [include],
  resolve: { alias: { 'human-ink': at('../src/index.ts') } },
  build: { outDir: at('./dist'), emptyOutDir: true, target: 'es2022' },
  server: { fs: { allow: [at('..')] } },
});
