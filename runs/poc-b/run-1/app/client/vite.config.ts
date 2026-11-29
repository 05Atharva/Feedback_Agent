import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiPort = process.env.API_PORT ?? process.env.PORT ?? 4000;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/',
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(d3-|victory-vendor|internmap)/.test(id)) return 'charts-d3';
          if (/node_modules\/(lodash|react-smooth|recharts-scale|fast-equals|decimal\.js)/.test(id)) return 'charts-utils';
          if (id.includes('node_modules/recharts/')) return 'charts';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run)\//.test(id)) return 'react';
          return undefined;
        },
      },
    },
  },
  server: {
    proxy: { '/api': { target: `http://localhost:${apiPort}`, changeOrigin: true } },
  },
  preview: {
    proxy: { '/api': { target: `http://localhost:${apiPort}`, changeOrigin: true } },
  },
  test: {
    globals: true,
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**', 'src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
});
