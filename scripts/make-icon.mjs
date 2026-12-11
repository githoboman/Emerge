import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const chrome = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync('assets', { recursive: true });

const svgFull = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <rect width="32" height="32" fill="#00d4aa"/>
  <path d="M9 8h14v3.5H13v2.75h8.5v3.5H13v2.75h10V24H9z" fill="#0a1a2a"/>
</svg>`;

const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <circle cx="16" cy="16" r="16" fill="#00d4aa"/>
  <path d="M9.5 9h13v3.2h-9.2v2.4h7.7v3.2h-7.7v2.4h9.2V23h-13z" fill="#0a1a2a"/>
</svg>`;

// Adaptive foreground has safe zone inside central 66/108 (~61%)
const svgFg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="100%" height="100%">
  <path d="M37 34h34v8.5H46.5v6.75h20.5v8.5H46.5v6.75H71V73H37z" fill="#0a1a2a"/>
</svg>`;

const b = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();

async function renderPng(svg, size, outPath, transparent = false) {
  await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><style>html,body{margin:0;padding:0;width:${size}px;height:${size}px;overflow:hidden;background:${transparent ? 'transparent' : '#00d4aa'}}</style>${svg}`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await p.screenshot({ path: outPath, omitBackground: transparent });
}

await renderPng(svgFull, 1024, 'assets/icon-only.png', false);
await renderPng(svgFull, 1024, 'assets/icon.png', false);
await renderPng(svgFg, 1024, 'assets/icon-foreground.png', true);
await renderPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#00d4aa"/></svg>', 1024, 'assets/icon-background.png', false);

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
