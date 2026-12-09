import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const wwwMode = process.argv.includes('--www');

fs.rmSync('dist/chunks', { recursive: true, force: true });

await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2020',
  outdir: 'dist',
  entryNames: 'game',
  chunkNames: 'chunks/[name]-[hash]',
  minify: true,
  legalComments: 'none',
});

if (wwwMode) {
  fs.rmSync('www', { recursive: true, force: true });
  fs.mkdirSync('www', { recursive: true });
  for (const f of ['index.html', 'style.css']) {
    if (fs.existsSync(f)) fs.copyFileSync(f, path.join('www', f));
  }
  for (const d of ['dist', 'fonts', 'icons']) {
    if (fs.existsSync(d)) fs.cpSync(d, path.join('www', d), { recursive: true });
  }
}
