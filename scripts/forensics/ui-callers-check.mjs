import fs from 'node:fs';

const files = [
  'packages/web/js/views/editor.js',
  'packages/web/js/views/templates.js',
  'packages/web/js/views/households.js',
  'packages/web/js/views/jobs.js',
  'packages/web/js/views/account.js',
  'packages/web/js/main.js',
];
const pats = ['templates.rules', 'templates.payload', 'override.remove', 'API.override', 'API.jobs', 'API.print', 'API.templates'];
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  const hits = [];
  lines.forEach((l, i) => {
    for (const p of pats) if (l.includes(p)) hits.push(`${i + 1}: ${l.trim().slice(0, 120)}`);
  });
  console.log('==', f);
  console.log(hits.length ? hits.join('\n') : '  (none)');
}
