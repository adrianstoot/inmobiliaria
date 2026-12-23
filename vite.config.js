import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { index: 'index.html', film: 'film.html' },
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three';
          if (id.includes('/node_modules/n8ao/')) return 'occlusion';
        },
      },
    },
    target: 'es2020',
    minify: 'terser',
    terserOptions: { module: true, toplevel: true, compress: { passes: 3 }, format: { comments: /@license/ } },
    chunkSizeWarningLimit: 1200,
  },
});
