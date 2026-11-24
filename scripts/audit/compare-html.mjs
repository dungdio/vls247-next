#!/usr/bin/env node
/**
 * So REFERENCE (code gốc, DB vls) với CANDIDATE (engine port, DB vls2) — phủ toàn bộ lòng sớ.
 *
 *   node scripts/audit/compare-html.mjs                      # mọi id có checkpoint hai bên
 *   node scripts/audit/compare-html.mjs --self-test          # chứng minh bộ so bắt được sai lệch
 *
 * Phân loại từng mẫu: PASS / FAIL / ERROR / TIMEOUT / NOT TESTED.
 * FAIL → ghi docs/audit/fails/<id>.json (khác biệt đầu tiên + dữ liệu điều tra đầy đủ).
 * Không có ngưỡng "gần đúng": khác byte là FAIL.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const refDir = path.resolve(repo, arg('ref', 'docs/audit/ref'));
const candDir = path.resolve(repo, arg('cand', 'docs/audit/cand'));
const outDir = path.resolve(repo, arg('out', 'docs/audit'));
const failDir = path.join(outDir, 'fails');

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
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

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
            val = val.split(';').map(d => d.trim()).filter(Boolean).map(d => {
                const i = d.indexOf(':');
                return i < 0 ? d : `${d.slice(0, i).trim()}:${d.slice(i + 1).trim()}`;
            }).sort().join(';');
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

export function diffTokens(a, b, limit = 8) {
    const diffs = [];
    let total = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const x = a[i];
        const y = b[i];
        if (x && y && x.kind === y.kind && x.value === y.value) continue;
        total += 1;
        if (diffs.length < limit) {
            diffs.push({
                index: i,
                ref: x ? (x.kind === 'text' ? x.value.slice(0, 400) : String(x.raw).slice(0, 500)) : '(hết)',
                cand: y ? (y.kind === 'text' ? y.value.slice(0, 400) : String(y.raw).slice(0, 500)) : '(hết)',
            });
        }
    }
    return { total, diffs, refLen: a.length, candLen: b.length };
}

/** So một mẫu với dữ liệu điều tra đầy đủ khi FAIL. */
export function compareSample(refWorships, candWorships) {
    const refPages = refWorships.flatMap(w => toPages(w.lshtml));
    const candPages = candWorships.flatMap(w => toPages(w.lshtml));
    const detail = [];
    const diffs = [];
    let verdict = 'PASS';

    if (refPages.length !== candPages.length) {
        verdict = 'FAIL';
        detail.push(`số trang: ref=${refPages.length} cand=${candPages.length}`);
    }
    let byteEqual = 0;
    for (let i = 0; i < Math.min(refPages.length, candPages.length); i += 1) {
        if (refPages[i] === candPages[i]) { byteEqual += 1; continue; }
        const refT = tokens(refPages[i]);
        const candT = tokens(candPages[i]);
        const textDiff = diffTokens(refT.filter(t => t.kind === 'text'), candT.filter(t => t.kind === 'text'), 10);
        const tagDiff = diffTokens(refT.filter(t => t.kind === 'tag'), candT.filter(t => t.kind === 'tag'), 10);
        if (textDiff.total === 0 && tagDiff.total === 0) {
            detail.push(`trang ${i + 1}: khác byte do thứ tự attr/style, token chuẩn hoá trùng`);
            continue;
        }
        verdict = 'FAIL';
        detail.push(`trang ${i + 1}: khác ${textDiff.total > 0 ? 'L1 (nội dung)' : 'L2 (cấu trúc/style)'} — text ${textDiff.total} (${textDiff.refLen}/${textDiff.candLen}), tag/attr ${tagDiff.total} (${tagDiff.refLen}/${tagDiff.candLen})`);
        diffs.push({
            page: i + 1,
            refBytes: refPages[i].length, candBytes: candPages[i].length,
            textDiff, tagDiff,
        });
    }
    return { verdict, detail, pages: Math.max(refPages.length, candPages.length), byteEqual, diffs };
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
    console.log(bad === 0 ? '\nSELF-TEST OK' : `\nSELF-TEST FAIL ${bad}/${cases.length}`);
    process.exit(bad === 0 ? 0 : 1);
}
if (argv.includes('--self-test')) selfTest();

