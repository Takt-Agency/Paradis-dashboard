import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Application installable (CDC §3) : manifeste + service worker mis à jour automatiquement.
    // Les appels API ne sont jamais mis en cache (données personnelles, session cookie).
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Paradis Direct',
        short_name: 'Paradis',
        description: 'Espaces Client, Partenaire et Administration de Paradis Direct',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#132e49',
        background_color: '#f3f5fa',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Fichiers de démo (photos) hors du pré-cache : trop volumineux
        globIgnores: ['**/demo/**'],
        // Les routes de l'API (même origine en production via /api) ne passent jamais par le shell de l'application
        navigateFallbackDenylist: [/^\/api\//],
        // Rien d'autre que les ressources de l'application : pas de cache des réponses de l'API ni des médias
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url.href),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5174,
  },
})
