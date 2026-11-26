// Phase A — kiểm kê toàn bộ nguồn (READ ONLY).
// Xuất docs/forensics/SOURCE-MANIFEST.json + .md: path, size, sha256, loại, thư mục gốc.
// Không sửa, không giải nén, không kết nối DB ghi.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

const ROOTS = [
    { key: 'install', path: 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247', note: 'bản cài giải nén 17/11 (bsdtar) — dùng cho mọi tham chiếu' },
    { key: 'install-v2', path: 'C:\\Users\\THHTP\\Downloads\\vlso247\\VLSO247\\VLSo247', note: 'bản người dùng giải nén lại 24/11' },
    { key: 'downloads', path: 'C:\\Users\\THHTP\\Downloads\\vlso247', note: 'gói gốc: VLSO247.rar, Setup, vlsdb.gz', maxDepth: 1 },
    { key: 'recovered-src', path: 'C:\\Users\\THHTP\\vls247\\src', note: 'source backend trích từ sourcemap' },
    { key: 'recovered-tools', path: 'C:\\Users\\THHTP\\vls247\\tools', note: 'harness golden chạy code gốc' },
    { key: 'analysis', path: 'C:\\Users\\THHTP\\vls247-next\\analysis', note: 'bundle trích từ app.asar + license_v5' },
];

const OUT_DIR = 'docs/forensics';
mkdirSync(OUT_DIR, { recursive: true });

function sha256(file) {
    return new Promise((resolve) => {
        const h = createHash('sha256');
        const s = createReadStream(file);
        s.on('data', (c) => h.update(c));
        s.on('error', () => resolve(null));
        s.on('end', () => resolve(h.digest('hex')));
    });
}

function classify(ext) {
    const e = ext.toLowerCase();
    if (['.js', '.mjs', '.cjs', '.ts', '.jsx'].includes(e)) return 'code-js';
    if (['.json', '.env', '.map'].includes(e)) return 'data-json';
    if (['.html', '.htm', '.css', '.svg'].includes(e)) return 'web';
    if (['.dll', '.exe', '.node', '.bin', '.dat', '.pak', '.pdb'].includes(e)) return 'binary';
    if (['.ttf', '.otf', '.woff', '.woff2'].includes(e)) return 'font';
    if (['.zip', '.rar', '.gz', '.asar'].includes(e)) return 'archive';
    if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico'].includes(e)) return 'image';
    if (['.md', '.txt', '.log'].includes(e)) return 'text';
    return 'other';
}

function walk(root, maxDepth, depth = 0, acc = []) {
    let entries;
    try {
        entries = readdirSync(root, { withFileTypes: true });
    } catch {
        return acc;
    }
    for (const ent of entries) {
        const full = join(root, ent.name);
        if (ent.isDirectory()) {
            if (maxDepth !== undefined && depth >= maxDepth) continue;
            walk(full, maxDepth, depth + 1, acc);
        } else if (ent.isFile()) {
            acc.push(full);
        }
    }
    return acc;
}

const files = [];
for (const root of ROOTS) {
    if (!existsSync(root.path)) {
        console.log(`[skip] ${root.key}: không tồn tại ${root.path}`);
        continue;
    }
    console.log(`[walk] ${root.key}: ${root.path}`);
    const list = walk(root.path, root.maxDepth);
    for (const full of list) {
        let st;
        try {
            st = statSync(full);
        } catch {
            continue;
        }
        files.push({
            root: root.key,
            note: root.note,
            path: full,
            rel: relative(root.path, full),
            name: basename(full),
            ext: extname(full),
            size: st.size,
            mtime: st.mtime.toISOString(),
            kind: classify(extname(full)),
        });
    }
}

console.log(`[hash] ${files.length} file`);
let done = 0;
for (const f of files) {
    f.sha256 = await sha256(f.path);
    done++;
    if (done % 500 === 0) console.log(`  ${done}/${files.length}`);
}

const byRoot = {};
const byKind = {};
for (const f of files) {
    byRoot[f.root] ??= { files: 0, bytes: 0 };
    byRoot[f.root].files++;
    byRoot[f.root].bytes += f.size;
    byKind[f.kind] ??= { files: 0, bytes: 0 };
    byKind[f.kind].files++;
    byKind[f.kind].bytes += f.size;
}

const report = {
    generatedAt: new Date().toISOString(),
    roots: ROOTS,
    totals: { files: files.length, bytes: files.reduce((s, f) => s + f.size, 0) },
    byRoot,
    byKind,
    files,
};
writeFileSync(join(OUT_DIR, 'SOURCE-MANIFEST.json'), JSON.stringify(report, null, 1));

const fmt = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${(n / 1024).toFixed(0)} KB` : `${n} B`);
const lines = [
    '# SOURCE-MANIFEST',
    '',
    `Sinh lúc: ${report.generatedAt} — **read-only**, không giải nén/không sửa nguồn.`,
    '',
    `Tổng: **${files.length} file**, ${fmt(report.totals.bytes)}.`,
    '',
    '## Theo thư mục gốc',
    '',
    '| root | file | dung lượng | ghi chú |',
    '| --- | ---: | ---: | --- |',
    ...ROOTS.map((r) => {
        const s = byRoot[r.key] ?? { files: 0, bytes: 0 };
        return `| \`${r.key}\` | ${s.files} | ${fmt(s.bytes)} | ${r.note} |`;
    }),
    '',
    '## Theo loại file',
    '',
    '| loại | file | dung lượng |',
    '| --- | ---: | ---: |',
    ...Object.entries(byKind)
        .sort((a, b) => b[1].files - a[1].files)
        .map(([k, v]) => `| ${k} | ${v.files} | ${fmt(v.bytes)} |`),
    '',
    '## File lớn nhất (≥ 5 MB)',
    '',
    '| file | loại | dung lượng | sha256 (12) |',
    '| --- | --- | ---: | --- |',
    ...files
        .filter((f) => f.size >= 5 * 1024 * 1024)
        .sort((a, b) => b.size - a.size)
        .slice(0, 40)
        .map((f) => `| \`${f.path.replace(/\\/g, '/')}\` | ${f.kind} | ${fmt(f.size)} | \`${(f.sha256 ?? '').slice(0, 12)}\` |`),
    '',
    '## Ghi chú kiểm kê',
    '',
    '- `install` = bản cài đã giải nén bằng bsdtar ngày 17/11 (xem `docs/audit/DATA-AUDIT.md` §9) — dùng làm chuẩn tham chiếu.',
    '- `install-v2` = bản người dùng tự giải nén lại ngày 24/11; nội dung dự kiến giống `install`, chưa so từng file.',
    '- `downloads` chỉ quét độ sâu 1 để lấy 3 gói gốc (rar / setup / vlsdb.gz), không đi vào cây đã giải nén.',
    '- `analysis` chứa `main.prod.js` (21 MB), `renderer.prod.js` (1.9 MB), `dist/style.css`, `license_v5/*` — trích từ `app.asar`.',
    '- CHƯA hash bên trong `app.asar` (173 880 093 B) và bên trong `VLSO247.rar` (264 MB) — chỉ hash gói; nội dung từng entry là việc của bước sau.',
    '',
];
writeFileSync(join(OUT_DIR, 'SOURCE-MANIFEST.md'), lines.join('\n'));

console.log(`\nXong: ${files.length} file, ${fmt(report.totals.bytes)}`);
console.log(`-> ${join(OUT_DIR, 'SOURCE-MANIFEST.json')}`);
console.log(`-> ${join(OUT_DIR, 'SOURCE-MANIFEST.md')}`);
console.log('\nbyRoot:', JSON.stringify(byRoot));
console.log('byKind:', JSON.stringify(byKind));
