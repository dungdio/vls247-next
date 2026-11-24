// Compact console summary of docs/audit/data-audit.json (read-only).
import fs from 'fs';

const r = JSON.parse(fs.readFileSync('docs/audit/data-audit.json', 'utf8'));
const S = (v, n = 70) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return (s ?? 'null').length > n ? `${s.slice(0, n)}…` : s;
};
console.log('counts', JSON.stringify(r.counts.verdicts), 'rules', JSON.stringify(r.ruleTotals));
console.log('\n== MISMATCHES');
for (const m of r.mismatches) {
  const kinds = {};
  for (const d of m.topDiffs) kinds[d.kind] = (kinds[d.kind] || 0) + 1;
  for (const ds of Object.values(m.paperDiffs)) for (const d of ds) kinds[`paper.${d.kind}`] = (kinds[`paper.${d.kind}`] || 0) + 1;
  console.log(`\n#${m.id} ${m.name} types=${JSON.stringify(m.dbFieldTypes)} ${JSON.stringify(kinds)}`);
  for (const d of m.topDiffs) console.log(`  top ${d.path} [${d.kind}] ${S(d.a ?? d.aContext)} | ${S(d.b ?? d.bContext)}${d.firstDiffOffset !== undefined ? ` @${d.firstDiffOffset}` : ''}`);
  for (const [p, ds] of Object.entries(m.paperDiffs)) for (const d of ds.slice(0, 3)) console.log(`  ${p} ${d.path} [${d.kind}] ${S(d.a ?? d.aContext, 50)} | ${S(d.b ?? d.bContext, 50)}${d.firstDiffOffset !== undefined ? ` @${d.firstDiffOffset}` : ''}`);
}
console.log('\n== ORPHANS (zip with no DB record)');
for (const o of r.orphans) {
  console.log(`#${o.id} "${o.name}" lang=${o.lang} kind=${o.kind} active=${o.active} cells=${JSON.stringify(o.cellsByPaper)} ph=${o.placeholders?.length} nameMatch=${o.nameMatchInDb} uidMatch=${o.shortUidMatchInDb} created=${o.createdAt} mod=${o.latestModified}`);
}
