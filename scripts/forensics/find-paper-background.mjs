// Tìm nguồn "nền vàng + hoa văn" trong app gốc: quét app.html, style.css, renderer.prod.js,
// và HTML render để tìm background hình ảnh / gradient / data URI. Chỉ đọc.
import { readFileSync, existsSync } from 'node:fs';

const files = ['analysis/app.html', 'analysis/dist-style.css', 'analysis/renderer.prod.js', 'analysis/main.prod.js'];

for (const f of files) {
    if (!existsSync(f)) {
        console.log(`-- ${f}: KHÔNG CÓ`);
        continue;
    }
    const s = readFileSync(f, 'utf8');
    const decls = [...new Set(s.match(/background[a-zA-Z-]*\s*:\s*[^;"'}]{0,120}/g) || [])];
    const dataUri = (s.match(/data:image\/[a-z+.-]+;base64,/g) || []).length;
    const repeat = [...new Set(s.match(/repeating-[a-z-]+\([^)]{0,90}/g) || [])];
    const urls = [...new Set(s.match(/url\((['"]?)[^)'"]{0,120}\1\)/g) || [])];
    console.log(`\n=== ${f} (${s.length} chars) ===`);
    console.log('background decls:', decls.length);
    for (const d of decls.slice(0, 20)) console.log('   ', d.slice(0, 160));
    console.log('data:image base64:', dataUri, '| repeating:', repeat.slice(0, 6));
    const interesting = urls.filter((u) => !/node_modules|\.(woff2?|ttf|eot)\b/.test(u));
    console.log('url() non-font:', interesting.length, interesting.slice(0, 12));
}

// Trong HTML render: tìm các thuộc tính có màu / nền trên cell
const html = JSON.parse(readFileSync('docs/audit/ref/1.json', 'utf8')).result.worships[0].lshtml.html;
const colorAttrs = [...new Set(html.match(/(?:background-color|bgcolor|border-color)\s*[:=]\s*[^;"'\s>]{0,30}/gi) || [])];
console.log('\n=== ref HTML: các thuộc tính màu ===');
console.log('count:', colorAttrs.length, colorAttrs.slice(0, 20));
const styles = [...new Set(html.match(/style="[^"]{0,200}"/g) || [])];
console.log('style attr mẫu:', styles.slice(0, 6));
