import fs from 'node:fs';

const p = 'docs/forensics/UI-PARITY/MATRIX.md';
const VALID = ['EXACT', 'MODIFIED', 'PARTIAL', 'MISSING', 'BROKEN', 'HIDDEN', 'ADDED', 'UNVERIFIED'];

// Explicit final decisions (evidence-checked by the Lead) for ambiguous rows.
const OVERRIDE = {
  A11: ['MISSING', 'Không có menu OS trên bản web (không thể/không cần); F11 do trình duyệt'],
  A15: ['PARTIAL', 'Chỉ màn chi tiết hộ có guard; editor + modal không có — một phần hành vi gốc bị thiếu'],
  B9: ['MISSING', 'Gốc có nút "Khôi phục" gọi API khôi phục hộ đã xoá; Next không có route restore (grep `restore` trong `app.mjs` = 0 hit) — soft delete không có đường hoàn tác'],
  B17: ['HIDDEN', 'phapDanh + ngachSoRieng: API nhận nhưng không view nào render (re-runtime Q5)'],
  B25: ['PARTIAL', 'Có tab nhưng chưa đối chiếu field-by-field trên runtime ⇒ phần còn lại UNVERIFIED'],
  C20: ['ADDED', 'Gốc không có khái niệm "job in"; Next thêm hàng đợi in'],
  C21: ['HIDDEN', 'ngachSoRieng của tín chủ: API nhận, không UI'],
  C23: ['UNVERIFIED', 'Engine đọc `liemluatsos`; renderer gốc 0 hit "Liêm luật" ⇒ chưa chứng minh được bề mặt sửa rule ở bản gốc tồn tại (có thể chỉ sửa qua server/ES)'],
  D11: ['MISSING', 'Next bỏ hoàn toàn license/subscription/gia hạn (quyết định có chủ ý, nhưng đây là chức năng gốc bị thiếu)'],
  D12: ['MISSING', 'Bỏ dùng thử 7 ngày (gốc: `/register-trial` mở khoá vĩnh viễn)'],
  E7: ['BROKEN', 'ESC `remove()` ngay, không hỏi ⇒ mất nhập liệu'],
};

const lines = fs.readFileSync(p, 'utf8').split('\n');
const out = [];
const rows = [];

for (const line of lines) {
  if (!/^\| [A-E]\d+ \|/.test(line)) { out.push(line); continue; }
  const cells = line.split('|').slice(1, -1).map((s) => s.trim());
  const id = cells[0];
  let statusRaw = cells[4];
  let diff = cells[5];

  let label;
  if (OVERRIDE[id]) {
    const [lab, note] = OVERRIDE[id];
    label = lab;
    diff = note;
  } else {
    const plain = statusRaw.replace(/\*\*/g, '').replace(/`/g, '');
    const found = VALID.filter((v) => new RegExp(`\\b${v}\\b`).test(plain));
    label = found[0] || 'UNVERIFIED';
    const extra = plain.replace(label, '').replace(/^[\s([{→/-]+/, '').replace(/[)\]}]+$/, '').trim();
    if (extra && extra.length > 2 && !diff.includes(extra)) diff = `${diff}${diff.endsWith('.') ? '' : '.'} (${extra})`;
  }

  rows.push({ id, label, diff });
  cells[4] = label;
  cells[5] = diff;
  out.push(`| ${cells.join(' | ')} |`);
}

const counts = {};
for (const r of rows) counts[r.label] = (counts[r.label] || 0) + 1;

const summaryLines = [
  '',
  '## Tổng hợp (đếm tự động từ bảng trên)',
  '',
  '| Nhãn | Số dòng | ID |',
  '|---|---|---|',
];
for (const lab of VALID) {
  const ids = rows.filter((r) => r.label === lab).map((r) => r.id);
  summaryLines.push(`| ${lab} | ${ids.length} | ${ids.join(', ') || '—'} |`);
}
summaryLines.push(`| **Tổng** | **${rows.length}** | |`, '');

// Replace everything from the old summary header to EOF.
const text = out.join('\n');
const idx = text.indexOf('## Tổng hợp');
const body = idx >= 0 ? text.slice(0, idx) : text;
fs.writeFileSync(p, body.replace(/\s*$/, '\n') + summaryLines.join('\n'), 'utf8');
console.log('rows', rows.length, JSON.stringify(counts));
