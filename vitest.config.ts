import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test files use the injected globals (describe, it, expect, vi) instead of importing
    // "vitest". On Windows a shell may spell the drive letter "c:" while Vitest resolves "C:",
    // which loads a second copy of the runner and fails every suite with "Vitest failed to find
    // the runner". Globals always come from the worker's own copy. eslint.config.js enforces it.
    globals: true,
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: [
        'src/lib/**/*.ts',
        'src/components/**/*.ts',
        'src/config/**/*.ts',
        'config/**/*.mjs',
      ],
      // WebGL scene: exercised in a real browser by tests/e2e/fallbacks.spec.ts.
      exclude: ['src/components/hero/hero-scene.ts'],
      reporter: ['text', 'html'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
