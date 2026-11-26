// Lead: verify the background CSS actually lives in editor.min.js inside app.asar (dist-only).
import fs from 'node:fs';
const ASAR = 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247\\resources\\app.asar';
const buf = fs.readFileSync(ASAR);

// asar: 16-byte pickle header, then a JSON header of known length.
// Simpler: find the JSON header start by scanning for {"files":.
let hdrStart = buf.indexOf('{"files":');
if (hdrStart < 0) { console.log('header not found'); process.exit(1); }
// The pickle header stores the size of the JSON string right before it.
const sizeBuf = buf.slice(hdrStart - 8, hdrStart - 4);
const jsonLen = sizeBuf.readUInt32LE(0);
const json = JSON.parse(buf.slice(hdrStart, hdrStart + jsonLen).toString('utf8'));
const baseOffset = 8 + 4 + jsonLen + (4 - (jsonLen % 4)) % 4; // align

function walk(node, prefix = '') {
  const out = [];
  for (const [name, meta] of Object.entries(node.files || {})) {
    const p = prefix + '/' + name;
    if (meta.files) out.push(...walk(meta, p));
    else if (meta.offset !== undefined) out.push({ p, size: meta.size, offset: meta.offset, unpacked: !!meta.unpacked });
  }
  return out;
}

const entries = walk(json);
console.log('entries:', entries.length);
const targets = entries.filter(e => /editor\.min\.js$/i.test(e.p)).slice(0, 6);
console.log('editor.min.js candidates:', targets.map(t => t.p + ' ' + t.size));
for (const t of targets) {
  const start = baseOffset + Number(t.offset);
  const body = buf.slice(start, start + t.size).toString('latin1');
  console.log('--- reading', t.p, 'len', body.length);
  for (const needle of ['background-image', 'VLS_BG_BASE64', 'backgroundSize', 'cover']) {
    let n = 0, k = -1;
    while ((k = body.indexOf(needle, k + 1)) !== -1 && n < 3) {
      n++;
      console.log(`  [${needle}] @${k}:`, body.slice(Math.max(0, k - 260), k + 260).replace(/\s+/g, ' '));
    }
    console.log('  hits', needle, n);
  }
}
