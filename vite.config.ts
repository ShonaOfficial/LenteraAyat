import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: [
          'favicon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Lentera Ayat — Mushaf Al-Qur\'an Digital',
          short_name: 'LenteraAyat',
          description:
            'Mushaf Al-Qur\'an digital dengan Tajwid interaktif, Tartil per kata, Jadwal Sholat, Dzikir & Doa, Tasbih digital, Kuis Al-Qur\'an, Kisah Nabi, dan Ruqyah.',
          lang: 'id',
          dir: 'ltr',
          theme_color: '#06211f',
          background_color: '#06211f',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          categories: ['books', 'education', 'lifestyle'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
          globIgnores: ['**/ads.txt', '**/robots.txt', '**/sitemap.xml', '**/google*.html'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/robots\.txt$/,
            /^\/sitemap\.xml$/,
            /^\/ads\.txt$/,
            /^\/google[a-zA-Z0-9_-]{4,64}\.html$/,
            /^\/(tentang|kebijakan-privasi|syarat-ketentuan|kontak|panduan-tajwid|panduan-sholat)\.html$/i,
          ],
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                /^\/(ads\.txt|robots\.txt|sitemap\.xml|google[a-zA-Z0-9_-]{4,64}\.html)$/i.test(
                  url.pathname
                ),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url }) =>
                /^\/(tentang|kebijakan-privasi|syarat-ketentuan|kontak|panduan-tajwid|panduan-sholat)\.html$/i.test(
                  url.pathname
                ),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'static-editorial-pages',
                networkTimeoutSeconds: 4,
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
            {
              urlPattern: /^https:\/\/equran\.id\/api\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'equran-api-cache',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 160, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/api\.quran\.com\/api\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'quran-com-api-cache',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 140, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/api\.aladhan\.com\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'aladhan-jadwal-cache',
                networkTimeoutSeconds: 4,
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 3 },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.aladhan\.com\/audio\/adhans\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'aladhan-adzan-audio-cache',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 90 },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
