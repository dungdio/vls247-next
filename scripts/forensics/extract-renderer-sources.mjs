// Trích TẤT CẢ sourcemap trong app.asar -> khôi phục source renderer còn thiếu.
// Ghi vào C:\Users\THHTP\vls247\src-renderer (thư mục riêng, KHÔNG đụng src/ đã có).
// READ ONLY với app gốc; chỉ tạo file mới trong thư mục đích.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ASAR = 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247\\resources\\app.asar';
const TMP = 'C:\\Users\\THHTP\\vls247-next\\analysis\\maps';
const OUT = 'C:\\Users\\THHTP\\vls247\\src-renderer';

mkdirSync(TMP, { recursive: true });
mkdirSync(OUT, { recursive: true });

console.log('[list] app.asar');
const list = execFileSync('npx', ['--no-install', '@electron/asar', 'list', ASAR], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: true,
}).split(/\r?\n/);

const maps = list.filter((l) => l.trim().toLowerCase().endsWith('.map'));
console.log(`[maps] ${maps.length} file .map`);

const written = new Map(); // sourcePath -> {file, bytes}
const stats = [];
let n = 0;
for (const entry of maps) {
    n++;
    const rel = entry.trim().replace(/^\\/, '');
    const local = join(TMP, rel.replace(/[\\/]/g, '__'));
    try {
        if (!existsSync(local)) {
            execFileSync('npx', ['--no-install', '@electron/asar', 'extract-file', ASAR, rel], {
                cwd: TMP,
                stdio: 'ignore',
                shell: true,
            });
            // extract-file ghi ra basename trong cwd
            const base = join(TMP, rel.split(/[\\/]/).pop());
            if (existsSync(base)) {
                writeFileSync(local, readFileSync(base));
                rmSync(base, { force: true });
            }
        }
        if (!existsSync(local)) {
            stats.push({ entry: rel, status: 'extract-failed' });
            continue;
        }
        const json = JSON.parse(readFileSync(local, 'utf8'));
        const sources = json.sources || [];
        const contents = json.sourcesContent || [];
        let w = 0;
        for (let i = 0; i < sources.length; i++) {
            const content = contents[i];
            if (typeof content !== 'string' || !content.trim()) continue;
            // chuẩn hoá đường dẫn nguồn: bỏ ../, webpack://, tiền tố lạ
            let src = String(sources[i])
                .replace(/^webpack:\/\/[^/]*\//, '')
                .replace(/^\.\//, '')
                .replace(/^(\.\.\/)+/, '');
            if (src.startsWith('/')) src = src.slice(1);
            if (!src || src.includes('node_modules/')) continue;
            // giữ bản đầu tiên (main map) — các chunk lặp lại cùng module
            if (written.has(src)) continue;
            const dest = join(OUT, src);
            mkdirSync(dirname(dest), { recursive: true });
            writeFileSync(dest, content);
            written.set(src, { file: dest, bytes: content.length, from: rel });
            w++;
        }
        stats.push({ entry: rel, status: 'ok', sources: sources.length, written: w });
        console.log(`  [${n}/${maps.length}] ${rel}: sources=${sources.length} new=${w}`);
    } catch (e) {
        stats.push({ entry: rel, status: 'error', error: String(e.message || e).slice(0, 200) });
        console.log(`  [${n}/${maps.length}] ${rel}: ERROR ${String(e.message || e).slice(0, 120)}`);
    }
}

// thống kê theo thư mục cấp 1-2
const buckets = {};
for (const [src, info] of written) {
    const parts = src.split(/[\\/]/);
    const key = parts.slice(0, Math.min(3, parts.length - 1)).join('/') || '(root)';
    buckets[key] ??= { files: 0, bytes: 0 };
    buckets[key].files++;
    buckets[key].bytes += info.bytes;
}

const report = {
    asar: ASAR,
    maps: maps.length,
    totalSources: written.size,
    out: OUT,
    buckets,
    perMap: stats,
};
writeFileSync('C:\\Users\\THHTP\\vls247-next\\docs\\forensics\\renderer-sources.json', JSON.stringify(report, null, 1));

const md = [
    '# RENDERER SOURCES — trích từ sourcemap',
    '',
    `Sinh lúc: ${new Date().toISOString()}`,
    `Nguồn: \`${ASAR}\` (${maps.length} file .map)`,
    `Đích: \`${OUT}\` — **${written.size} file** source khôi phục được, không file nào rỗng.`,
    '',
    '## Theo nhóm thư mục',
    '',
    '| nhóm | file | kích thước |',
    '| --- | ---: | ---: |',
    ...Object.entries(buckets)
        .sort((a, b) => b[1].files - a[1].files)
        .map(([k, v]) => `| \`${k}\` | ${v.files} | ${(v.bytes / 1024).toFixed(0)} KB |`),
    '',
    '## Từng map',
    '',
    '| map | trạng thái | sources | file mới |',
    '| --- | --- | ---: | ---: |',
    ...stats.map((s) => `| \`${s.entry}\` | ${s.status} | ${s.sources ?? '-'} | ${s.written ?? '-'} |`),
    '',
    '## Ghi chú',
    '',
    '- Giữ bản đầu tiên gặp của mỗi đường dẫn (main map trước, chunk sau) nên không bị ghi đè lẫn nhau.',
    '- `node_modules/*` bị bỏ (không phải source ứng dụng).',
    '- Thư mục `C:\\Users\\THHTP\\vls247\\src` cũ KHÔNG bị sửa; nó thiếu 188 file renderer và có 2 file bị sửa tay (xem docs/forensics/SOURCE-COVERAGE.md).',
    '',
];
writeFileSync('C:\\Users\\THHTP\\vls247-next\\docs\\forensics\\RENDERER-SOURCES.md', md.join('\n'));

console.log(`\nXONG: ${written.size} file -> ${OUT}`);
console.log('buckets:', JSON.stringify(buckets));
