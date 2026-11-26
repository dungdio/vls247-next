// Kiểm nhanh: HTML sinh ra có window.VLS_BG_BASE64 đúng khổ giấy không.
import fs from 'node:fs';
import engine from '../../packages/engine/dist/engine.cjs';

const URI = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
const id = Number(process.argv[2] || 504);
const lang = process.argv[3] || 'qn';

await engine.init({
  access: await engine.createModelsAccess({ uri: URI }),
  fontsDir: process.env.VLS_FONTS_DIR,
  allowTemplateWrite: false,
});

const out = await engine.render(id, '5e6ba55461f2960994c74637', { lang });
console.log('render out type', typeof out, Array.isArray(out) ? 'array len ' + out.length : Object.keys(out || {}).join(','));
const w = out && out.worships && out.worships[0];
console.log('worship keys', w ? Object.keys(w).join(',') : 'none');
const raw = (w && (w.lshtml || w.html)) || (typeof out === 'string' ? out : '');
const html = typeof raw === 'string' ? raw : engine.html ? engine.html(raw) : String(raw);
if (typeof raw !== 'string') console.log('lshtml type', typeof raw, Object.keys(raw || {}).join(','));
const m = html.match(/window\.VLS_BG_BASE64 = "(data:image\/jpeg;base64,[^"]+)"/);
console.log('template', id, lang, 'htmlLength', html.length);
if (!m) {
  console.log('KHÔNG thấy VLS_BG_BASE64');
  process.exit(1);
}
const b64 = m[1];
const bytes = Buffer.from(b64.split(',')[1], 'base64');
console.log('bg base64 chars', b64.length, 'jpeg bytes', bytes.length, 'magic', bytes.subarray(0, 3).toString('hex'));
const papers = JSON.parse(fs.readFileSync('docs/forensics/assets/paper/index.json', 'utf8'));
const list = Array.isArray(papers) ? papers : papers.papers || Object.values(papers);
for (const p of list) {
  if (bytes.length === (p.bytes || p.size)) console.log('khớp ảnh:', p.key || p.paper, p.width + 'x' + p.height);
}
process.exit(0);
