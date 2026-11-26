#!/usr/bin/env node
/**
 * agent2 (UI archaeology) — read-only extractor.
 * Doc asar (read-only) va giai nen sourcesContent tu cac .map cua renderer chunks
 * ra thu muc lam viec de grep duoc file:line.
 *
 * Usage:
 *   node agent2-asar-extract.js list                 -> liet ke entry trong asar (loc /dist)
 *   node agent2-asar-extract.js extract [outDir]     -> ghi sourcesContent cua *.map ra outDir
 */
const fs = require('fs');
const path = require('path');

const ASAR = 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247\\resources\\app.asar';

function readHeader() {
  const fd = fs.openSync(ASAR, 'r');
  const b = Buffer.alloc(16);
  fs.readSync(fd, b, 0, 16, 0);
  let size = b.readUInt32LE(12);
  const raw = Buffer.alloc(size);
  fs.readSync(fd, raw, 0, size, 16);
  fs.closeSync(fd);
  return JSON.parse(raw.toString('utf8'));
}

function walk(node, prefix, out) {
  for (const [name, val] of Object.entries(node.files || {})) {
    const p = prefix + '/' + name;
    if (val.files) walk(val, p, out);
    else out.push({ path: p, size: val.size, offset: Number(val.offset) });
  }
  return out;
}

function readEntry(header, entryPath) {
  const b = Buffer.alloc(16);
  const fd = fs.openSync(ASAR, 'r');
  fs.readSync(fd, b, 0, 16, 0);
  const hsize = b.readUInt32LE(12);
  // data starts at 8 + hsize ; header json starts at 16
  const base = 8 + hsize;
  const all = walk(header, '', []);
  const e = all.find(x => x.path === entryPath);
  if (!e) throw new Error('not found: ' + entryPath);
  const buf = Buffer.alloc(e.size);
  fs.readSync(fd, buf, 0, e.size, base + e.offset);
  fs.closeSync(fd);
  return buf;
}

const cmd = process.argv[2] || 'list';
const header = readHeader();
const all = walk(header, '', []);

if (cmd === 'list') {
  all.filter(e => e.path.startsWith('/dist')).forEach(e => console.log(e.path + '\t' + e.size));
  process.exit(0);
}

if (cmd === 'extract') {
  const outDir = process.argv[3] || path.join(__dirname, 'renderer-src');
  fs.mkdirSync(outDir, { recursive: true });
  const maps = all.filter(e => e.path.startsWith('/dist/') && e.path.endsWith('.js.map'));
  let total = 0;
  for (const m of maps) {
    const json = JSON.parse(readEntry(header, m.path).toString('utf8'));
    const sources = json.sources || [];
    const contents = json.sourcesContent || [];
    const base = path.basename(m.path, '.js.map');
    sources.forEach((src, i) => {
      const content = contents[i];
      if (typeof content !== 'string' || !content) return;
      const rel = 'chunk' + base + '__' + src.replace(/^\.\//, '').replace(/^webpack:\/\//, '').replace(/[<>:"|?*]/g, '_').replace(/^\/+/, '');
      const dest = path.join(outDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, content, 'utf8');
      total++;
    });
    console.log(m.path + ' -> ' + sources.length + ' sources');
  }
  console.log('WROTE ' + total + ' files to ' + outDir);
}
