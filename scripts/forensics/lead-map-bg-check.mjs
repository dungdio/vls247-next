import fs from 'node:fs';

const mapPath = process.argv[2] || 'analysis/main.prod.js.map';
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const hitIdx = [];
map.sources.forEach((s, i) => {
  const c = map.sourcesContent && map.sourcesContent[i];
  if (c && c.includes('VLS_BG_BASE64')) hitIdx.push(s);
});
console.log('sources with VLS_BG_BASE64:', hitIdx.length, hitIdx.slice(0, 5));

const tpl = map.sources.findIndex((s) => s.replace(/\\/g, '/').endsWith('vlstpl_engine/template.js'));
if (tpl >= 0) {
  const c = map.sourcesContent[tpl] || '';
  const lines = c.split('\n');
  console.log('template source:', map.sources[tpl], 'chars', c.length, 'lines', lines.length);
  const i = lines.findIndex((l) => l.includes('vlsscript'));
  console.log('vlsscript at line', i + 1);
  console.log(lines.slice(Math.max(0, i - 2), i + 10).join('\n'));
  const j = lines.findIndex((l) => l.includes('bg_base64_map'));
  console.log('bg_base64_map import at line', j + 1, j >= 0 ? JSON.stringify(lines[j]) : '');
}
