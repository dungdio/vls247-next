#!/usr/bin/env node
/**
 * So REFERENCE (code gốc) với CANDIDATE (engine port của ta) ở mức L1/L2.
 *
 *   node scripts/audit/compare-html.mjs [--ref docs/audit/ref] [--cand docs/audit/cand]
 *   node scripts/audit/compare-html.mjs --self-test     # chứng minh bộ so bắt được sai lệch
 *
 * Quy ước:
 *   - HTML giống từng byte  → L1 và L2 PASS (nội dung + cấu trúc/style tất định như nhau).
 *   - Khác  → tách token text (L1) và token tag+attr đã chuẩn hoá thứ tự (L2), báo vị trí
 *     khác đầu tiên + đếm toàn bộ. KHÔNG có ngưỡng "gần đúng": khác là FAIL, ghi rõ khác gì.
 *   - L3 (ảnh) / L4 (PDF) KHÔNG nằm ở đây — cần output app gốc chạy Chromium.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FAMILY, SAMPLES } from './samples.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};

/** lshtml từ engine: string | array<string> | {html} | object */
export function toPages(lshtml) {
    if (lshtml == null) return [];
    if (typeof lshtml === 'string') return [lshtml];
    if (Array.isArray(lshtml)) return lshtml.map(String);
    if (typeof lshtml.html === 'string') return [lshtml.html];
    return [JSON.stringify(lshtml)];
}

const TOKEN = /<[^>]*>|[^<]+/g;
const decode = s => s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

/** Chuẩn hoá một tag: tên + attrs (thứ tự attr và thứ tự khai báo trong style được sắp lại). */
function normTag(tag) {
    const body = tag.slice(1, -1).trim();
    if (!body) return '';
    const m = /^([a-zA-Z0-9-]+)/.exec(body);
    const name = m ? m[1].toLowerCase() : body.toLowerCase();
    const attrs = {};
    const attrRe = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let a;
    while ((a = attrRe.exec(body))) {
        const key = a[1].toLowerCase();
        let val = a[3] !== undefined ? a[3] : (a[4] !== undefined ? a[4] : a[5]);
        if (key === 'style') {
            val = val.split(';').map(d => d.trim()).filter(Boolean)
                .map(d => {
                    const i = d.indexOf(':');
                    return i < 0 ? d : `${d.slice(0, i).trim()}:${d.slice(i + 1).trim()}`;
                })
                .sort().join(';');
        }
        attrs[key] = val;
    }
    return `${name}{${Object.keys(attrs).sort().map(k => `${k}=${attrs[k]}`).join(',')}}`;
}

export function tokens(html) {
    const out = [];
    for (const t of (html.match(TOKEN) || [])) {
        if (t.startsWith('<')) {
            const tag = normTag(t);
            if (tag) out.push({ kind: 'tag', value: tag, raw: t });
        } else {
            const text = decode(t).replace(/\s+/g, ' ').trim();
            if (text) out.push({ kind: 'text', value: text, raw: t });
        }
    }
    return out;
}

const ctx = (s, i) => {
    const from = Math.max(0, i - 40);
    return `${from > 0 ? '…' : ''}${s.slice(from, i + 80).replace(/\s+/g, ' ')}…`;
};

/** So 2 chuỗi token: trả danh sách khác biệt (giới hạn `limit`) + tổng số. */
export function diffTokens(a, b, limit = 8) {
    const diffs = [];
    let total = 0;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
        const x = a[i];
        const y = b[i];
        if (x && y && x.kind === y.kind && x.value === y.value) continue;
        total += 1;
        if (diffs.length < limit) {
            diffs.push({
                index: i,
                ref: x ? `${x.kind}:${x.kind === 'text' ? x.value.slice(0, 120) : x.raw.slice(0, 160)}` : '(hết trang)',
                cand: y ? `${y.kind}:${y.kind === 'text' ? y.value.slice(0, 120) : y.raw.slice(0, 160)}` : '(hết trang)',
                refCtx: x ? ctx(x.kind === 'text' ? x.value : a.map(t => t.value).join(' '), 0) : '',
            });
        }
    }
    return { total, diffs, refLen: a.length, candLen: b.length };
}

/** So một mẫu: trả {verdict, detail, pages}. */
export function compareSample(refWorships, candWorships) {
    const refPages = refWorships.flatMap(w => toPages(w.lshtml));
    const candPages = candWorships.flatMap(w => toPages(w.lshtml));
    const detail = [];
    let verdict = 'PASS';

    if (refPages.length !== candPages.length) {
        verdict = 'FAIL';
        detail.push(`số trang: ref=${refPages.length} cand=${candPages.length}`);
    }
    let pageRows = 0;
    let byteEqual = 0;
    const diffs = [];
    for (let i = 0; i < Math.min(refPages.length, candPages.length); i += 1) {
        pageRows += 1;
        if (refPages[i] === candPages[i]) { byteEqual += 1; continue; }
        // L1: text thuần
        const refText = tokens(refPages[i]).filter(t => t.kind === 'text').map(t => t.value);
        const candText = tokens(candPages[i]).filter(t => t.kind === 'text').map(t => t.value);
        const textDiff = diffTokens(refText.map(v => ({ kind: 'text', value: v })), candText.map(v => ({ kind: 'text', value: v })), 5);
        // L2: cấu trúc + style/attr
        const tagDiff = diffTokens(tokens(refPages[i]).filter(t => t.kind === 'tag'), tokens(candPages[i]).filter(t => t.kind === 'tag'), 5);
        if (textDiff.total === 0 && tagDiff.total === 0) {
            // khác byte nhưng token đã chuẩn hoá trùng nhau: chỉ là thứ tự attr/style, không đổi render
            detail.push(`trang ${i + 1}: khác byte do thứ tự attr/style, token chuẩn hoá trùng`);
            continue;
        }
        const kind = textDiff.total > 0 ? 'L1 (nội dung)' : 'L2 (cấu trúc/style)';
        verdict = 'FAIL';
        detail.push(`trang ${i + 1}: khác ${kind} — text tokens khác ${textDiff.total} (ref ${textDiff.refLen}/cand ${textDiff.candLen}), tag/attr khác ${tagDiff.total} (ref ${tagDiff.refLen}/cand ${tagDiff.candLen})`);
        diffs.push({ page: i + 1, textDiff: textDiff.diffs, tagDiff: tagDiff.diffs });
    }
    if (verdict === 'PASS' && pageRows > 0 && byteEqual === pageRows) detail.push(`giống từng byte (${pageRows} trang)`);
    return { verdict, detail, pages: pageRows, byteEqual, diffs };
}

