import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247\\fonts';

function walk(d, out=[]) {
  for (const e of fs.readdirSync(d, {withFileTypes:true})) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.ttf$/i.test(e.name)) out.push(p);
  }
  return out;
}

function u16(b,o){return b.readUInt16BE(o);} 
function u32(b,o){return b.readUInt32BE(o);}

function parseNames(b) {
  const numTables = u16(b,4);
  let nameOff = -1;
  for (let i=0;i<numTables;i++){
    const rec = 12 + i*16;
    const tag = b.toString('latin1', rec, rec+4);
    if (tag === 'name') nameOff = u32(b, rec+8);
  }
  const res = {family:null, subfamily:null, full:null, ps:null, typoFamily:null, typoSub:null, prefFamily:null, prefSub:null, version:null, hasNameTable: nameOff>=0};
  if (nameOff < 0) return res;
  const count = u16(b, nameOff+2);
  const stringOff = nameOff + u16(b, nameOff+4);
  const pick = {};
  for (let i=0;i<count;i++){
    const r = nameOff + 6 + i*12;
    const platformID = u16(b,r);
    const encodingID = u16(b,r+2);
    const languageID = u16(b,r+4);
    const nameID = u16(b,r+6);
    const len = u16(b,r+8);
    const off = u16(b,r+10);
    const raw = b.subarray(stringOff+off, stringOff+off+len);
    let s;
    if (platformID === 3 || platformID === 0) {
      // UTF-16BE
      let acc='';
      for (let k=0;k+1<raw.length;k+=2) acc += String.fromCharCode(raw.readUInt16BE(k));
      s = acc;
    } else {
      s = raw.toString('latin1');
    }
    const score = (platformID===3?2:platformID===0?1:0);
    const key = nameID;
    if (!(key in pick) || pick[key].score < score) pick[key] = {score, s, platformID, languageID};
  }
  const g = n => pick[n] ? pick[n].s : null;
  res.family = g(1); res.subfamily = g(2); res.full = g(4); res.ps = g(6);
  res.typoFamily = g(16); res.typoSub = g(17); res.prefFamily = g(21); res.prefSub = g(22); res.version = g(5);
  res.all = Object.fromEntries(Object.entries(pick).map(([k,v])=>[k, v.s]));
  return res;
}

function parseCmap(b) {
  const numTables = u16(b,4);
  let off = -1, len = 0;
  for (let i=0;i<numTables;i++){
    const rec = 12 + i*16;
    if (b.toString('latin1', rec, rec+4) === 'cmap') { off = u32(b, rec+8); len = u32(b, rec+12); }
  }
  const out = {subtables:[], cps:null, latinBasic:false, vietnamese:false, cjk:0, cjkExtB:0, nomPUA:0, totalCps:0};
  if (off < 0) return out;
  const n = u16(b, off+2);
  const cps = new Set();
  for (let i=0;i<n;i++){
    const r = off + 4 + i*8;
    const platformID = u16(b,r), encodingID = u16(b,r+2), sub = off + u32(b,r+4);
    const fmt = u16(b, sub);
    out.subtables.push({platformID, encodingID, format:fmt});
    if (fmt === 4) {
      const segX2 = u16(b, sub+6);
      const ends = sub+14, starts = ends + segX2 + 2, deltas = starts + segX2, rangeOffs = deltas + segX2;
      for (let s=0; s<segX2/2; s++){
        const end = u16(b, ends + s*2);
        const start = u16(b, starts + s*2);
        if (start === 0xFFFF) continue;
        const d = u16(b, deltas + s*2);
        const ro = u16(b, rangeOffs + s*2);
        for (let c=start; c<=end && c<0xFFFF; c++){
          let glyph;
          if (ro === 0) glyph = (c + d) & 0xFFFF;
          else {
            const gi = rangeOffs + s*2 + ro + (c - start)*2;
            if (gi + 1 >= b.length) continue;
            glyph = u16(b, gi);
            if (glyph !== 0) glyph = (glyph + d) & 0xFFFF;
          }
          if (glyph) cps.add(c);
        }
      }
    } else if (fmt === 12) {
      const nGroups = u32(b, sub+12);
      for (let g=0; g<nGroups; g++){
        const p = sub + 16 + g*12;
        const start = u32(b,p), end = u32(b,p+4);
        for (let c=start; c<=end && c<=0x10FFFF; c++) cps.add(c);
      }
    }
  }
  out.totalCps = cps.size;
  out.latinBasic = 'A'.charCodeAt(0) && cps.has(65) && cps.has(90) && cps.has(97);
  out.vietnamese = cps.has(0x1EBF) || cps.has(0x1EC7) || cps.has(0x0110) || cps.has(0x1EA1);
  let cjk=0, extB=0, pua=0;
  for (const c of cps){
    if (c>=0x4E00 && c<=0x9FFF) cjk++;
    else if (c>=0x20000 && c<=0x2FFFF) extB++;
    if (c>=0xF000 && c<=0xF0FF) pua++;
  }
  out.cjk=cjk; out.cjkExtB=extB; out.nomPUA=pua;
  out.cps = [...cps];
  return out;
}

const files = walk(ROOT);
const results = [];
for (const f of files){
  const b = fs.readFileSync(f);
  const names = parseNames(b);
  const cmap = parseCmap(b);
  const cpList = cmap.cps || [];
  delete cmap.cps;
  results.push({
    file: path.relative(ROOT, f).replace(/\\/g,'/'),
    bytes: b.length,
    ...names,
    cmapSummary: cmap,
    sampleCps: cpList.slice(0,40),
  });
  console.log('OK', path.basename(f), names.family, '| cjk', cmap.cjk, 'extB', cmap.cjkExtB);
}
fs.writeFileSync('C:\\Users\\THHTP\\vls247-next\\docs\\forensics\\_fontprobe.json', JSON.stringify(results,null,1), 'utf8');
console.log('TOTAL', results.length);
