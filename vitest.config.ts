import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts', 'target-app/test/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.ts', 'target-app/src/**/*.ts'],
      reporter: ['text', 'lcov'],
    },
  },
});
