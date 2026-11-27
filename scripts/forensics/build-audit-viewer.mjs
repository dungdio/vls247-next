// Build a self-contained HTML audit viewer from docs/forensics/*.md (no network, works from file://).
import fs from 'node:fs';
import path from 'node:path';

const dir = 'C:\\Users\\THHTP\\vls247-next\\docs\\forensics';
const out = path.join(dir, 'audit-viewer.html');

const ORDER = [
  'ORIGINAL-VS-NEXT.md',
  'UNVERIFIED-REGISTER.md',
  'RED-TEAM-FINDINGS.md',
  'WAVE-C1-ADVERSARIAL.md',
  'WAVE-C2-RENDER-PRINT-PARITY.md',
  'WAVE-C3-PHUCTHO-GAP.md',
  'SOURCE-COVERAGE.md',
  'ARCHITECTURE-MAP.md',
  'RUNTIME-AUDIT.md',
  'TEMPLATE-ASSET-MAP.md',
  'RENDER-AUDIT.md',
  'PRINT-AUDIT.md',
  'LICENSE-SERVICE-AUDIT.md',
  'DATA-MODEL.md',
  'UI-SCREEN-CATALOG.md',
  'WAVE-B1-TEMPLATE-COVERAGE.md',
  'WAVE-B2-FEATURE-MATRIX.md',
  'WAVE-B3-FORM-FIELDS.md',
  'FEATURE-INVENTORY-ORIGINAL.md',
  'RENDERER-SOURCES.md'
];

const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'));
const ordered = [
  ...ORDER.filter(f => files.includes(f)),
  ...files.filter(f => !ORDER.includes(f)).sort()
];

// UI/UX parity sub-report (docs/forensics/UI-PARITY/*.md) is included so the viewer stays one-stop.
const uiDir = path.join(dir, 'UI-PARITY');
const uiOrder = ['README.md', 'ORIGINAL-UI-MAP.md', 'MATRIX.md', 'MISSING-FUNCTIONALITY.md', 'UNAPPROVED-CHANGES.md', 'BLIND-SPOTS.md', 'RESTORATION-ORDER.md', 'NEXT-UI-INVENTORY.md'];
const uiFiles = fs.existsSync(uiDir) ? fs.readdirSync(uiDir).filter(f => f.endsWith('.md')) : [];
const uiOrdered = [...uiOrder.filter(f => uiFiles.includes(f)), ...uiFiles.filter(f => !uiOrder.includes(f)).sort()];