// ---------------------------------------------------------------- run
const load = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const refCk = load(path.join(refDir, 'checkpoint.json'), { rows: {} });
const candCk = load(path.join(candDir, 'checkpoint.json'), { rows: {} });
const ids = [...new Set([...Object.keys(refCk.rows || {}), ...Object.keys(candCk.rows || {})].map(Number))].sort((a, b) => a - b);

// metadata để báo coverage theo nhánh render (chỉ đọc)
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
const meta = new Map();
try {
    const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;
    const cli = new MongoClient(uri, { useUnifiedTopology: true });
    await cli.connect();
    const cur = cli.db().collection('longsos').find({}, {
        projection: { _id: 1, name: 1, lang: 1, kind: 1, placeholders: 1, cacBoSo: 1, seal: 1, 'template.A3s.cells': 1 },
    });
    for await (const d of cur) {
        const cells = d.template && d.template.A3s && Array.isArray(d.template.A3s.cells) ? d.template.A3s.cells.length : null;
        meta.set(Number(d._id), {
            name: d.name, lang: d.lang, kind: d.kind,
            cells, placeholders: Array.isArray(d.placeholders) ? d.placeholders.length : null,
            boSo: Array.isArray(d.cacBoSo) ? d.cacBoSo.length : null,
            sealFields: d.seal ? Object.keys(d.seal).length : null,
        });
    }
    await cli.close();
} catch (e) {
    console.error(`(không đọc được metadata: ${e.message})`);
}

mkdirSync(failDir, { recursive: true });
const rows = [];
const counts = { PASS: 0, FAIL: 0, ERROR: 0, 'ERROR-PARITY': 0, TIMEOUT: 0, 'NOT TESTED': 0 };
const started = Date.now();

for (const id of ids) {
    const m = meta.get(id) || {};
    const rs = refCk.rows[id] || {};
    const cs = candCk.rows[id] || {};
    const base = {
        id, name: m.name || rs.lsname || cs.lsname || null, lang: m.lang || null, kind: m.kind || null,
        cellsA3s: m.cells ?? null, placeholders: m.placeholders ?? null, boSo: m.boSo ?? null, sealFields: m.sealFields ?? null,
        render: { family: refCk.family, lang: 'template default', isPreview: false, cellsConfigRuntime: 'formatCellsCRT({}, lang)', paper: 'A3s (mặc định engine)' },
    };

    if (rs.status === 'ERROR' || cs.status === 'ERROR') {
        const msg = (o) => {
            const lines = String(o.error || '').split('\n').map(s => s.trim()).filter(Boolean);
            const hit = lines.find(s => /^FAIL:\s*/.test(s)) || lines.find(s => /^[A-Za-z]*Error\b/.test(s));
            return (hit || lines[0] || '').replace(/^FAIL:\s*/, '');
        };
        const same = rs.status === 'ERROR' && cs.status === 'ERROR' && msg(rs) === msg(cs);
        const key = same ? 'ERROR-PARITY' : 'ERROR';
        counts[key] += 1;
        rows.push({
            ...base, verdict: key,
            detail: same
                ? `cả hai bên cùng lỗi (thông điệp trùng byte): ${msg(rs).slice(0, 220)}`
                : [`ref=${rs.status || '-'}${rs.error ? `: ${msg(rs).slice(0, 200)}` : ''}`, `cand=${cs.status || '-'}${cs.error ? `: ${msg(cs).slice(0, 200)}` : ''}`].join(' | '),
        });
        if (!same) writeFileSync(path.join(failDir, `${id}.json`), JSON.stringify({ id, meta: m, render: base.render, ref: rs, cand: cs }, null, 2), 'utf8');
        continue;
    }
    if (rs.status === 'TIMEOUT' || cs.status === 'TIMEOUT') {
        counts.TIMEOUT += 1;
        rows.push({ ...base, verdict: 'TIMEOUT', detail: `ref=${rs.status || '-'} cand=${cs.status || '-'}` });
        continue;
    }
    const rf = path.join(refDir, `${id}.json`);
    const cf = path.join(candDir, `${id}.json`);
    if (!existsSync(rf) || !existsSync(cf)) {
        counts['NOT TESTED'] += 1;
        rows.push({ ...base, verdict: 'NOT TESTED', detail: `thiếu ${!existsSync(rf) ? 'ref' : ''}${!existsSync(rf) && !existsSync(cf) ? '+' : ''}${!existsSync(cf) ? 'cand' : ''}` });
        continue;
    }
    const ref = JSON.parse(readFileSync(rf, 'utf8'));
    const cand = JSON.parse(readFileSync(cf, 'utf8'));
    const cmp = compareSample(ref.result.worships, cand.result.worships);
    const shaEq = ref.report.outSha256 === cand.report.outSha256;
    let verdict = cmp.verdict;
    if (verdict === 'PASS' && !shaEq) verdict = 'FAIL';
    counts[verdict] += 1;
    const row = {
        ...base, verdict, shaEqual: shaEq,
        shaRef: ref.report.outSha256, shaCand: cand.report.outSha256,
        worships: ref.report.worshipCount, pages: cmp.pages, byteEqualPages: cmp.byteEqual,
        htmlLength: ref.report.htmlLength, detail: cmp.detail.join(' | '),
    };
    rows.push(row);
    if (verdict === 'FAIL') {
        writeFileSync(path.join(failDir, `${id}.json`), JSON.stringify({
            id, meta: m, render: base.render,
            ref: { report: ref.report, worships: ref.result.worships.length },
            cand: { report: cand.report, worships: cand.result.worships.length },
            shaEqual: shaEq, detail: cmp.detail, diffs: cmp.diffs,
        }, null, 2), 'utf8');
    }
}

