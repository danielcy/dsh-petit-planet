#!/usr/bin/env node
/**
 * Audits the built DSH workshop page under plugins/dsh-petit-workshop/assets/page.
 *
 * The audit walks the files reachable from index.html (HTML references plus asset/chunk names found
 * in reachable text files), then checks:
 *   - every asset the page references exists;
 *   - no disabled feature directory/asset is shipped (moderation, ONNX models, videos, OCR data);
 *   - no disabled feature chunk (stylize, generate shelf, tour reels, blueprint share, planet
 *     import) is shipped, except tiny null-stub chunks the aliases produce;
 *   - no model/BYOK/live-link/assistant-runner/moderation code marker is reachable.
 *
 * It prints findings and exits non-zero when anything is found. Locale dictionaries and the
 * third-party licence text still name some folded features; those are not UI entries and are not
 * treated as findings (the audit targets code, chunks and assets).
 *
 * Usage: node tools/petit-workshop/audit-page-assets.mjs [--dir <assets/page>] [--json]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
let dir = join(REPO, 'plugins/dsh-petit-workshop/assets/page');
let json = false;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--dir') dir = resolve(process.argv[++i]);
  else if (process.argv[i] === '--json') json = true;
  else { console.error(`[audit] unknown option ${process.argv[i]}`); process.exit(2); }
}

/** Files that must not exist anywhere under the page. */
const FORBIDDEN_DIRS = ['moderation'];
const FORBIDDEN_EXT = ['.onnx', '.mp4', '.webm', '.traineddata'];
const FORBIDDEN_NAMES = /(?:^|\/)(?:ort-|nsfw|tesseract|onnxruntime)/i;

/** Code markers that must not be reachable from index.html. */
const FORBIDDEN_CODE = [
  'ensureModelCatalog', 'MODEL_CATALOG_URL', 'catalogProvider', 'buildAdapter(', 'preloadAdapter',
  'createRunnerHost', 'startLiveLink', 'outsideLink', 'createCredentialStore', 'CredentialStore',
  'reviewMap', 'mapCheckWarmUrls', 'neuralWarmUrls',
  'AssistantBlock', 'DockedAssistant', 'DockHandle', 'dock-handle', 'BlueprintShareWindow',
  'GenerateShelf', 'GenerateCards', 'TourDeck', 'TourReel',
  // PWA install code (the real app-install module must never be bundled into the DSH page).
  'beforeinstallprompt', 'appinstalled', 'petitInstallOffer', 'watchInstallOffer',
];

/** Chunks produced by aliasing a disabled window to a null stub are small and export `return null`. */
const STUB_CHUNK = /^(?:StylizeWindow|StylizeEntry|GenerateShelf|GenerateCards|GenerateConsoles|BlueprintShareWindow|PlanetImportWindow|TourDeck|TourReel)-[A-Za-z0-9_-]+\.js$/;

const TEXT_EXT = /\.(?:html|js|mjs|css)$/i;
const REF_EXT = /\.(?:js|mjs|css|wasm|onnx|json|png|jpe?g|webp|avif|svg|mp4|webm|woff2?|ttf|otf|ogg|mp3|gz|bin|data)$/i;

function walk(root) {
  const out = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else out.push(relative(root, path).replaceAll('\\', '/'));
    }
  };
  visit(root);
  return out.sort();
}

