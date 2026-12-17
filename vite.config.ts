import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const proxyPort = process.env.MOBILEAPI_PROXY_PORT ?? '8787';
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': { target: `http://127.0.0.1:${proxyPort}`, changeOrigin: true } } } });
