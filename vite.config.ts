/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Sotto Vitest il generatore del route tree **non gira**.
 *
 * È la chiusura del debito «flakiness dei test» registrato l'11/08: il plugin
 * rigenera `src/routeTree.gen.ts` a ogni avvio, e con i worker in parallelo che
 * lo importano nello stesso momento alcuni ne leggevano una versione a metà —
 * il sintomo era un'app che non montava affatto, con `Unable to find` su
 * intestazioni di pagine diverse, dieci-dodici test alla volta e mai gli stessi.
 * Riprodotto in modo netto aggiungendo una rotta nuova in FE-M3b: rosso in
 * parallelo, verde con `--poolOptions.threads.singleThread`.
 *
 * Toglierlo qui non toglie niente ai test: `routeTree.gen.ts` è **committato**,
 * lo rigenerano `npm run typecheck`, `npm run build` e il dev server prima di
 * ogni uso, e il file contiene solo import statici ordinari — nessun modulo
 * virtuale che richieda il plugin a runtime. Un test che girasse su un route
 * tree stantio fallirebbe, ed è il comportamento giusto: vuol dire che qualcuno
 * ha aggiunto una rotta senza rigenerare.
 */
const isVitest = process.env['VITEST'] !== undefined;

export default defineConfig({
  plugins: [
    // Deve precedere @vitejs/plugin-react: rigenera src/routeTree.gen.ts
    // a partire dai file in src/routes/.
    ...(isVitest
      ? []
      : [tanstackRouter({ target: 'react', autoCodeSplitting: true })]),
    react(),
    tailwindcss(),
    VitePWA({
      // Il service worker si aggiorna da solo: nessun prompt "nuova versione
      // disponibile" da gestire a mano finché non serve davvero.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // In sviluppo il service worker resta spento: un SW che serve asset dalla
      // cache mentre si lavora nasconde le modifiche e fa perdere tempo a
      // capire perché una correzione «non si vede».
      // La PWA si verifica su `npm run preview`, che usa la build reale.
      devOptions: { enabled: false },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ES-BLOCK',
        short_name: 'ES-BLOCK',
        description: 'Tornei esports: iscrizioni, bracket, risultati.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0f14',
        theme_color: '#0b0f14',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // L'API non si mette in cache: le risposte sono autenticate e mutano.
        // Se servirà una strategia offline, si decide per rotta, non a tappeto.
        navigateFallbackDenylist: [/^\/api\//]
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 3000,
    proxy: {
      // In sviluppo il browser parla con la stessa origin: niente CORS,
      // e i cookie eventuali restano first-party.
      '/api': {
        target: process.env['VITE_API_PROXY_TARGET'] ?? 'http://localhost:3001',
        changeOrigin: true
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // I test di flusso montano l'app intera in jsdom e navigano davvero: il
    // primo di ogni file paga il caricamento dei moduli e sta già sopra i due
    // secondi. Con i 5s di default bastava che la macchina fosse occupata —
    // o che l'output finisse in una pipe — per farne scadere una dozzina tutti
    // insieme, sempre per timeout e mai per un'asserzione: un rosso che non
    // parlava del codice. Il margine è largo di proposito; un test che ci
    // arriva davvero è un test rotto, e va guardato invece che riavviato.
    testTimeout: 20_000
  }
});
