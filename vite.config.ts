import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative paths let the same build work at a domain root or under /gym-tracker/.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // "prompt" so a new version never reloads the page in the middle of a set.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2}'], globIgnores: ['**/*latin-ext*', '**/*vietnamese*'] },
      manifest: {
        name: 'Gym tracker',
        short_name: 'Gym',
        description: 'Log sets fast, even without signal.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        background_color: '#14232b',
        theme_color: '#14232b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
