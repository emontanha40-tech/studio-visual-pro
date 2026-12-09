import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Molde do site: um único script clássico (IIFE) e um CSS, sem módulos ES, para abrir com duplo clique (file://).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'molde',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: { entry: 'src/molde/main.tsx', formats: ['iife'], name: 'MoldeSVP', fileName: () => 'molde.js', cssFileName: 'molde' },
  },
});
