import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Generous on purpose: the suite must not depend on how busy the machine is.
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 60_000, hookTimeout: 60_000 },
});
