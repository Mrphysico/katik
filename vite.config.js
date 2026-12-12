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
  preview: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 4173,
    allowedHosts: ['katik-q51d.onrender.com', '.onrender.com']
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js']
  }
});
