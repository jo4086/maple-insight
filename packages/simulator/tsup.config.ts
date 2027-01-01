import { resolve } from 'path';

import alias from 'esbuild-plugin-alias';
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'stat/index': 'src/stat/index.ts',
    'symbol/index': 'src/symbol/index.ts',
    'epic-dungeon/index': 'src/epic-dungeon/index.ts',
    'exp-coupon/index': 'src/exp-coupon/index.ts',
    'level-exp/index': 'src/level-exp/index.ts',
    'monster-park/index': 'src/monster-park/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  outDir: 'dist',
  clean: true,
  skipNodeModulesBundle: true,
  esbuildPlugins: [
    alias({
      '@': resolve(__dirname, 'src'),
    }),
  ],
});
