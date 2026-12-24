import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// every build gets a stamp; version.json next to index.html lets open pages notice a newer website and reload
const BUILD = String(Date.now());
const stamp = { name: 'lcl-version', generateBundle(this: any) { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD }) }); } };
// Built into ../v2 so GitHub Pages serves it at /lcl-league/v2/ next to the current site.
export default defineConfig({
  plugins: [react(), stamp],
  define: { __BUILD__: JSON.stringify(BUILD) },
  base: './',
  build: {
    outDir: '../v2', emptyOutDir: true, chunkSizeWarningLimit: 900,
    // libraries and the stats engine in their own files: they rarely change, so phones keep them cached between website updates
    rollupOptions: { output: { manualChunks(id) {
      if (/node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return 'vendor-react';
      if (/node_modules[\\/]@supabase[\\/]/.test(id)) return 'vendor-supabase';
      if (/node_modules[\\/]lucide-react[\\/]/.test(id)) return 'vendor-icons';
      if (/src[\\/]engine[\\/]/.test(id)) return 'engine';
    } } }
  },
  server: { port: 5190 }
});
