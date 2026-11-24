// Read-only data audit: 763 longsogoc ZIPs vs 744 DB records in vls.longsos.
// Writes docs/audit/data-audit.json. Never writes to the DB or to app code.
//
// Comparison policy (charter m04672): no whitespace/Unicode normalisation is applied.
// The only equivalences accepted are declared, verified, and counted individually:
//   R1  zip JSON has no _id            -> DB-only field, excluded (filename <n>.zip <-> _id n)
//   R2  Date (DB) vs ISO string (zip)  -> accepted only when both denote the same instant
//   R3  ObjectID (DB) vs 24-hex string -> accepted only when the hex is identical
// Everything else is a mismatch, with the exact path and, for strings, the first differing offset.
import mongodb from 'mongodb';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { readZipJson } from './zipread.mjs';

const DIR = process.env.VLS_LONGSOGOC || 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const OUT = 'docs/audit';
const MONGO = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/?directConnection=true';
const PAPER_KEYS = ['A3s', 'A2', 'A3', 'long', 'super_long'];
const MAX_DIFFS_PER_ID = 12;

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sortKeys = (o) =>
  Array.isArray(o) ? o.map(sortKeys)
    : o && typeof o === 'object' && !(o instanceof Date) && o._bsontype !== 'ObjectID'
      ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])]))
      : o;
const canon = (v) => JSON.stringify(sortKeys(v));
const short = (v) => {
  if (typeof v === 'string') return v.length > 80 ? `${v.slice(0, 80)}…(${v.length} chars)` : v;
  if (v instanceof Date) return `<Date ${v.toISOString()}>`;
  if (v && v._bsontype === 'ObjectID') return `<ObjectID ${v.toHexString()}>`;
  return v;
};
const typeOf = (v) => (v === null ? 'null' : v instanceof Date ? 'Date' : Array.isArray(v) ? 'array'
  : v && v._bsontype === 'ObjectID' ? 'ObjectID' : typeof v);

function charDiff(a, b) {
  let i = 0;
  const n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  return {
    path: null,
    firstDiffOffset: i,
    aLength: a.length, bLength: b.length,
    aContext: a.slice(Math.max(0, i - 40), i + 80),
    bContext: b.slice(Math.max(0, i - 40), i + 80),
  };
}

// a = zip payload side, b = DB side. rules collects accepted equivalences.
function cmp(a, b, p, out, budget, rules) {
  if (out.length >= budget) return;
  if (a === b) return;
  const ta = typeOf(a), tb = typeOf(b);
  if (tb === 'Date' && ta === 'string') {
    const t = Date.parse(a);
    if (Number.isFinite(t) && t === b.getTime()) { rules.push({ rule: 'R2', path: p, detail: `ISO string (zip) == Date (DB) ${b.toISOString()}` }); return; }
    out.push({ path: p, kind: 'date-value', a: short(a), b: short(b) }); return;
  }
  if (ta === 'Date' && tb === 'string') {
    const t = Date.parse(b);
    if (Number.isFinite(t) && t === a.getTime()) { rules.push({ rule: 'R2', path: p, detail: `Date (zip) == ISO string (DB) ${a.toISOString()}` }); return; }
    out.push({ path: p, kind: 'date-value', a: short(a), b: short(b) }); return;
  }
  if (tb === 'ObjectID' && ta === 'string') {
    if (a.toLowerCase() === b.toHexString()) { rules.push({ rule: 'R3', path: p, detail: `hex string (zip) == ObjectID (DB) ${b.toHexString()}` }); return; }
    out.push({ path: p, kind: 'oid-value', a: short(a), b: short(b) }); return;
  }
  if (ta !== tb) { out.push({ path: p, kind: 'type', a: `${ta}:${short(a)}`, b: `${tb}:${short(b)}` }); return; }
  if (ta === 'array') {
    if (a.length !== b.length) out.push({ path: `${p}.length`, kind: 'length', a: a.length, b: b.length });
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n && out.length < budget; i++) cmp(a[i], b[i], `${p}[${i}]`, out, budget, rules);
    return;
  }
  if (ta === 'object') {
    for (const k of Object.keys(a)) if (!(k in b)) out.push({ path: `${p}.${k}`, kind: 'missing-in-db', a: short(a[k]), b: null });
    for (const k of Object.keys(b)) if (!(k in a)) out.push({ path: `${p}.${k}`, kind: 'missing-in-zip', a: null, b: short(b[k]) });
    for (const k of Object.keys(a)) if (k in b && out.length < budget) cmp(a[k], b[k], `${p}.${k}`, out, budget, rules);
    return;
  }
  if (ta === 'string') { out.push({ ...charDiff(a, b), path: p, kind: 'text' }); return; }
  if (ta === 'number') { out.push({ path: p, kind: 'number', a, b, sameBits: Object.is(a, b), delta: b - a }); return; }
  out.push({ path: p, kind: ta, a: short(a), b: short(b) });
}

