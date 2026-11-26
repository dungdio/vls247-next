// agent1: read-only PE header info (arch, .NET CLR flag)
const fs = require('fs');
const MACHINE = { 0x14c: 'x86', 0x8664: 'x64', 0xaa64: 'arm64', 0x1c0: 'arm' };
function info(p) {
  const b = fs.readFileSync(p);
  if (b[0] !== 0x4d || b[1] !== 0x5a) return { p, err: 'not-MZ' };
  const peOff = b.readUInt32LE(0x3c);
  if (b.readUInt32LE(peOff) !== 0x4550) return { p, err: 'no-PE' };
  const machine = b.readUInt16LE(peOff + 4);
  const optMagic = b.readUInt16LE(peOff + 24);
  const dirBase = peOff + 24 + (optMagic === 0x20b ? 112 : 96);
  const clrRva = b.readUInt32LE(dirBase + 14 * 8);
  const clrSize = b.readUInt32LE(dirBase + 14 * 8 + 4);
  return { p, machine: MACHINE[machine] || '0x' + machine.toString(16), bits: optMagic === 0x20b ? 64 : 32, dotnet: clrSize > 0 && clrRva > 0, size: b.length };
}
const out = [];
for (const p of process.argv.slice(2)) {
  try { const r = info(p); out.push(r); } catch (e) { out.push({ p, err: e.message }); }
}
for (const r of out) console.log([r.p.split(/[\\/]/).pop(), r.err || (r.machine + '/' + r.bits + '-bit'), r.dotnet ? 'DOTNET' : 'native', r.size].join('\t'));

