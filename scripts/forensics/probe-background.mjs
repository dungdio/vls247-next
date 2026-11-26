// Probe đọc: so CSS nền/hoa văn giữa reference (code gốc) và candidate (engine port).
// Chỉ đọc file, không sửa gì.
import { readFileSync } from 'node:fs';

const id = process.argv[2] || '1';
const refPath = `docs/audit/ref/${id}.json`;
const candPath = `docs/audit/cand-cold2/${id}.json`;

function collectStrings(node, out = [], keyPath = '$') {
    if (typeof node === 'string') out.push({ path: keyPath, value: node });
    else if (Array.isArray(node)) node.forEach((v, i) => collectStrings(v, out, `${keyPath}[${i}]`));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) collectStrings(v, out, `${keyPath}.${k}`);
    return out;
}

function summarize(file, label) {
    let json;
    try {
        json = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        console.log(`${label}: KHÔNG có file ${file}`);
        return null;
    }
    const strings = collectStrings(json).filter((s) => s.value.includes('<') && s.value.length > 2000);
    const html = strings.map((s) => s.value).join('\n');
    const bg = html.match(/background[a-z-]*\s*:\s*[^;"'}]{0,80}/gi) || [];
    const imgs = html.match(/<img[^>]{0,120}/gi) || [];
    const urlData = html.match(/url\((['"]?)data:[^)]{0,40}/gi) || [];
    const gradients = html.match(/linear-gradient\([^)]{0,80}/gi) || [];
    const colors = [...new Set((html.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]{0,40}\)/g) || []))].slice(0, 30);
    const papers = [...new Set(html.match(/@page[^}]{0,80}/gi) || [])].slice(0, 5);
    console.log(`\n=== ${label} (${file}) ===`);
    console.log('string fields with html:', strings.map((s) => `${s.path} len=${s.value.length}`).join(', '));
    console.log('html total:', html.length);
    console.log('background decls:', bg.length, '| distinct:', [...new Set(bg)].slice(0, 12));
    console.log('img tags:', imgs.length, '| data urls:', urlData.length, '| gradients:', [...new Set(gradients)].slice(0, 5));
    console.log('colors:', colors.join(' '));
    console.log('@page:', papers);
    return { html, bg, imgs };
}

const r = summarize(refPath, 'REFERENCE (gốc)');
const c = summarize(candPath, 'CANDIDATE (Next)');
if (r && c) {
    console.log('\n=== so sánh ===');
    console.log('ref bg decls:', r.bg.length, '| cand bg decls:', c.bg.length);
    console.log('ref img tags:', r.imgs.length, '| cand img tags:', c.imgs.length);
    console.log('html giống nhau:', r.html === c.html);
}
