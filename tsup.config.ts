import { defineConfig, type Options } from 'tsup';

// The `build` script empties `dist` first: the two builds run at once, so neither may clean.
const shared: Options = { format: ['esm', 'cjs'], target: 'es2020', clean: false };

export default defineConfig([
  {
    ...shared,
    entry: { index: 'src/index.ts', styles: 'src/styles.css' },
    dts: { entry: { index: 'src/index.ts' } },
    // esbuild drops module directives while bundling, so it is re-added here.
    banner: { js: '"use client";' },
  },
  // Without the directive, so a server can call these functions.
  { ...shared, entry: { server: 'src/server.ts' }, dts: true },
]);