const docs = [
  ...ordered.map(f => ({
    id: f,
    title: f.replace(/\.md$/, ''),
    body: fs.readFileSync(path.join(dir, f), 'utf8')
  })),
  ...uiOrdered.map(f => ({
    id: 'UI-PARITY/' + f,
    title: 'UI-PARITY · ' + f.replace(/\.md$/, ''),
    body: fs.readFileSync(path.join(uiDir, f), 'utf8')
  }))
];

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VLS247 — Audit viewer (forensics)</title>
<style>
  :root { color-scheme: light dark; --fg:#1c1c1e; --bg:#fbfaf7; --muted:#6b6b70; --line:#dcd8cf; --accent:#8a5a00; --card:#fff; }
  @media (prefers-color-scheme: dark) { :root { --fg:#e8e6e1; --bg:#16161a; --muted:#9a9aa2; --line:#33333c; --accent:#e0a94a; --card:#1e1e24; } }
  * { box-sizing:border-box; }
  body { margin:0; font:15px/1.55 -apple-system,"Segoe UI",system-ui,sans-serif; color:var(--fg); background:var(--bg); }
  header { position:sticky; top:0; z-index:5; display:flex; gap:12px; align-items:center; padding:10px 16px; background:var(--card); border-bottom:1px solid var(--line); flex-wrap:wrap; }
  header h1 { font-size:15px; margin:0; letter-spacing:.2px; }
  header .pill { font-size:11px; padding:2px 8px; border:1px solid var(--line); border-radius:999px; color:var(--muted); }
  #q { flex:1; min-width:200px; padding:7px 10px; border:1px solid var(--line); border-radius:8px; background:transparent; color:var(--fg); }
  main { display:grid; grid-template-columns:290px minmax(0,1fr); min-height:calc(100vh - 52px); }
  nav { border-right:1px solid var(--line); padding:10px; overflow:auto; max-height:calc(100vh - 52px); position:sticky; top:52px; }
  nav button { display:block; width:100%; text-align:left; padding:7px 9px; margin:2px 0; border:0; border-radius:7px; background:transparent; color:var(--fg); font-size:13px; cursor:pointer; }
  nav button:hover { background:color-mix(in oklab, var(--accent) 10%, transparent); }
  nav button.on { background:color-mix(in oklab, var(--accent) 22%, transparent); font-weight:600; }
  article { padding:22px 26px 80px; max-width:1040px; }
  article h1 { font-size:24px; margin:.2em 0 .5em; }
  article h2 { font-size:19px; margin:1.4em 0 .5em; padding-bottom:4px; border-bottom:1px solid var(--line); }
  article h3 { font-size:16px; margin:1.2em 0 .4em; }
  article table { border-collapse:collapse; width:100%; margin:10px 0 16px; font-size:13.5px; display:block; overflow:auto; }
  article th, article td { border:1px solid var(--line); padding:6px 9px; vertical-align:top; text-align:left; }
  article th { background:color-mix(in oklab, var(--accent) 8%, transparent); }
  article code { font:12.5px/1.4 ui-monospace,Consolas,monospace; background:color-mix(in oklab, var(--accent) 10%, transparent); padding:1px 4px; border-radius:4px; }
  article pre { background:var(--card); border:1px solid var(--line); border-radius:9px; padding:12px; overflow:auto; }
  article pre code { background:none; padding:0; }
  article blockquote { margin:10px 0; padding:6px 12px; border-left:3px solid var(--accent); color:var(--muted); }
  article a { color:var(--accent); }
  .banner { margin:0 0 18px; padding:10px 12px; border:1px solid var(--line); border-radius:9px; background:var(--card); font-size:13px; color:var(--muted); }
  body.hide-nav main { grid-template-columns:1fr; }
  body.hide-nav nav { display:none; }
  @media (max-width:820px) { main { grid-template-columns:1fr; } nav { position:static; max-height:none; border-right:0; border-bottom:1px solid var(--line); } }
</style></head>
<body>
<header>
  <h1>VLS247 · Audit viewer</h1>
  <span class="pill">${docs.length} báo cáo</span>
  <span class="pill">nguồn: docs/forensics</span>
  <input id="q" placeholder="Tìm trong tiêu đề hoặc toàn văn…">
  <button id="tog" style="padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--fg);cursor:pointer">Ẩn/hiện mục lục</button>
</header>
<main>
  <nav id="nav"></nav>
  <article id="doc"></article>
</main>
<script id="data" type="application/json">${JSON.stringify(docs)}</script>
<script>
const docs = JSON.parse(document.getElementById('data').textContent);
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function inline(s) {
  return esc(s)
    .replace(/\\\`([^\\\`]+)\\\`/g, '<code>$1</code>')
    .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
    .replace(/\\[([^\\]]+)\\]\\(([^)]+)\\)/g, '<a href="$2">$1</a>');
}

function render(md) {
  const lines = md.split(/\\r?\\n/);
  const out = [];
  let i = 0, inFence = false, fence = [];
  const flushFence = () => { if (fence.length) { out.push('<pre><code>' + esc(fence.join('\\n')) + '</code></pre>'); fence = []; } };
  while (i < lines.length) {
    const line = lines[i];
    if (/^\`\`\`/.test(line)) {
      if (inFence) { flushFence(); inFence = false; } else { inFence = true; fence = []; }
      i++; continue;
    }
    if (inFence) { fence.push(line); i++; continue; }
    if (/^\\s*$/.test(line)) { i++; continue; }
    let m;
    if ((m = /^(#{1,6})\\s+(.*)$/.exec(line))) {
      const n = m[1].length;
      out.push('<h' + n + '>' + inline(m[2]) + '</h' + n + '>');
      i++; continue;
    }
    if (/^\\|/.test(line) && i + 1 < lines.length && /^\\|[\\s:|-]+\\|?\\s*$/.test(lines[i + 1])) {
      const rows = [];
      const cells = l => l.replace(/^\\|/, '').replace(/\\|\\s*$/, '').split('|').map(c => c.trim());
      const head = cells(line);
      i += 2;
      while (i < lines.length && /^\\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push('<table><thead><tr>' + head.map(h => '<th>' + inline(h) + '</th>').join('') + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>');
      continue;
    }
    if ((m = /^\\s*([-*+]|\\d+\\.)\\s+(.*)$/.exec(line))) {
      const ordered = /\\d/.test(m[1]);
      const tag = ordered ? 'ol' : 'ul';
      const items = [];
      while (i < lines.length && (m = /^\\s*([-*+]|\\d+\\.)\\s+(.*)$/.exec(lines[i]))) { items.push('<li>' + inline(m[2]) + '</li>'); i++; }
      out.push('<' + tag + '>' + items.join('') + '</' + tag + '>');
      continue;
    }
    if (/^>\\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^>\\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\\s?/, '')); i++; }
      out.push('<blockquote>' + inline(q.join(' ')) + '</blockquote>');
      continue;
    }
    const para = [];
    while (i < lines.length && !/^\\s*$/.test(lines[i]) && !/^(#{1,6})\\s/.test(lines[i]) && !/^\\|/.test(lines[i]) && !/^\\s*([-*+]|\\d+\\.)\\s+/.test(lines[i]) && !/^\`\`\`/.test(lines[i]) && !/^>\\s?/.test(lines[i])) { para.push(lines[i]); i++; }
    out.push('<p>' + inline(para.join(' ')) + '</p>');
  }
  flushFence();
  return out.join('\\n');
}

const nav = document.getElementById('nav');
const docEl = document.getElementById('doc');
let current = docs[0] ? docs[0].id : null;

function show(id) {
  const d = docs.find(x => x.id === id);
  if (!d) return;
  current = id;
  docEl.innerHTML = '<div class="banner">Báo cáo: <strong>' + esc(d.id) + '</strong> · chỉ đọc · mọi kết luận phải có bằng chứng file:line</div>' + render(d.body);
  [...nav.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.id === id));
  window.scrollTo(0, 0);
}

docs.forEach(d => {
  const b = document.createElement('button');
  b.textContent = d.title;
  b.dataset.id = d.id;
  b.onclick = () => show(d.id);
  nav.appendChild(b);
});

document.getElementById('q').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  [...nav.querySelectorAll('button')].forEach(b => {
    const d = docs.find(x => x.id === b.dataset.id);
    const hit = !q || d.title.toLowerCase().includes(q) || d.body.toLowerCase().includes(q);
    b.style.display = hit ? '' : 'none';
  });
  if (q) {
    const hit = docs.find(d => d.title.toLowerCase().includes(q) || d.body.toLowerCase().includes(q));
    if (hit) show(hit.id);
  }
});
document.getElementById('tog').onclick = () => document.body.classList.toggle('hide-nav');
if (current) show(current);
</script>
</body></html>`;

fs.writeFileSync(out, html, 'utf8');
console.log('wrote', out, html.length, 'bytes,', docs.length, 'docs:', ordered.join(', '));
