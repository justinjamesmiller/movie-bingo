import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { contentSecurityPolicyPlugin } from './scripts/content-security-policy.js';

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative asset paths so the build works from any subpath (e.g. GitHub Pages project sites)
  plugins: [react(), contentSecurityPolicyPlugin()],
  test: {
    alias: [{ find: /^npm:@supabase\/supabase-js@[\d.]+$/, replacement: '@supabase/supabase-js' }],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{js,jsx}', 'supabase/functions/**/*.js'],
      exclude: ['src/main.jsx', 'src/test/**', '**/*.test.{js,jsx}'],
      thresholds: {
        statements: 85,
        branches: 80,
        functions: 80,
        lines: 88,
        'src/net/relay.js': { statements: 90, branches: 78, functions: 90, lines: 94 },
        'src/utils/gameCatchUp.js': { statements: 92, branches: 88, functions: 90, lines: 94 },
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@supabase/supabase-js')) return 'supabase';
          if (id.endsWith('/src/utils/superlatives.js')) return 'awards';
          return undefined;
        },
      },
    },
  },
});
