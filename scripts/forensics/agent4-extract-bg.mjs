// Agent 4: rút 5 ảnh nền base64 từ main.prod.js + so sánh hash với asar (evidence only)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const src = 'C:/Users/THHTP/vls247-next/analysis/main.prod.js';
const outDir = 'C:/Users/THHTP/vls247-next/scripts/forensics/agent4-assets';
fs.mkdirSync(outDir, { recursive: true });
const s = fs.readFileSync(src, 'utf8');
console.log('analysis main.prod.js bytes=', Buffer.byteLength(s), 'sha256=', crypto.createHash('sha256').update(s).digest('hex'));

const start = s.indexOf('"./app/server/vlstpl_engine/bg_base64_map.js":function');
const end = s.indexOf('"./app/server/vlstpl_engine/cell.js":function', start);
const seg = s.slice(start, end);
const re = /([a-z0-9_]+):"(data:image\/([a-z]+);base64,([A-Za-z0-9+/=]+))"/g;
let m;
while ((m = re.exec(seg))) {
  const [, key, , mime, b64] = m;
  const buf = Buffer.from(b64, 'base64');
  const ext = mime === 'png' ? 'png' : 'jpg';
  const f = path.join(outDir, `bg-${key}.${ext}`);
  fs.writeFileSync(f, buf);
  let w = 0, h = 0;
  if (ext === 'jpg') {
    for (let i = 0; i < buf.length - 9; i++) {
      if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc2)) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; }
    }
  } else {
    w = buf.readUInt32BE(16); h = buf.readUInt32BE(20);
  }
  console.log(`${key}: ${mime} ${w}x${h} bytes=${buf.length} sha256=${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16)} file=${f}`);
}
