import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf8'));

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  define: {
    'process.env': {},
    __APP_VERSION__: JSON.stringify(pkg.version || '0.1.0'),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'next/link': path.resolve(__dirname, './src/shims/next-link.tsx'),
      'next/navigation': path.resolve(__dirname, './src/shims/next-navigation.ts'),
      'next/cache': path.resolve(__dirname, './src/shims/next-cache.ts'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    host: '0.0.0.0',
  },
});
