/**
 * Two bundles, two runtimes: the host half is plain ESM for Node, the browser
 * half is CommonJS wrapped in the loader envelope DSH's module host expects.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'

import { build } from 'esbuild'

const CLIENT_ID = 'dsh-petit-planet'

await mkdir('lib', { recursive: true })

await build({
  entryPoints: ['src/host/index.js'],
  outfile: 'lib/host.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['@deepseek-ai/*', 'qrcode'],
  logLevel: 'info',
})

await build({
  entryPoints: ['src/client/index.tsx'],
  outfile: 'lib/client.cjs.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
  // A development build keeps the client's debug logging reachable; any other
  // build (including the default one) is silent unless a browser opts in.
  define: { 'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production') },
  logLevel: 'info',
})

const bundle = await readFile('lib/client.cjs.js', 'utf8')
const wrapped = `window.__ModuleLoader__.load({
\tid: ${JSON.stringify(CLIENT_ID)},
\tfactory: (require) => {
\t\tvar module = { exports: {} };
\t\tvar exports = module.exports;
${bundle}
\t\treturn module.exports;
\t}
});
`
await writeFile('lib/client.js', wrapped, 'utf8')
console.log(`[build] client bundle ${(wrapped.length / 1024).toFixed(0)} KB`)
