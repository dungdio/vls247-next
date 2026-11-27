// Read-only scan helper for VLS247 forensics. Never writes outside its own output.
import fs from 'node:fs';
import path from 'node:path';

const dec = (buf) => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return Buffer.from(buf.toString('latin1'), 'latin1').toString('utf8'); }
};
export const readText = (p) => dec(fs.readFileSync(p));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

const [, , cmd, ...rest] = process.argv;

if (cmd === 'grep') {
  const [pattern, ...roots] = rest;
  const re = new RegExp(pattern);
  for (const root of roots) {
    const st = fs.statSync(root);
    const files = st.isDirectory() ? walk(root).filter(f => /\.(js|jsx|json|html|mjs)$/.test(f)) : [root];
    for (const f of files) {
      let t; try { t = readText(f); } catch { continue; }
      const lines = t.split(/\r?\n/);
      lines.forEach((l, i) => { if (re.test(l)) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 400)}`); });
    }
  }
}
else if (cmd === 'dump') {
  const [file, from, to] = rest;
  const lines = readText(file).split(/\r?\n/);
  const a = Math.max(0, (+from || 1) - 1), b = Math.min(lines.length, +to || lines.length);
  for (let i = a; i < b; i++) console.log(`${i + 1}: ${lines[i]}`);
}
else if (cmd === 'ls') {
  const [root] = rest;
  for (const f of walk(root)) console.log(`${f}  ${fs.statSync(f).size}`);
}
