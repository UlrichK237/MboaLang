import {build} from 'esbuild';

// Empaquette le serveur Express en un seul fichier ESM pour Vercel (les dépendances npm restent externes).
await build({
  entryPoints: ['server/vercel-entry.ts'],
  outfile: 'api/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  banner: {js: '// Fichier généré par scripts/build-vercel-api.mjs : ne pas modifier à la main.'},
});
console.log('api/index.js généré');