function charStats(v) {
  const acc = { notNFC: 0, hasCR: 0, hasTab: 0, hasControl: 0 };
  const scan = (s) => {
    if (typeof s !== 'string') return;
    if (s !== s.normalize('NFC')) acc.notNFC++;
    if (s.includes('\r')) acc.hasCR++;
    if (s.includes('\t')) acc.hasTab++;
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) acc.hasControl++;
  };
  const visit = (x) => {
    if (typeof x === 'string') scan(x);
    else if (Array.isArray(x)) x.forEach(visit);
    else if (x && typeof x === 'object' && !(x instanceof Date) && x._bsontype !== 'ObjectID') {
      for (const k of Object.keys(x)) { scan(k); visit(x[k]); }
    }
  };
  visit(v);
  return acc;
}

function paperStats(paper) {
  if (!paper || typeof paper !== 'object') return null;
  const htmlBlob = typeof paper.cells === 'string';
  const cells = Array.isArray(paper.cells) ? paper.cells : [];
  const fonts = new Set(); const cellTypes = new Set(); const anchors = new Set();
  let placeholders = 0, staticCells = 0, odd = 0, nullSize = 0, autoAlign = 0;
  for (const c of cells) {
    const ct = c.cellType;
    cellTypes.add(String(ct));
    if (typeof ct === 'string' && ct.startsWith('<')) placeholders++; else staticCells++;
    anchors.add(JSON.stringify(c.anchor));
    for (const face of ['qn', 'nom']) {
      const f = c[face]; if (!f) continue;
      if (f.style?.fontName) fonts.add(f.style.fontName);
      if (f.style?.fontSize === null) nullSize++;
      if (f.style && (f.style.hAlign === 'auto' || f.style.vAlign === 'auto')) autoAlign++;
      if (!f.word) odd++;
    }
    if (c.style?.fontName) fonts.add(c.style.fontName);
    if (!c.qn || !c.nom) odd++;
  }
  return {
    format: htmlBlob ? 'html-blob' : 'cells-array',
    cells: htmlBlob ? null : cells.length,
    htmlLength: htmlBlob ? paper.cells.length : null,
    placeholders, staticCells, odd, nullSize, autoAlign,
    cellTypes: [...cellTypes].slice(0, 12), fonts: [...fonts], anchors: [...anchors],
    paddingTop: paper.paddingTop, paddingBottom: paper.paddingBottom,
    paddingLeft: paper.paddingLeft, paddingRight: paper.paddingRight,
    cellsPerColumn: paper.cellsPerColumn,
    hasSeal: !!paper.seal, seal: paper.seal ? Object.fromEntries(Object.entries(paper.seal).map(([k, v]) => [k, short(v)])) : null,
    extraKeys: Object.keys(paper).filter((k) => !['cells', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'cellsPerColumn', 'seal'].includes(k)),
  };
}

