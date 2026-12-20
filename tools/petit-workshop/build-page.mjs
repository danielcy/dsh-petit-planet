#!/usr/bin/env node
/**
 * Builds the DSH edition of the PetitMaker web page from the pinned upstream release and installs
 * the static assets into plugins/dsh-petit-workshop/assets/page.
 *
 * What it does, in order:
 *   1. ensures a checkout of Stry233/PetitMaker at the pinned tag/commit (clones it if missing);
 *   2. applies every patch in tools/petit-workshop/patches/*.patch in name order;
 *   3. runs `PETIT_WEB_HOST=dsh npx vite build`;
 *   4. prunes disabled assets (moderation weights/OCR, source maps, the size manifest);
 *   5. verifies index.html only references files that exist;
 *   6. copies the result into the plugin and prints a size report.
 *
 * This script never touches /tmp/petit-repo (the shared baseline). The checkout defaults to
 * /tmp/petit-workshop-build and can be moved with --work.
 *
 * Usage:
 *   node tools/petit-workshop/build-page.mjs
 *       [--work <dir>] [--dest <dir>] [--reuse] [--force] [--skip-build] [--clone <url>]
 *
 *   --reuse        the work tree already has the patches applied; verify the commit, skip applying
 *   --force        discard tracked edits under src/ and vite.config.ts before applying patches
 *   --skip-build   do not run Vite; prune and copy the existing dist-dsh (fast re-install)
 *   --clone <url>  upstream clone URL (default https://github.com/Stry233/PetitMaker.git)
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
const TAG = 'v2.5.882';
const COMMIT = 'b334d02681a93476af30f55582883b2c6470b141';
const DEFAULT_CLONE = 'https://github.com/Stry233/PetitMaker.git';
const PATCH_DIR = join(HERE, 'patches');
const DEFAULT_DEST = join(REPO, 'plugins/dsh-petit-workshop/assets/page');

const opts = {
  work: '/tmp/petit-workshop-build',
  dest: DEFAULT_DEST,
  reuse: false,
  force: false,
  skipBuild: false,
  clone: DEFAULT_CLONE,
};
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (arg === '--reuse') opts.reuse = true;
  else if (arg === '--force') opts.force = true;
  else if (arg === '--skip-build') opts.skipBuild = true;
  else if (arg === '--work' || arg === '--dest' || arg === '--clone') {
    const value = process.argv[++i];
    if (!value) fail(`${arg} needs a value`);
    opts[arg.slice(2)] = resolve(value);
  } else if (arg === '--help' || arg === '-h') {
    console.log(readFileSync(new URL(import.meta.url)).toString().split('*/')[0]);
    process.exit(0);
  } else fail(`unknown option ${arg}`);
}

function fail(message) {
  console.error(`[build-page] ${message}`);
  process.exit(1);
}
function run(command, args, cwd, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd, stdio: 'inherit', env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed (exit ${result.status})`);
}
function out(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' }).trim();
}
function human(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}
function wallet(root) {
  let files = 0;
  let bytes = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else { files++; bytes += statSync(path).size; }
    }
  };
  walk(root);
  return { files, bytes };
}

// 1. Checkout of the pinned upstream release.
if (!existsSync(join(opts.work, '.git'))) {
  console.log(`[build-page] cloning ${opts.clone} into ${opts.work}`);
  mkdirSync(dirname(opts.work), { recursive: true });
  run('git', ['clone', '--no-checkout', opts.clone, opts.work], REPO);
  // Resolve the tag locally and verify it is the pinned commit before checking it out.
  const resolved = out('git', ['rev-parse', `${TAG}^{commit}`], opts.work);
  if (resolved !== COMMIT) fail(`${TAG} resolves to ${resolved}, expected ${COMMIT}`);
  run('git', ['checkout', '--detach', TAG], opts.work);
}
const head = out('git', ['rev-parse', 'HEAD'], opts.work);
if (head !== COMMIT) {
  fail(`checkout ${opts.work} is at ${head}, expected ${COMMIT} (${TAG}); reset or remove it and retry`);
}
if (!existsSync(join(opts.work, 'node_modules'))) {
  console.log('[build-page] installing dependencies with npm ci');
  run('npm', ['ci'], opts.work);
}

// 2. Patches (skipped with --reuse for an already-prepared tree).
const patches = existsSync(PATCH_DIR)
  ? readdirSync(PATCH_DIR).filter((name) => name.endsWith('.patch')).sort()
  : [];
if (!opts.reuse) {
  const dirty = out('git', ['status', '--porcelain', '--', 'src', 'vite.config.ts', 'scripts/web-host-build.mts'], opts.work);
  if (dirty) {
    if (!opts.force) {
      fail(`${opts.work} has local edits under src/, vite.config.ts or scripts/web-host-build.mts; pass --force to discard them or --reuse to keep them`);
    }
    run('git', ['checkout', '--', 'src', 'vite.config.ts', 'scripts/web-host-build.mts'], opts.work);
    run('git', ['clean', '-fd', 'src'], opts.work);
  }
  for (const name of patches) {
    console.log(`[build-page] applying ${name}`);
    run('git', ['apply', '--whitespace=nowarn', join(PATCH_DIR, name)], opts.work);
  }
  if (patches.length === 0) console.log('[build-page] no patches found; building unmodified upstream');
}

// 3. Build for the DSH web host.
const dist = join(opts.work, 'dist-dsh');
if (!opts.skipBuild) {
  console.log('[build-page] PETIT_WEB_HOST=dsh npx vite build');
  run('npx', ['vite', 'build'], opts.work, { PETIT_WEB_HOST: 'dsh' });
}
if (!existsSync(join(dist, 'index.html'))) fail(`no built page at ${dist}/index.html`);

// 4. Prune assets for features the DSH edition folds out (the moderation/OCR models are not
//    reachable: reviewMap is a stub and the worker entries are excluded). Source maps are never
//    shipped and the size manifest is a build report, not a runtime asset.
rmSync(join(dist, 'moderation'), { recursive: true, force: true });
rmSync(join(dist, 'asset-sizes.json'), { force: true });
const pruneMaps = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) pruneMaps(path);
    else if (entry.name.endsWith('.map')) rmSync(path, { force: true });
  }
};
pruneMaps(dist);

// 5. index.html must only reference files that exist.
const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = [...indexHtml.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)]
  .map((match) => match[1])
  .filter((ref) => !/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref));
const missing = refs.filter((ref) => !existsSync(join(dist, ref.replace(/^\.\//, ''))));
if (missing.length) fail(`index.html references missing files: ${missing.join(', ')}`);

// 6. Install into the plugin.
rmSync(opts.dest, { recursive: true, force: true });
mkdirSync(opts.dest, { recursive: true });
cpSync(dist, opts.dest, { recursive: true });

// Size report.
const page = wallet(opts.dest);
const sizes = [];
const collect = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collect(path);
    else sizes.push({ path: relative(opts.dest, path), size: statSync(path).size });
  }
};
collect(opts.dest);
sizes.sort((a, b) => b.size - a.size);
console.log(`[build-page] installed ${page.files} files, ${human(page.bytes)} (${page.bytes} bytes) into ${relative(REPO, opts.dest)}`);
console.log(`[build-page] index.html references: ${refs.join(', ')}`);
console.log('[build-page] largest files:');
for (const item of sizes.slice(0, 10)) console.log(`  ${human(item.size).padStart(9)}  ${item.path}`);
if (existsSync(join(opts.dest, 'moderation'))) fail('moderation/ was not pruned');
if (sizes.some((item) => item.path.endsWith('.map'))) fail('source maps were not pruned');
