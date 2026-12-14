import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

const host = process.env.TAURI_DEV_HOST;

export default defineConfig(() => ({
  base: './',
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    host: host || '0.0.0.0',
    hmr: process.env.DISABLE_HMR === 'true'
      ? false
      : host
        ? {
            protocol: 'ws',
            host,
            port: 3001,
          }
        : undefined,
    watch: process.env.DISABLE_HMR === 'true'
      ? null
      : {
          ignored: ['**/src-tauri/**'],
        },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === 'windows'
      ? 'chrome105'
      : process.env.TAURI_ENV_PLATFORM === 'macos'
        ? 'safari15'
        : 'es2020',
    minify: !process.env.TAURI_ENV_DEBUG ? ('esbuild' as const) : false,
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
}));
