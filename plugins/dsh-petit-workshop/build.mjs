/**
 * Build the host-only workshop bundle: src/host/index.js -> lib/host.js.
 *
 * Paths resolve relative to this script so the build can be invoked from any
 * working directory; esbuild resolves from the repository's root node_modules.
 */

import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const root = dirname(fileURLToPath(import.meta.url))

await mkdir(join(root, 'lib'), { recursive: true })

await build({
  entryPoints: [join(root, 'src', 'host', 'index.js')],
  outfile: join(root, 'lib', 'host.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  logLevel: 'info',
})

console.log('[build] dsh-petit-workshop host bundle -> lib/host.js')
