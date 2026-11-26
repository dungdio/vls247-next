// B4: decode the 5 background JPEGs from analysis/main.prod.js -> artifacts/bg/*.jpg
// READ ONLY on sources; writes only artifacts/bg/*.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SRC = 'C:/Users/THHTP/vls247-next/analysis/main.prod.js';
const OUT = 'C:/Users/THHTP/vls247-next/artifacts/bg';

const s = fs.readFileSync(SRC, 'utf8');
const modStart = s.indexOf('./app/server/vlstpl_engine/bg_base64_map.js');
const modEnd = s.indexOf('./app/server/vlstpl_engine/cell.js', modStart);
if (modStart < 0 || modEnd < 0) throw new Error('module bounds not found');
const seg = s.slice(modStart, modEnd);

fs.mkdirSync(OUT, { recursive: true });

// exact key order as emitted by the bundle object literal
const re = /([a-z0-9_]+):"(data:image\/([a-z]+);base64,([A-Za-z0-9+/=]+))"/g;
let m;
const rows = [];
while ((m = re.exec(seg)) !== null) {
  const [, key, dataUri, mime, b64] = m;
  const buf = Buffer.from(b64, 'base64');
  const ext = mime === 'png' ? 'png' : 'jpg';
  const file = path.join(OUT, `${key}.${ext}`);
  fs.writeFileSync(file, buf);

  let w = 0, h = 0;
  if (ext === 'jpg') {
    for (let i = 2; i < buf.length - 9; i++) {
      if (buf[i] === 0xff) {
        const mk = buf[i + 1];
        if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
          h = buf.readUInt16BE(i + 5);
          w = buf.readUInt16BE(i + 7);
          break;
        }
      }
    }
  } else {
    w = buf.readUInt32BE(16);
    h = buf.readUInt32BE(20);
  }

  rows.push({
    key,
    mime,
    b64Chars: b64.length,
    dataUriChars: dataUri.length,
    bytes: buf.length,
    w, h,
    megapixels: +(w * h / 1e6).toFixed(3),
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    md5: crypto.createHash('md5').update(buf).digest('hex'),
    file: path.relative('C:/Users/THHTP/vls247-next', file).replace(/\\/g, '/'),
    bundleOffsetOfModule: modStart,
    bundleOffsetOfBase64: s.indexOf(b64),
  });
}

const report = {
  source: SRC,
  sourceBytes: Buffer.byteLength(s),
  sourceSha256: crypto.createHash('sha256').update(s).digest('hex'),
  moduleRange: [modStart, modEnd],
  generatedAt: new Date().toISOString(),
  images: rows,
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(report, null, 2));

console.log(JSON.stringify(report, null, 2));
