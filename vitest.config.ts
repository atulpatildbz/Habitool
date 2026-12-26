import { defineConfig } from 'vitest/config';
import { iconNodes } from './icon-nodes-plugin';

export default defineConfig({
  plugins: [iconNodes()],
  test: {
    // The buffer/replay logic is pure (no DOM), so the lighter node env is enough.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
