import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localPreviewMiddleware } from './server/localPreviewApi.mjs';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'lms-local-preview-api',
      configureServer(server) {
        server.middlewares.use(localPreviewMiddleware());
      },
    },
  ],
  server: {
    port: 5180,
    host: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          motion: ['framer-motion'],
          xlsx: ['xlsx'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
