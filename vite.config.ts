import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {iconNodes} from './icon-nodes-plugin';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const base = env.VITE_BASE_PATH || '/Habitool/';
  // Capacitor builds use a relative base and ship assets inside the native app,
  // so a service worker would only add staleness there.
  const isNativeBuild = base === './';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      iconNodes(),
      VitePWA({
        disable: isNativeBuild,
        registerType: 'autoUpdate',
        // Install and touch icons are fetched by the browser or OS when needed; the app never shows them, so don't precache them.
        includeAssets: ['favicon.png'],
        includeManifestIcons: false,
        manifest: {
          id: base,
          name: 'Habitool',
          short_name: 'Habitool',
          description: 'A fast, local-first habit tracker.',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#09090b',
          theme_color: '#09090b',
          icons: [
            {src: 'pwa-192.png', sizes: '192x192', type: 'image/png'},
            {src: 'icon.png', sizes: '512x512', type: 'image/png'},
            {src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          // Precache only the basic Latin font (other scripts cache on first use) and json (the lucide icon set, so habit icons and the picker work offline).
          globPatterns: ['**/*.{js,json,css,html,svg}', '**/inter-latin-*.woff2'],
          globIgnores: ['**/inter-latin-ext-*.woff2'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallback: 'index.html',
          // Not precached, so opening an icon URL directly must reach the network rather than get the app shell.
          navigateFallbackDenylist: [/\.png$/],
          runtimeCaching: [
            {
              urlPattern: ({request, sameOrigin}) => sameOrigin && request.destination === 'font',
              handler: 'CacheFirst',
              options: {cacheName: 'fonts', expiration: {maxEntries: 20}},
            },
            {
              urlPattern: ({url}) => url.origin === 'https://unpkg.com',
              handler: 'CacheFirst',
              options: {cacheName: 'icon-tags', expiration: {maxEntries: 5}},
            },
          ],
        },
      }),
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    build: {
      rollupOptions: {
        output: {
          // Keep libraries in their own file so an app-only release leaves its hash alone
          // and installed users don't download it again.
          manualChunks: (id) => (id.includes('node_modules') ? 'vendor' : undefined),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify; file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
