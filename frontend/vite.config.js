import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Proxy target defaults to local FastAPI backend; keeps CORS handled cleanly
  // without modifying backend/main.py.
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000';

  const proxyConfig = {
    '/api': {
      target: proxyTarget,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: false,
      proxy: proxyConfig,
    },
    preview: {
      port: 4173,
      strictPort: false,
      proxy: proxyConfig,
    },
  };
});
