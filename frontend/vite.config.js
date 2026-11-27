import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const api = { '/api': process.env.API_URL || 'http://localhost:3001' };

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'ProcrastiTrack – Make time count',
        short_name: 'ProcrastiTrack',
        description: 'Plan tasks, focus, and earn your scroll time. Make time count.',
        theme_color: '#0f0e14',
        background_color: '#0f0e14',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell is precached; any page navigation offline falls back to it.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png}'],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 800 }, // recharts is most of the bundle; it is precached once
  server: { proxy: api },
  preview: { proxy: api },
});
