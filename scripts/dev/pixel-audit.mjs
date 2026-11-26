// Pixel audit of a captured screenshot: is the paper yellow?
import { chromium } from 'playwright';
import process from 'node:process';

const file = process.argv[2];
if (!file) { console.error('usage: node pixel-audit.mjs <png>'); process.exit(2); }

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
await page.goto('about:blank');
const dataUrl = 'data:image/png;base64,' + (await import('node:fs')).readFileSync(file).toString('base64');
const res = await page.evaluate(async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  let yellow = 0, white = 0, dark = 0, total = c.width * c.height;
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r > 200 && g > 170 && b < 160 && r - b > 40) yellow++;
    else if (r > 235 && g > 235 && b > 235) white++;
    else if (r < 90 && g < 90 && b < 90) dark++;
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  const top = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([k, n]) => { const [r, g, b] = k.split('-').map(Number); return { rgb: [r * 16, g * 16, b * 16], share: +(n / total).toFixed(4) }; });
  return { size: [c.width, c.height], yellowShare: +(yellow / total).toFixed(4), whiteShare: +(white / total).toFixed(4), darkShare: +(dark / total).toFixed(4), top };
}, dataUrl);
console.log(JSON.stringify({ file, ...res }, null, 2));
await browser.close();
