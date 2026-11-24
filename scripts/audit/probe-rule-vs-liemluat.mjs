#!/usr/bin/env node
/** So config liemluat (vls) ↔ templateRules (vls2) cho 1 template. Chỉ đọc. */
import { createHash } from 'node:crypto';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;
const T = Number(process.argv[2] || 252);

const cli = new MongoClient('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
await cli.connect();
const h = (v) => createHash('sha256').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 12);
function firstDiff(a, b, p = '') {
    if (h(a) === h(b)) return null;
    if (typeof a !== typeof b) return `${p}: kiểu ${typeof a} vs ${typeof b}`;
    if (a && b && typeof a === 'object') {
        for (const k of Object.keys(a)) {
            if (!(k in b)) return `${p}.${k}: chỉ ref có`;
            const d = firstDiff(a[k], b[k], `${p}.${k}`);
            if (d) return d;
        }
        for (const k of Object.keys(b)) if (!(k in a)) return `${p}.${k}: chỉ cand có`;
        return `${p}: object khác`;
    }
    return `${p}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`;
}

const a = await cli.db('vls').collection('liemluatsos').findOne({ longso: T });
const b = await cli.db('vls2').collection('templateRules').findOne({ longSoId: T });
console.log(`vls.liemluatsos=${!!a} vls2.templateRules=${!!b}`);
if (a && b) {
    console.log('config ref keys:', Object.keys(a.config || {}).join(', '));
    console.log('config cand keys:', Object.keys(b.config || {}).join(', '));
    console.log('hash ref=', h(a.config), 'cand=', h(b.config), 'bằng nhau:', h(a.config) === h(b.config));
    const d = firstDiff(a.config, b.config, 'config');
    if (d) console.log('firstDiff:', d);
}
await cli.close();
