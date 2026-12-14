import { defineConfig } from 'vitest/config';

// base './' so the build works under GitHub Pages' /glide-weightloss-pwa/ subpath.
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node' }
});
