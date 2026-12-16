import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = process.env.OUT;
export async function open(q = 'test', w = 1280, h = 720) {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') p.errs.push(m.text().slice(0, 300)); });
  await p.goto('http://localhost:8123/index.html?' + q, { waitUntil: 'domcontentloaded', timeout: 90000 });
  p.shot = (n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 80 });
  return { b, p };
}
export const sleep = (t) => new Promise(r => setTimeout(r, t));
