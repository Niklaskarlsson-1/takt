/**
 * Bygger ljudmotorns AudioWorklet till en fristående fil i public/.
 * Webbläsaren laddar den med audioWorklet.addModule('/engine-worklet.js').
 * Körs automatiskt före `next dev` och `next build`.
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../../../packages/engine/src/worklet.ts', import.meta.url));
const outfile = fileURLToPath(new URL('../public/engine-worklet.js', import.meta.url));

await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
});
console.log('Ljudmotorn byggd till public/engine-worklet.js');
