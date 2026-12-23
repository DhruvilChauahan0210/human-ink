import { defineConfig } from 'tsup';

const shared = {
  format: ['esm', 'cjs'] as ('esm' | 'cjs')[],
  dts: true,
  target: 'es2020' as const,
  minify: true,
  external: ['react', 'svg-scroll-draw'],
};

export default defineConfig([
  { ...shared, entry: { index: 'src/index.ts' } },
  {
    ...shared,
    entry: { react: 'src/react.ts' },
    // The React entry loads the main one instead of carrying a copy: both must share one ink switch.
    esbuildPlugins: [
      {
        name: 'one-core',
        setup(build) {
          const ext = build.initialOptions.format == 'cjs' ? '.cjs' : '.js';
          build.onResolve({ filter: /^\.\/index$/ }, () => ({ path: './index' + ext, external: true }));
        },
      },
    ],
  },
]);