const bucket = (v) => (v == null ? 'n/a' : v < 300 ? '<300' : v < 500 ? '300-499' : v < 700 ? '500-699' : '700+');
const coverage = {};
for (const r of rows) {
    const keys = [
        `lang=${r.lang}`, `kind=${r.kind}`, `cells=${bucket(r.cellsA3s)}`,
        `placeholders=${r.placeholders == null ? 'n/a' : r.placeholders > 20 ? '>20' : r.placeholders >= 11 ? '11-20' : '<=10'}`,
        `boSo=${r.boSo}`, `seal=${r.sealFields}`,
    ];
    for (const k of keys) {
        coverage[k] = coverage[k] || { total: 0, PASS: 0, other: 0 };
        coverage[k].total += 1;
        if (r.verdict === 'PASS') coverage[k].PASS += 1; else coverage[k].other += 1;
    }
}

const summary = {
    generatedAt: new Date().toISOString(),
    levels: 'L1 = nội dung text; L2 = thứ tự/số ô + tag + class/style; so byte + sha256 của toàn bộ worships',
    reference: { source: 'code gốc (tools/golden/golden-make.js)', uri: refCk.uri, family: refCk.family, fonts: refCk.fonts },
    candidate: { source: 'packages/engine', uri: candCk.uri, family: candCk.family, fonts: candCk.fonts },
    counts, total: rows.length, elapsedSec: Math.round((Date.now() - started) / 1000),
    coverage, rows,
};
writeFileSync(path.join(outDir, 'compare-full.json'), JSON.stringify(summary, null, 1), 'utf8');

console.log(`\nTỔNG ${rows.length} · PASS=${counts.PASS} FAIL=${counts.FAIL} ERROR=${counts.ERROR} ERROR-PARITY=${counts['ERROR-PARITY']} TIMEOUT=${counts.TIMEOUT} NOT TESTED=${counts['NOT TESTED']}`);
for (const r of rows.filter(r => r.verdict !== 'PASS').slice(0, 20)) console.log(`  ${r.verdict} ${r.id} ${r.name || ''} — ${r.detail}`);
process.exit(counts.FAIL + counts.ERROR + counts.TIMEOUT + counts['NOT TESTED'] > 0 ? 1 : 0);
