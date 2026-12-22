import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Built into ../v2 so GitHub Pages serves it at /lcl-league/v2/ next to the current site.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: '../v2', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 5190 }
});
