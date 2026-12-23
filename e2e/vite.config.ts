import { defineConfig } from 'vite';

// A path from a file: URL, without node:url, which the tsconfig has no types for.
const at = (p: string) => decodeURIComponent(new URL(p, import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:)/, '');

export default defineConfig({
  root: at('./fixtures'),
  cacheDir: at('../node_modules/.vite-e2e'),
  resolve: {
    alias: [
      { find: /^human-ink\/react$/, replacement: at('../src/react.ts') },
      { find: /^human-ink$/, replacement: at('../src/index.ts') },
    ],
  },
  // Known up front, so the first test does not reload the page half way.
  optimizeDeps: { include: ['react', 'react-dom/client', 'svg-scroll-draw/annotate', 'svg-scroll-draw/progress'] },
  server: { port: 3241, strictPort: true, hmr: false, fs: { allow: [at('..')] } },
});
