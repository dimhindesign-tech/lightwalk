import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// One cache name for everything a downloaded area needs (vector tiles, glyphs, terrain).
// The Offline screen fills this cache; the service worker serves from it first.
const TILE_CACHE = 'lw-tiles-v1';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // never reload in the middle of a walk
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Lightwalk',
        short_name: 'Lightwalk',
        description: 'Photo walks that follow the light.',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          { // TileJSON (tile URL template). Network first, so the template stays fresh online.
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/planet$/,
            handler: 'NetworkFirst',
            options: { cacheName: TILE_CACHE, networkTimeoutSeconds: 4 },
          },
          { // vector tiles + glyphs
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*\.pbf$/,
            handler: 'CacheFirst',
            options: { cacheName: TILE_CACHE, expiration: { maxEntries: 60000, maxAgeSeconds: 60 * 86400 }, cacheableResponse: { statuses: [200] } },
          },
          { // terrain (AWS Terrain Tiles, terrarium PNG)
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: TILE_CACHE, expiration: { maxEntries: 60000, maxAgeSeconds: 60 * 86400 }, cacheableResponse: { statuses: [200] } },
          },
          { // weather: fresh when possible, last forecast when offline
            urlPattern: /^https:\/\/(api|historical-forecast-api)\.open-meteo\.com\/.*/,
            handler: 'NetworkFirst',
            options: { cacheName: 'lw-weather', networkTimeoutSeconds: 3, expiration: { maxEntries: 200, maxAgeSeconds: 7 * 86400 } },
          },
          { // Wikimedia Commons photos for spots
            urlPattern: /^https:\/\/(upload|commons)\.wikimedia\.org\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'lw-photos', expiration: { maxEntries: 800, maxAgeSeconds: 90 * 86400 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1500,
    rolldownOptions: { output: { advancedChunks: { groups: [{ name: 'maplibre', test: /maplibre-gl/ }, { name: 'three', test: /[\\/]three[\\/]/ }] } } },
  },
});
