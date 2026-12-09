import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const chrome = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync('assets', { recursive: true });

const svgFull = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <rect width="32" height="32" fill="#3ec1ff"/>
  <path d="M8 24V8h4v6h8V8h4v16h-4v-6h-8v6z" fill="#06202b"/>
</svg>`;

const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <circle cx="16" cy="16" r="16" fill="#3ec1ff"/>
  <path d="M9 23V9h3.5v5.2h7V9H23v14h-3.5v-5.2h-7V23z" fill="#06202b"/>
</svg>`;

// Adaptive foreground has safe zone inside central 66/108 (~61%)
const svgFg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="100%" height="100%">
  <path d="M36 74V34h9v15h18V34h9v40h-9V59H45v15z" fill="#06202b"/>
</svg>`;

const b = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();

async function renderPng(svg, size, outPath, transparent = false) {
  await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><style>html,body{margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden;background:${transparent ? 'transparent' : '#3ec1ff'}}</style>${svg}`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await p.screenshot({ path: outPath, omitBackground: transparent });
}

await renderPng(svgFull, 1024, 'assets/icon-only.png', false);
await renderPng(svgFull, 1024, 'assets/icon.png', false);
await renderPng(svgFg, 1024, 'assets/icon-foreground.png', true);
await renderPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#3ec1ff"/></svg>', 1024, 'assets/icon-background.png', false);

if (process.argv.includes('--mipmaps') && fs.existsSync('android/app/src/main/res')) {
  const resDir = 'android/app/src/main/res';
  const sizes = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432],
  ];
  for (const [folder, legacy, fg] of sizes) {
    const dir = path.join(resDir, folder);
    await renderPng(svgFull, legacy, path.join(dir, 'ic_launcher.png'), false);
    await renderPng(svgRound, legacy, path.join(dir, 'ic_launcher_round.png'), true);
    await renderPng(svgFg, fg, path.join(dir, 'ic_launcher_foreground.png'), true);
  }
  console.log('Wrote Android mipmap icons');
}

await b.close();
console.log('Generated assets/icon.png (1024x1024)');