const { MongoClient } = mongodb;
const client = await MongoClient.connect(MONGO, { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');
const getDoc = (id) => col.findOne({ _id: id });
const index = await col.find({}, { projection: { _id: 1, name: 1, shortUID: 1 } }).toArray();
const dbIds = index.map((d) => d._id);
const dbIdSet = new Set(dbIds);
const names = new Set(index.map((d) => d.name));
const uids = new Set(index.map((d) => d.shortUID));

const files = fs.readdirSync(DIR);
const zipIds = files.filter((f) => /\.zip$/i.test(f)).map((f) => Number(f.replace(/\.zip$/i, '')))
  .filter(Number.isFinite).sort((a, b) => a - b);
const nonZip = files.filter((f) => !/\.zip$/i.test(f));
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const orphans = [];
const ruleTotals = {};

for (const id of zipIds) {
  const rec = { id, file: path.join(DIR, `${id}.zip`), zip: {}, db: {}, verdict: 'unverified', diffs: [], paperDiffs: {}, rules: [] };
  let payload;
  try {
    const z = readZipJson(rec.file);
    rec.zip = { entry: z.entryName, entryCount: z.entryCount, zipBytes: z.bytes, jsonBytes: z.text.length };
    payload = JSON.parse(z.text);
  } catch (e) {
    rec.error = `zip: ${e.message}`;
    results.push(rec);
    continue;
  }
  const zt = payload.template || {};
  rec.zip.topKeys = Object.keys(payload);
  rec.zip.paperKeys = Object.keys(zt);
  rec.zip.cellsByPaper = Object.fromEntries(PAPER_KEYS.filter((p) => zt[p]).map((p) => [p, typeof zt[p].cells === 'string' ? `${zt[p].cells.length} chars html` : (zt[p].cells || []).length]));
  rec.zip.shaByPaper = Object.fromEntries(PAPER_KEYS.filter((p) => zt[p]).map((p) => [p, sha(canon(zt[p]))]));
  rec.zip.cellsShaByPaper = Object.fromEntries(PAPER_KEYS.filter((p) => zt[p]).map((p) => [p, sha(canon(zt[p].cells))]));
  rec.zip.paddingByPaper = Object.fromEntries(PAPER_KEYS.filter((p) => zt[p]).map((p) => [p, [zt[p].paddingTop, zt[p].paddingBottom, zt[p].paddingLeft, zt[p].paddingRight]]));
  rec.zip.charStats = charStats(payload);

  const doc = await getDoc(id);
  if (!doc) {
    orphans.push({
      id, name: payload.name, lang: payload.lang, kind: payload.kind, active: payload.active,
      shortUID: payload.shortUID, placeholders: payload.placeholders ?? null,
      papers: rec.zip.paperKeys, cellsByPaper: rec.zip.cellsByPaper,
      createdAt: payload.createdAt, latestModified: payload.latestModified,
      zipBytes: rec.zip.zipBytes, jsonBytes: rec.zip.jsonBytes,
      nameMatchInDb: names.has(payload.name), shortUidMatchInDb: uids.has(payload.shortUID),
      charStats: rec.zip.charStats,
      paperStats: Object.fromEntries(PAPER_KEYS.filter((p) => zt[p]).map((p) => [p, paperStats(zt[p])])),
    });
    rec.verdict = 'orphan-zip';
    results.push(rec);
    continue;
  }

  const dt = doc.template || {};
  rec.db = {
    id: doc._id, name: doc.name, lang: doc.lang, kind: doc.kind, active: doc.active,
    papers: Object.keys(dt),
    cellsByPaper: Object.fromEntries(PAPER_KEYS.filter((p) => dt[p]).map((p) => [p, typeof dt[p].cells === 'string' ? `${dt[p].cells.length} chars html` : (dt[p].cells || []).length])),
    shaByPaper: Object.fromEntries(PAPER_KEYS.filter((p) => dt[p]).map((p) => [p, sha(canon(dt[p]))])),
    cellsShaByPaper: Object.fromEntries(PAPER_KEYS.filter((p) => dt[p]).map((p) => [p, sha(canon(dt[p].cells))])),
    paddingByPaper: Object.fromEntries(PAPER_KEYS.filter((p) => dt[p]).map((p) => [p, [dt[p].paddingTop, dt[p].paddingBottom, dt[p].paddingLeft, dt[p].paddingRight]])),
    fieldTypes: { latestModified: typeOf(doc.latestModified), latestSelected: typeOf(doc.latestSelected), createdAt: typeOf(doc.createdAt), cacBoSo: typeOf(doc.cacBoSo?.[0]) },
    charStats: charStats(doc),
  };

  const diffs = []; const rules = [];
  for (const k of Object.keys(payload)) {
    if (k === 'template' || k === '_id') continue;
    cmp(payload[k], doc[k], k, diffs, MAX_DIFFS_PER_ID, rules);
  }
  for (const k of Object.keys(doc)) {
    if (k === 'template' || k === '_id') continue;
    if (!(k in payload)) diffs.push({ path: k, kind: 'missing-in-zip', a: null, b: short(doc[k]) });
  }
  const paperDiffs = {};
  for (const p of new Set([...Object.keys(zt), ...Object.keys(dt)])) {
    const a = zt[p], b = dt[p];
    if (a === undefined || b === undefined) { paperDiffs[p] = [{ path: p, kind: 'paper-side-only', a: a ? 'present' : 'missing', b: b ? 'present' : 'missing' }]; continue; }
    if (sha(canon(a)) === sha(canon(b))) continue;
    const d = []; cmp(a, b, `template.${p}`, d, MAX_DIFFS_PER_ID, rules);
    paperDiffs[p] = d;
  }
  rec.diffs = diffs;
  rec.paperDiffs = paperDiffs;
  rec.rules = rules;
  for (const r of rules) ruleTotals[r.rule] = (ruleTotals[r.rule] || 0) + 1;
  const noDiff = diffs.length === 0 && Object.keys(paperDiffs).length === 0;
  rec.verdict = noDiff ? (rules.length ? 'equivalent' : 'exact')
    : (diffs.length === 0 && Object.values(paperDiffs).every((d) => d.every((x) => x.kind === 'paper-side-only'))) ? 'mismatch' : 'mismatch';
  rec.db.paperStats = Object.fromEntries(PAPER_KEYS.filter((p) => dt[p]).map((p) => [p, paperStats(dt[p])]));
  results.push(rec);
}

// Streamed per-doc statistics for sample selection (all 744 docs, largest heap object is one doc).
const dbStats = [];
for await (const d of col.find({}, { sort: { _id: 1 } })) {
  const papers = PAPER_KEYS.filter((p) => d.template?.[p]);
  const per = Object.fromEntries(papers.map((p) => [p, paperStats(d.template[p])]));
  const a3s = per.A3s || per[papers[0]] || null;
  const fonts = new Set(); const types = new Set();
  for (const p of papers) { (per[p].fonts || []).forEach((f) => fonts.add(f)); (per[p].cellTypes || []).forEach((t) => types.add(t)); }
  const shas = papers.map((p) => sha(canon(d.template[p])));
  dbStats.push({
    id: d._id, name: d.name, lang: d.lang, kind: d.kind, active: d.active, papers,
    layoutsIdenticalAcrossPapers: new Set(shas).size === 1,
    format: a3s?.format ?? null,
    cells: a3s?.cells ?? null, htmlLength: a3s?.htmlLength ?? null,
    placeholders: d.placeholders?.length ?? a3s?.placeholders ?? null,
    hasSeal: papers.some((p) => per[p].hasSeal), sealPapers: papers.filter((p) => per[p].hasSeal),
    sealFieldCount: papers.reduce((m, p) => Math.max(m, Object.keys(per[p].seal || {}).length), 0),
    nullSize: papers.reduce((s, p) => s + (per[p].nullSize || 0), 0),
    autoAlign: papers.reduce((s, p) => s + (per[p].autoAlign || 0), 0),
    oddCells: papers.reduce((s, p) => s + (per[p].odd || 0), 0),
    fonts: [...fonts], fontCount: fonts.size,
    cellTypes: [...types], cellTypeCount: types.size,
    cellsPerColumn: a3s?.cellsPerColumn ?? null,
    extraKeysByPaper: Object.fromEntries(papers.map((p) => [p, per[p].extraKeys])),
    sets: (d.cacBoSo || []).map((x) => (x && x.toHexString ? x.toHexString() : String(x))),
    createdAt: d.createdAt, latestModified: d.latestModified, latestSelected: d.latestSelected,
  });
}
await client.close();

const verdictCount = results.reduce((m, r) => ((m[r.verdict] = (m[r.verdict] || 0) + 1), m), {});
// Aggregate layout facts: are the five paper sizes the same cell sequence, and do paddings differ?
const layoutAgg = { examined: 0, cellsIdenticalAcrossPapers: 0, paddingIdenticalAcrossPapers: 0, paddingVariants: {}, cellCountVariesAcrossPapers: 0 };
const charTotals = { zip: { notNFC: 0, hasCR: 0, hasTab: 0, hasControl: 0 }, db: { notNFC: 0, hasCR: 0, hasTab: 0, hasControl: 0 } };
for (const r of results) {
  if (!r.db?.cellsShaByPaper) continue;
  layoutAgg.examined++;
  const cellShas = Object.values(r.db.cellsShaByPaper);
  if (new Set(cellShas).size === 1) layoutAgg.cellsIdenticalAcrossPapers++;
  const counts = new Set(Object.values(r.db.cellsByPaper));
  if (counts.size > 1) layoutAgg.cellCountVariesAcrossPapers++;
  const pads = Object.values(r.db.paddingByPaper).map((p) => JSON.stringify(p));
  const key = JSON.stringify(pads);
  layoutAgg.paddingVariants[key] = (layoutAgg.paddingVariants[key] || 0) + 1;
  if (new Set(pads).size === 1) layoutAgg.paddingIdenticalAcrossPapers++;
  for (const k of Object.keys(charTotals.zip)) {
    charTotals.zip[k] += r.zip.charStats?.[k] || 0;
    charTotals.db[k] += r.db.charStats?.[k] || 0;
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  sources: { longsogocDir: DIR, mongo: MONGO.replace(/\/\/[^@]*@/, '//'), db: 'vls.longsos' },
  countShapes: layoutAgg,
  charTotals,
  countShapesNote: 'key: fields outside cells/padding*/cellsPerColumn/seal; values are per-paper arrays in paper order',
  counts: {
    filesInDir: files.length, zipFiles: zipIds.length, nonZipEntries: nonZip,
    dbDocs: dbIds.length, zipIdsRange: [zipIds[0], zipIds[zipIds.length - 1]],
    dbIdsMissingFromZip: dbIds.filter((i) => !zipIds.includes(i)),
    zipIdsMissingFromDb: zipIds.filter((i) => !dbIdSet.has(i)),
    verdicts: verdictCount,
  },
  comparisonRules: [
    'No whitespace or Unicode normalisation anywhere: strings are compared code-unit by code-unit (no trim, no NFC/NFD folding).',
    'Object key order ignored for equality; array order is significant.',
    'R1: zip JSON has no _id by construction — DB _id excluded. Mapping is filename <n>.zip <-> _id n, corroborated by identical name/shortUID in every matched pair.',
    'R2: a DB Date vs a zip ISO-8601 string is accepted as equal ONLY when both denote the same millisecond instant; the stored DB type is reported per document (fieldTypes).',
    'R3: a DB ObjectID vs a zip 24-hex string is accepted as equal ONLY when the hex matches exactly.',
    'Every other difference is a mismatch, reported with path, kind, and for text the first differing character offset with context.',
    'Per-paper layouts (A3s, A2, A3, long, super_long) compared separately; a paper present on one side only is a mismatch.',
  ],
  ruleTotals,
  orphans,
  mismatches: results.filter((r) => r.verdict === 'mismatch').map((r) => ({
    id: r.id, file: r.file, name: r.db.name,
    topDiffs: r.diffs, paperDiffs: r.paperDiffs, rules: r.rules,
    zipCells: r.zip.cellsByPaper, dbCells: r.db.cellsByPaper,
    zipSha: r.zip.shaByPaper, dbSha: r.db.shaByPaper,
    dbFieldTypes: r.db.fieldTypes,
  })),
  equivalent: results.filter((r) => r.verdict === 'equivalent').map((r) => ({
    id: r.id, name: r.db.name, rules: r.rules.map((x) => `${x.rule} ${x.path}: ${x.detail}`), dbFieldTypes: r.db.fieldTypes,
  })),
  sampleStats: dbStats,
  perId: results.map((r) => ({
    id: r.id, name: r.db.name ?? null, verdict: r.verdict,
    zipBytes: r.zip.zipBytes ?? null, jsonBytes: r.zip.jsonBytes ?? null,
    zipCells: r.zip.cellsByPaper ?? null, dbCells: r.db.cellsByPaper ?? null,
    zipSha: r.zip.shaByPaper ?? null, dbSha: r.db.shaByPaper ?? null,
    rulesApplied: (r.rules || []).map((x) => x.rule),
    topDiffCount: r.diffs?.length ?? 0, paperDiffPapers: Object.keys(r.paperDiffs || {}),
    error: r.error ?? null,
  })),
};

fs.writeFileSync(path.join(OUT, 'data-audit.json'), JSON.stringify(report) + '\n', 'utf8');
console.log(JSON.stringify({ counts: report.counts, ruleTotals, orphans: orphans.length, mismatches: report.mismatches.length, equivalent: report.equivalent.length }, null, 1));
