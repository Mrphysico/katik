import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor_supabase: ['@supabase/supabase-js'],
          vendor_pdf: ['jspdf']
        }
      }
    }
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js']
  }
});
