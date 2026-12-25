import { defineConfig } from 'vite';

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:5210' } },
  build: { rollupOptions: { input: ['index.html', 'admin.html'] }, chunkSizeWarningLimit: 900 },
});
