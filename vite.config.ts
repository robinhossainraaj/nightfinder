import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base so the same build works on GitHub Pages
// (https://<user>.github.io/nightfinder/) and from a local static server.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
