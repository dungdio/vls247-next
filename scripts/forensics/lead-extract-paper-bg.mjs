// Extract the 5 paper background JPEGs from the original main bundle (bg_base64_map module).
// Evidence only: writes into docs/forensics/assets/paper/ and prints dimensions + md5.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const bundle = 'C:\\Users\\THHTP\\vls247-next\\analysis\\main.prod.js';
const outDir = 'C:\\Users\\THHTP\\vls247-next\\docs\\forensics\\assets\\paper';

const s = fs.readFileSync(bundle, 'latin1');
// The module is a single JS object literal with 5 keys, each a data:image/jpeg;base64 string.
const start = s.indexOf('"./app/server/vlstpl_engine/bg_base64_map.js"');
if (start < 0) throw new Error('bg_base64_map module not found');
const region = s.slice(start, start + 2_000_000);

const re = /(a3s|a3|a2|long|super_long)"?\s*:\s*"data:image\/jpeg;base64,([A-Za-z0-9+/=]{1000,})"/g;
const found = {};
let m;
while ((m = re.exec(region)) !== null) {
  const key = m[1];
  if (found[key]) continue;
  found[key] = m[2];
}
const keys = Object.keys(found);
if (!keys.length) throw new Error('no base64 payloads matched');

fs.mkdirSync(outDir, { recursive: true });
const report = [];
for (const key of keys) {
  const buf = Buffer.from(found[key], 'base64');
  const file = path.join(outDir, `${key}.jpg`);
  fs.writeFileSync(file, buf);
  // JPEG SOF0/SOF2 dimension scan
  let w = null, h = null;
  for (let i = 2; i < buf.length - 8; i++) {
    if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc1 || buf[i + 1] === 0xc2)) {
      h = buf.readUInt16BE(i + 5);
      w = buf.readUInt16BE(i + 7);
      break;
    }
  }
  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  report.push({ key, file, bytes: buf.length, b64Chars: found[key].length, width: w, height: h, md5 });
}
console.log(JSON.stringify({ keys, report }, null, 2));
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(report, null, 2));