function main() {
  if (!existsSync(join(dir, 'index.html'))) {
    console.error(`[audit] no index.html under ${dir}`);
    process.exit(2);
  }
  const files = walk(dir);
  const fileSet = new Set(files);
  const findings = [];

  // Reachability: start from index.html, follow referenced asset names in text files.
  const reachable = new Set(['index.html']);
  const queue = ['index.html'];
  const tryAdd = (candidate) => {
    const clean = candidate.replace(/^\.\//, '').replace(/^\/+/, '');
    if (fileSet.has(clean) && !reachable.has(clean)) {
      reachable.add(clean);
      queue.push(clean);
    }
  };
  while (queue.length) {
    const file = queue.shift();
    if (!TEXT_EXT.test(file)) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    for (const match of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
      if (!/^(?:[a-z]+:|\/\/|#|data:)/i.test(match[1])) tryAdd(match[1]);
    }
    for (const match of text.matchAll(/[A-Za-z0-9_@./-]+\.(?:js|mjs|css|wasm|onnx|json|png|jpe?g|webp|avif|svg|mp4|webm|woff2?|ttf|otf|ogg|mp3|gz|bin|data)/g)) {
      const token = match[0].replace(/^\.\//, '');
      tryAdd(token);
      tryAdd(join(dirname(file), token));
      tryAdd(join('assets', basename(token)));
      // Vite may emit a bare sibling file name from an assets chunk.
      if (!token.includes('/')) tryAdd(join('assets', token));
    }
  }

  // Referenced files must exist (HTML references are exact; JS asset names may be relative).
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  // The host serves the page's CSP header for the DSH build; the stale web meta policy would
  // narrow it (no blob: worker/eval for the editor's pixi workers). It must not ship in index.html.
  if (/http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(html)) {
    findings.push('index.html ships a Content-Security-Policy meta tag; the host header is authoritative');
  }

  for (const match of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
    const ref = match[1];
    if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref)) continue;
    if (!fileSet.has(ref.replace(/^\.\//, ''))) findings.push(`index.html references missing file: ${ref}`);
  }

  // Forbidden files anywhere (even unreachable ones should not ship).
  for (const file of files) {
    if (FORBIDDEN_DIRS.some((name) => file === name || file.startsWith(`${name}/`))) {
      findings.push(`disabled feature directory shipped: ${file}`);
    }
    if (FORBIDDEN_EXT.some((ext) => file.endsWith(ext))) findings.push(`disabled feature asset shipped: ${file}`);
    if (FORBIDDEN_NAMES.test(file) || /(?:^|\/)install-offer\.js$/.test(file)) {
      findings.push(`disabled feature asset shipped: ${file}`);
    }
    const base = basename(file);
    if (STUB_CHUNK.test(base)) {
      const text = readFileSync(join(dir, file), 'utf8');
      const stub = statSync(join(dir, file)).size < 400 && /return null\}/.test(text);
      if (!stub) findings.push(`disabled feature chunk shipped: ${file}`);
    }
  }

  // Forbidden code markers in reachable JavaScript/HTML.
  for (const file of reachable) {
    if (!/\.(?:js|mjs|html)$/i.test(file)) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    for (const marker of FORBIDDEN_CODE) {
      if (text.includes(marker)) findings.push(`forbidden marker "${marker}" reachable in ${file}`);
    }
  }

  const reachableBytes = [...reachable].reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
  const allBytes = files.reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
  const unreachable = files.filter((file) => !reachable.has(file));
  const summary = {
    dir: relative(REPO, dir) || dir,
    files: files.length,
    reachable: reachable.size,
    reachableBytes,
    allBytes,
    unreachable: unreachable.length,
    findings,
  };
  if (json) {
    console.log(JSON.stringify({ ...summary, unreachableFiles: unreachable }, null, 2));
  } else {
    console.log(`[audit] dir: ${summary.dir}`);
    console.log(`[audit] files: ${files.length} reachable: ${reachable.size} (${(reachableBytes / 1048576).toFixed(1)} MB of ${(allBytes / 1048576).toFixed(1)} MB)`);
    console.log(`[audit] unreachable files: ${unreachable.length}${unreachable.length ? ` (${unreachable.slice(0, 8).join(', ')}${unreachable.length > 8 ? ', …' : ''})` : ''}`);
    if (findings.length === 0) {
      console.log('[audit] findings: 0 — OK');
    } else {
      console.log(`[audit] findings: ${findings.length}`);
      for (const finding of findings) console.log(`  - ${finding}`);
    }
  }
  process.exit(findings.length === 0 ? 0 : 1);
}
main();
