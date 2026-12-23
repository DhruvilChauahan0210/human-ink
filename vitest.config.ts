import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: { alias: [{ find: 'human-ink/react', replacement: at('./src/react.ts') }, { find: 'human-ink', replacement: at('./src/index.ts') }] },
  test: { include: ['tests/*.test.ts'], environment: 'jsdom' },
});
