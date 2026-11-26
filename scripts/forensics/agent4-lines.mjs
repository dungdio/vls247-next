// Agent 4: in số dòng + text cho các pattern then chốt (thay grep win quoting)
import fs from 'node:fs';
const jobs = [
  ['packages/engine/vendor/server/vlstpl_engine/template.js', ['vlsscript', 'background:lightgrey', 'exportToHTMLv2', 'constructHTMLforModernWorship', 'constructHTML(', 'vlswsseal']],
  ['C:/Users/THHTP/vls247/src/server/vlstpl_engine/template.js', ['vlsscript', 'background:lightgrey', 'exportToHTMLv2', 'VLS_BG']],
  ['packages/web/js/views/editor.js', ['sandbox', 'srcdoc', 'previewHtml']],
  ['packages/web/app.css', ['.preview-frame', '--paper']],
  ['packages/api/src/app.mjs', ['/v1/render/preview', 'engine.html']],
  ['packages/engine/src/index.js', ['export const html']],
  ['packages/api/src/pdf.mjs', ['printBackground']],
];
for (const [file, pats] of jobs) {
  const s = fs.readFileSync(file, 'utf8');
  for (const p of pats) {
    let i = s.indexOf(p);
    if (i < 0) { console.log(`${file} :: ${p} => MISSING`); continue; }
    const line = s.slice(0, i).split('\n').length;
    console.log(`${file} :: ${p} => line ${line}`);
  }
}
