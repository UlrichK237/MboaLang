import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const REQUIRED_PUBLIC_ENV_VARS = [
  'VITE_CONTACT_EMAIL',
  'VITE_LEGAL_CONTROLLER_NAME',
  'VITE_LEGAL_CONTROLLER_ADDRESS',
] as const;

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'favicon-32x32.png',
          'og-image.png',
        ],
        manifest: {
          id: '/',
          name: 'MboaLang — Les langues du Cameroun',
          short_name: 'MboaLang',
          description:
            'Plateforme collaborative pour documenter, apprendre et transmettre les langues du Cameroun.',
          theme_color: '#FBF9F5',
          background_color: '#FBF9F5',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'fr',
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
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        },
        devOptions: {
          enabled: process.env.ENABLE_HMR === 'true',
          type: 'module',
        },
      }),
      {
        name: 'warn-missing-public-env-in-production',
        apply: 'build',
        buildStart(): void {
          const missing = REQUIRED_PUBLIC_ENV_VARS.filter(
            (key) => !(env[key] ?? process.env[key] ?? '').trim(),
          );
          if (missing.length > 0) {
            console.warn(
              `[MboaLang build] Variables d’environnement publiques manquantes : ${missing.join(', ')}`,
            );
          }
        },
      },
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
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/react-router')
            ) {
              return 'vendor-react';
            }
            if (
              id.includes('node_modules/zod/') ||
              id.includes('node_modules/react-hook-form/') ||
              id.includes('node_modules/@hookform/')
            ) {
              return 'vendor-forms';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      hmr: process.env.ENABLE_HMR === 'true',
      watch: process.env.ENABLE_HMR === 'true' ? {} : null,
    },
  };
});
