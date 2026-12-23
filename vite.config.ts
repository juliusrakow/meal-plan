import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Only in production builds: the dev server needs inline scripts.
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'self'; connect-src 'self' https://*.supabase.co; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
    },
    injectTo: 'head-prepend',
  }],
};

export default defineConfig({
  base: './',
  plugins: [
    react(),
    csp,
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Week planner',
        short_name: 'Week',
        display: 'standalone',
        background_color: '#f4f6f5',
        theme_color: '#1f5c46',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