// ---------------------------------------------------------------- self-test
function selfTest() {
    const sample = '<div class="c" style="font-size:18px;margin-top:0px">Hà Bá Thuỷ Quan</div><p>Chi năm cúng</p>';
    const reorder = '<div style="margin-top:0px;font-size:18px" class="c">Hà Bá Thuỷ Quan</div><p>Chi năm cúng</p>';
    const textChanged = '<div class="c" style="font-size:18px;margin-top:0px">Hà Bá Thuỷ Quan (sửa)</div><p>Chi năm cúng</p>';
    const styleChanged = '<div class="c" style="font-size:19px;margin-top:0px">Hà Bá Thuỷ Quan</div><p>Chi năm cúng</p>';
    const wrap = html => [{ lshtml: html }];

    const cases = [
        ['giống hệt', wrap(sample), wrap(sample), 'PASS'],
        ['chỉ đổi thứ tự attr/style', wrap(sample), wrap(reorder), 'PASS'],
        ['đổi 1 ký tự nội dung', wrap(sample), wrap(textChanged), 'FAIL'],
        ['đổi font-size 18→19px', wrap(sample), wrap(styleChanged), 'FAIL'],
    ];
    let bad = 0;
    for (const [name, r, c, expect] of cases) {
        const got = compareSample(r, c).verdict;
        const ok = got === expect;
        if (!ok) bad += 1;
        console.log(`${ok ? 'OK  ' : 'BAD '} self-test: ${name} → ${got} (mong đợi ${expect})`);
    }
    console.log(bad === 0 ? '\nSELF-TEST OK — bộ so bắt được cả nội dung lẫn style, không bắt nhầm thứ tự attr.' : `\nSELF-TEST FAIL ${bad}/${cases.length}`);
    process.exit(bad === 0 ? 0 : 1);
}

if (argv.includes('--self-test')) selfTest();

// ---------------------------------------------------------------- run
const refDir = path.resolve(repo, arg('ref', 'docs/audit/ref'));
const candDir = path.resolve(repo, arg('cand', 'docs/audit/cand'));
const outDir = path.resolve(repo, arg('out', 'docs/audit'));
const ids = arg('ids', '')
    ? arg('ids', '').split(',').map(s => Number(s.trim())).filter(Boolean)
    : SAMPLES.map(s => s.id);

const rows = [];
for (const id of ids) {
    const rf = path.join(refDir, `${id}.json`);
    const cf = path.join(candDir, `${id}.json`);
    if (!existsSync(rf) || !existsSync(cf)) {
        rows.push({ id, verdict: 'UNVERIFIED', detail: [!existsSync(rf) ? `thiếu reference ${path.relative(repo, rf)}` : '', !existsSync(cf) ? `thiếu candidate ${path.relative(repo, cf)}` : ''].filter(Boolean).join('; ') });
        console.log(`UNVERIFIED ${id} — thiếu file`);
        continue;
    }
    const ref = JSON.parse(readFileSync(rf, 'utf8'));
    const cand = JSON.parse(readFileSync(cf, 'utf8'));
    const cmp = compareSample(ref.result.worships, cand.result.worships);
    rows.push({ id, family: FAMILY, ...cmp, lsname: { ref: ref.report.lsname, cand: cand.report.lsname } });
    console.log(`${cmp.verdict} ${id} — ${cmp.detail.join(' | ')}`);
    for (const d of cmp.diffs.slice(0, 2)) {
        for (const t of d.textDiff.slice(0, 2)) console.log(`    L1 trang ${d.page} #${t.index} ref=${t.ref} cand=${t.cand}`);
        for (const t of d.tagDiff.slice(0, 2)) console.log(`    L2 trang ${d.page} #${t.index} ref=${t.ref} cand=${t.cand}`);
    }
}

mkdirSync(outDir, { recursive: true });
const summary = {
    generatedAt: new Date().toISOString(),
    levels: 'L1 = nội dung text; L2 = cấu trúc/thứ tự tag + attr + style; L3/L4 = xem REFERENCE-METHOD.md (chưa có reference)',
    refDir: path.relative(repo, refDir), candDir: path.relative(repo, candDir),
    rows,
};
writeFileSync(path.join(outDir, 'compare-l1l2.json'), JSON.stringify(summary, null, 2), 'utf8');
const fail = rows.filter(r => r.verdict !== 'PASS').length;
console.log(`\nKẾT QUẢ: ${rows.length - fail}/${rows.length} PASS → ${path.relative(repo, path.join(outDir, 'compare-l1l2.json'))}`);
process.exit(fail === 0 ? 0 : 1);
