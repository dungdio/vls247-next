/**
 * Bàn làm việc — một ngữ cảnh cho cả hành trình: tìm hộ → chọn mẫu → xem sớ → PDF.
 *
 * Nguyên tắc:
 *  - Chỉ API thật (`/v1/households*`, `/v1/templates`, `/v1/render/*`).
 *  - Đổi hộ KHÔNG remount view: URL cập nhật bằng replaceState, dữ liệu nạp lại tại chỗ;
 *    từ khoá tìm kiếm, vị trí cuộn và lựa chọn được giữ.
 *  - Mọi request đều có AbortController + số thứ tự: response cũ không được ghi đè hộ/mẫu mới.
 *  - Không giả lập: hành động chưa an toàn (gửi in thật) hiện trạng thái "chưa sẵn sàng".
 */

import { households as HH, persons as PERSONS, templates as TPL, render as RENDER, dict as DICT, batches as BATCH } from '../api.js';
import { setLeaveGuard, armUnloadGuard } from '../nav.js';
import { esc, toast, skeleton, errorBox, retryBtn, downloadBlob, busy, debounce, nameOf, openSheet } from '../ui.js';

const PAPER = ['A3s', 'A2', 'A3', 'long', 'super_long'];
const PAPER_LABEL = {
    A3s: 'A3s · 470×300 mm',
    A2: 'A2 · 600×420 mm',
    A3: 'A3 · 420×297 mm',
    long: 'Khổ dài · 550×300 mm',
    super_long: 'Khổ siêu dài · 790×300 mm',
};
const LANG_LABEL = { qn: 'Quốc ngữ', nom: 'Nôm', songngu: 'Song ngữ' };
const K_TEMPLATE = 'vls.ws.template';
const K_LANG = 'vls.ws.lang';
const K_PAPER = 'vls.ws.paper';
const K_MIDW = 'vls.ws.midw';
const K_SORT = 'vls.ws.sort';
const K_HASP = 'vls.ws.hasp';
const LIST_LIMIT = 200;

const store = {
    get: (k, d = '') => {
        try {
            return sessionStorage.getItem(k) ?? d;
        } catch {
            return d;
        }
    },
    set: (k, v) => {
        try {
            sessionStorage.setItem(k, v);
        } catch {
            /* chế độ riêng tư: bỏ qua */
        }
    },
};

const fmtDob = (dob) => {
    const y = dob?.year;
    if (!y || y === '0') return '—';
    const d = dob.day && dob.day !== '0' ? String(dob.day).padStart(2, '0') : '';
    const m = dob.month && dob.month !== '0' ? String(dob.month).padStart(2, '0') : '';
    return d && m ? `${d}/${m}/${y}` : String(y);
};

const fmtDate = (iso, withTime = false) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return withTime
        ? d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString('vi-VN');
};

export async function mountWorkspace({ params, main, setTitle, setActions, replaceRoute = (hash) => history.replaceState(null, '', hash) }) {
    const state = {
        hhId: params[0] || '',
        templateId: store.get(K_TEMPLATE, ''),
        langOverride: store.get(K_LANG, ''),
        paper: store.get(K_PAPER, 'A3s'),
        templates: [],
        households: [],
        total: 0,
        hh: null,
        persons: [],
        addresses: [],
        ceremony: null,
        genders: [],
        midW: Number(store.get(K_MIDW, '340')) || 340,
        sort: store.get(K_SORT, 'updated'),
        hasPersons: store.get(K_HASP, '1') === '1',
        selection: new Set(),
        anchorIndex: -1,
        listAbort: null,
        detailAbort: null,
        previewAbort: null,
        seq: 0, // tăng mỗi lần đổi hộ/mẫu → chặn response cũ
    };

    setTitle('Bàn làm việc');
    setActions('');

    const root = document.createElement('div');
    root.className = 'ws';
    root.innerHTML = `
      <section class="ws-list" aria-label="Danh sách hộ">
        <div class="ws-list-head">
          <label class="ws-search">
            <span class="sr-only">Tìm hộ</span>
            <input id="ws-q" type="search" placeholder="Tìm theo tên hoặc địa chỉ…" autocomplete="off" />
          </label>
          <div class="ws-filters">
            <label class="ws-mini">
              <span class="sr-only">Sắp xếp</span>
              <select id="ws-sort" class="input-sm">
                <option value="updated">Mới cập nhật</option>
                <option value="name">Tên A → Z</option>
                <option value="name-desc">Tên Z → A</option>
                <option value="persons">Nhiều tín chủ</option>
                <option value="created">Mới tạo</option>
              </select>
            </label>
            <label class="ws-chip" id="ws-hasp-wrap">
              <input type="checkbox" id="ws-hasp" ${state.hasPersons ? 'checked' : ''} />
              <span>Có tín chủ</span>
            </label>
            <div class="ws-count small muted" id="ws-count">Đang tải…</div>
            <button class="btn btn-sm btn-ghost" id="ws-newhh" type="button" title="Tạo hộ mới">+ Hộ mới</button>
          </div>
        </div>
        <div class="ws-selbar" id="ws-selbar" hidden>
          <span id="ws-seltext">Đã chọn 0 hộ</span>
          <span class="ws-selactions">
            <button class="btn btn-sm btn-ghost" id="ws-selview" type="button">Xem danh sách</button>
            <button class="btn btn-sm btn-ghost" id="ws-selall" type="button">Chọn tất cả kết quả</button>
            <button class="btn btn-sm btn-ghost" id="ws-selclear" type="button">Bỏ chọn</button>
            <button class="btn btn-sm" id="ws-bulk" type="button" disabled
                    title="Xuất PDF cho từng hộ đã chọn (chưa gửi máy in)">Xuất PDF hàng loạt…</button>
          </span>
        </div>
        <div class="ws-rows" id="ws-rows" role="listbox" aria-label="Hộ gia đình" aria-multiselectable="true">${skeleton(6)}</div>
      </section>
      <section class="ws-mid" aria-label="Hộ đang chọn">
        <div id="ws-mid-body">${skeleton(4)}</div>
      </section>
      <div class="ws-grip" id="ws-grip" role="separator" aria-orientation="vertical" tabindex="0"
           aria-label="Kéo để đổi bề rộng phần chi tiết hộ"></div>
      <section class="ws-stage" aria-label="Bản sớ">
        <header class="ws-stage-head">
          <div class="ws-stage-info" id="ws-stage-info">
            <strong>Chưa chọn hộ</strong>
            <span class="small muted">Chọn một hộ ở danh sách bên trái để bắt đầu.</span>
          </div>
          <div class="ws-stage-actions">
            <button class="btn btn-sm btn-ghost" id="ws-history" title="Các lượt xuất PDF đã tạo">Lịch sử xuất…</button>
            <button class="btn btn-sm btn-ghost" id="ws-edit" disabled
                    title="Sửa chữ trên lá sớ của hộ này — không đổi mẫu chung">Sửa chữ trên sớ…</button>
            <button class="btn btn-sm btn-ghost" id="ws-reload" title="Render lại bản sớ" hidden>Render lại</button>
            <button class="btn btn-sm btn-primary" id="ws-pdf" disabled>Xuất PDF</button>
          </div>
        </header>
        <div class="ws-stage-status" id="ws-status" role="status" aria-live="polite"></div>
        <div class="ws-preview" id="ws-preview">
          <div class="ws-hint">
            <h2>Chọn hộ để xem sớ</h2>
            <p class="small muted">Bản sớ render bằng engine thật từ dữ liệu của hộ. PDF xuất bằng
            đúng pipeline in của hệ thống, không phải file mẫu.</p>
          </div>
        </div>
      </section>`;
    main.append(root);

    const $ = (s) => root.querySelector(s);
    const rows = $('#ws-rows');
    const midBody = $('#ws-mid-body');
    const previewBox = $('#ws-preview');
    const statusEl = $('#ws-status');
    const stageInfo = $('#ws-stage-info');
    const btnPdf = $('#ws-pdf');
    const btnEdit = $('#ws-edit');
    const btnReload = $('#ws-reload');
    const qInput = $('#ws-q');

    /** Trạng thái ngắn; chi tiết kỹ thuật nằm ở title để không lấn át nội dung chính. */
    const setStatus = (text, kind = '', detail = '') => {
        statusEl.className = `ws-stage-status ${kind}`;
        statusEl.textContent = text;
        statusEl.title = detail;
    };

    const activeTemplate = () => state.templates.find((t) => String(t.id) === String(state.templateId)) || null;
    const activeLang = () => state.langOverride || activeTemplate()?.lang || 'qn';

    /* ---------- danh sách hộ ---------- */

    const selbar = $('#ws-selbar');
    const seltext = $('#ws-seltext');
    const btnBulk = $('#ws-bulk');

    const paintSelection = () => {
        const n = state.selection.size;
        selbar.hidden = n === 0;
        seltext.textContent = `Đã chọn ${n} hộ`;
        $('#ws-selclear').hidden = n === 0;
        $('#ws-selall').hidden = !(n > 0 && state.total > n);
        btnBulk.disabled = n === 0;
    };

    const paintRows = () => {
        $('#ws-count').textContent = state.total
            ? state.total > state.households.length
                ? `${state.households.length}/${state.total} hộ · lọc để thu hẹp`
                : `${state.total} hộ`
            : 'Không có hộ';
        if (!state.households.length) {
            rows.innerHTML = `<p class="ws-empty small muted">Không tìm thấy hộ phù hợp.</p>`;
            paintSelection();
            return;
        }
        rows.innerHTML = state.households
            .map((h) => {
                const on = h.id === state.hhId;
                const picked = state.selection.has(h.id);
                const meta = h.personCount ? `${h.personCount} tín chủ` : 'chưa có tín chủ';
                return `<div class="ws-row${on ? ' is-on' : ''}${picked ? ' is-picked' : ''}" data-id="${h.id}"
                    role="option" aria-selected="${on}" tabindex="${on ? 0 : -1}">
                    <input class="ws-pick" type="checkbox" ${picked ? 'checked' : ''}
                           aria-label="Chọn hộ ${esc(h.name || '')}" data-id="${h.id}" tabindex="-1" />
                    <span class="ws-row-main">
                      <span class="ws-row-name">${esc(h.name || '(chưa đặt tên hộ)')}</span>
                      <span class="ws-row-meta">${esc(meta)}${h.address ? ` · ${esc(h.address)}` : ''}</span>
                    </span>
                </div>`;
            })
            .join('');
        paintSelection();
    };

    const listQuery = (q) => ({
        limit: LIST_LIMIT,
        q,
        sort: state.sort.replace('-desc', ''),
        dir: state.sort.endsWith('-desc') ? 'desc' : 'asc',
        hasPersons: state.hasPersons ? '1' : '',
    });

    const loadList = async (q = '') => {
        if (state.listAbort) state.listAbort.abort();
        state.listAbort = new AbortController();
        const signal = state.listAbort.signal;
        try {
            const out = await HH.list(listQuery(q), { signal });
            if (signal.aborted) return;
            state.households = out.items || [];
            state.total = out.total || state.households.length;
            paintRows();
        } catch (err) {
            if (err?.name === 'AbortError') return;
            rows.innerHTML = errorBox(err, retryBtn);
            rows.querySelector('[data-retry]')?.addEventListener('click', () => loadList(qInput.value.trim()));
        }
    };

    /** Xem đúng danh sách hộ sẽ được xử lý (không chỉ con số). */
    const viewSelection = () => {
        const ids = [...state.selection];
        const sheet = openSheet(
            `<h2>Đã chọn ${ids.length} hộ</h2>
             <p class="small muted">Đây là toàn bộ hộ sẽ được xử lý khi bấm hành động hàng loạt.</p>
             <div class="ws-selview" id="selview-list">${skeleton(6)}</div>
             <div class="dialog-actions"><button class="btn" data-close="1">Đóng</button></div>`,
        );
        sheet.addEventListener('click', (e) => {
            if (e.target.closest('[data-close]')) sheet.close();
        });
        const box = sheet.querySelector('#selview-list');
        (async () => {
            const rows = [];
            for (let i = 0; i < ids.length; i += 100) {
                const chunk = ids.slice(i, i + 100);
                try {
                    const out = await HH.byIds(chunk);
                    rows.push(...(out.items || []));
                } catch {
                    /* bỏ qua mẻ lỗi, vẫn hiển thị phần đã có */
                }
                if (!sheet.isConnected) return;
                box.innerHTML = `<table class="ws-table"><thead><tr><th>#</th><th>Hộ</th><th class="num">Tín chủ</th></tr></thead><tbody>
                    ${rows
                        .map(
                            (h, n) =>
                                `<tr><td class="num">${n + 1}</td><td>${esc(h.name || '(chưa đặt tên)')}</td>
                                 <td class="num">${h.personCount || 0}</td></tr>`,
                        )
                        .join('')}</tbody></table>
                    ${ids.length > rows.length ? `<p class="small muted">Đang tải… ${rows.length}/${ids.length}</p>` : ''}`;
            }
        })();
    };


    /* ---------- xuất PDF hàng loạt ---------- */

    const STATUS_VI = {
        pending: 'Chờ',
        frozen: 'Đã chốt nội dung',
        rendering: 'Đang xuất',
        rendered: 'Đã có PDF',
        failed: 'Lỗi',
        cancelled: 'Đã huỷ',
    };
    const BATCH_VI = {
        running: 'Đang chạy',
        paused: 'Tạm dừng',
        done: 'Xong',
        done_with_errors: 'Xong, có lá lỗi',
        cancelled: 'Đã huỷ',
    };

    const batchProgress = (b) => {
        const c = b.counts || {};
        const total = b.total || 0;
        const doneN = (c.rendered || 0) + (c.failed || 0) + (c.cancelled || 0);
        return `<div class="ws-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${doneN}">
                  <span style="width:${total ? Math.round((doneN / total) * 100) : 0}%"></span>
                </div>
                <p class="small" id="ws-batch-counts">
                  Đã có PDF <b>${c.rendered || 0}</b>/${total}
                  · đang xuất ${c.rendering || 0} · chờ ${(c.pending || 0) + (c.frozen || 0)}
                  · lỗi ${c.failed || 0}${c.cancelled ? ` · đã huỷ ${c.cancelled}` : ''}
                </p>`;
    };

    const batchItemsHtml = (b) =>
        `<table class="ws-table ws-batch-items"><thead><tr>
            <th class="num">#</th><th>Hộ</th><th>Trạng thái</th><th></th>
         </tr></thead><tbody>
         ${(b.items || [])
             .map(
                 (it) => `<tr>
                   <td class="num">${it.idx + 1}</td>
                   <td>${esc(it.label || it.code || '')}</td>
                   <td><span class="chip chip-${it.status}">${STATUS_VI[it.status] || it.status}</span>
                     ${it.error ? `<span class="small muted">${esc(it.error)}</span>` : ''}</td>
                   <td>${it.status === 'rendered' ? `<button class="btn btn-sm btn-ghost" data-dl="${it.idx}" type="button">Tải PDF</button>` : ''}</td>
                 </tr>`,
             )
             .join('')}
         </tbody></table>`;

    /**
     * Chi tiết một tín chủ: các trường không vừa bảng (xưng hô, tuổi chước…).
     * Lưu qua cùng đường autosave của workspace nên Ctrl+Z hoàn tác được.
     */
    const openPersonSheet = (personId) => {
        const p = personOf(personId);
        if (!p) return;
        const genders = state.genders || [];
        const xungHos = state.dicts?.xungHo || [];
        const sheet = openSheet(
            `<h2>${esc(nameOf(p) || 'Tín chủ')}</h2>
             <p class="small muted">Sửa trực tiếp — lưu tự động, Ctrl+Z để hoàn tác.</p>
             <div class="ws-person-form">
               <label class="field"><span>Họ tên</span>
                 <input id="p-name" value="${esc(nameOf(p))}" autocomplete="off" /></label>
               <div class="ws-cere-row">
                 <label class="field"><span>Năm sinh (tuổi âm)</span>
                   <input id="p-year" inputmode="numeric" maxlength="4" value="${esc(displayValue(p, 'year'))}" /></label>
                 <label class="field"><span>Tuổi chước</span>
                   <input id="p-tuoi" inputmode="numeric" maxlength="3" value="${esc(String(p.tuoiChuoc ?? ''))}" /></label>
               </div>
               <label class="field"><span>Giới tính</span>
                 <select id="p-gender">
                   <option value="">— chưa chọn —</option>
                   ${genders
                       .map(
                           (g) =>
                               `<option value="${esc(g.id)}"${String(p.gioiTinhId || '') === String(g.id) ? ' selected' : ''}>${esc(g.qn || g.nom || g.id)}</option>`
                       )
                       .join('')}
                 </select></label>
               <label class="field"><span>Xưng hô trong sớ</span>
                 <select id="p-xungho">
                   <option value="">— mặc định theo giới tính —</option>
                   ${xungHos
                       .map(
                           (g) =>
                               `<option value="${esc(g.id)}"${String(p.xungHoId || '') === String(g.id) ? ' selected' : ''}>${esc(g.qn || g.nom || g.id)}</option>`
                       )
                       .join('')}
                 </select></label>
               <label class="field field-inline"><input type="checkbox" id="p-print"${p.printable !== false ? ' checked' : ''} />
                 <span>Đưa tín chủ này vào sớ</span></label>
             </div>
             <div class="dialog-actions">
               <button class="btn" type="button" data-close="1">Đóng</button>
             </div>`,
        );
        sheet.addEventListener('click', (e) => {
            if (e.target.closest('[data-close]')) sheet.close();
        });
        const wire = (sel, field, { numeric = false, bool = false, text = false } = {}) => {
            const el = sheet.querySelector(sel);
            const commit = () => {
                let value = bool ? el.checked : text ? el.value.trim() : el.value;
                if (numeric) value = String(value).replace(/\D+/g, '').slice(0, 4);
                const before = bodyForPerson(p, field, displayValue(p, field));
                const body = bodyForPerson(p, field, value);
                scheduleSave(`${p.id}:${field}`, { kind: 'person', id: p.id, field, before, body });
            };
            el.addEventListener(bool || sel === '#p-gender' || sel === '#p-xungho' ? 'change' : 'blur', commit);
            if (!bool && sel !== '#p-gender' && sel !== '#p-xungho') el.addEventListener('change', commit);
        };
        wire('#p-name', 'fullName', { text: true });
        wire('#p-year', 'year', { numeric: true });
        wire('#p-tuoi', 'tuoiChuoc', { numeric: true });
        wire('#p-gender', 'gioiTinhId');
        wire('#p-xungho', 'xungHoId');
        wire('#p-print', 'printable', { bool: true });
    };

    /**
     * Sửa chữ trên lá sớ của hộ đang xem (override theo hộ + mẫu).
     * Không sửa mẫu chung; PDF của hộ này tự dùng override khi xuất.
     */
    const openCellsSheet = () => {
        const tpl = activeTemplate();
        if (!tpl || !state.hh) return;
        const hhId = state.hhId;
        const templateId = Number(tpl.id);
        const lang = activeLang();

        const sheet = openSheet(
            `<h2>Sửa chữ trên sớ</h2>
             <p class="small muted">Chỉ đổi lá sớ của <b>${esc(state.hh.name || '(hộ chưa đặt tên)')}</b>
                với mẫu <b>${esc(tpl.name || tpl.id)}</b> và ngôn ngữ <b>${esc(LANG_LABEL[lang] || lang)}</b> —
                không đổi mẫu dùng chung cho mọi hộ.</p>
             <div class="ws-cells-tools">
               <input class="input" id="c-q" placeholder="Tìm chữ cần sửa…" autocomplete="off" aria-label="Tìm chữ">
               <span class="small muted" id="c-info">Đang tải ô chữ…</span>
             </div>
             <div class="ws-cells" id="c-list">${skeleton(6)}</div>
             <div class="dialog-actions">
               <button class="btn" type="button" data-close="1">Đóng</button>
               <button class="btn btn-ghost" type="button" id="c-reset" disabled>Bỏ mọi sửa đổi</button>
               <button class="btn btn-primary" type="button" id="c-save" disabled>Lưu &amp; xem lại sớ</button>
             </div>`,
        );
        sheet.addEventListener('click', (e) => {
            if (e.target.closest('[data-close]')) sheet.close();
        });

        const listBox = sheet.querySelector('#c-list');
        const info = sheet.querySelector('#c-info');
        const btnSave = sheet.querySelector('#c-save');
        const btnReset = sheet.querySelector('#c-reset');
        const qBox = sheet.querySelector('#c-q');

        let base = {};      // override đang có trên server: {cellId: cfg}
        let draft = {};     // bản đang sửa
        let rev = 0;
        let editable = false;
        let rows = [];
        let seq = 0;
        let timer = null;

        const hasChanges = () => JSON.stringify(draft) !== JSON.stringify(base);
        const paintBar = () => {
            btnSave.disabled = !editable || !hasChanges();
            btnReset.disabled = !editable || !Object.keys(draft).length;
        };

        const entryFor = (idx, patch) => {
            const cur = draft[idx] || {};
            const after = { ...(cur.content?.update?.after || {}) };
            if (patch.qn !== undefined) after.qn = patch.qn;
            if (patch.nom !== undefined) after.nom = patch.nom;
            return { ...cur, content: { ...(cur.content || {}), update: { ...(cur.content?.update || {}), after } } };
        };

        const rowsByVal = new Map();
        const paintRows = () => {
            rowsByVal.clear();
            if (!rows.length) {
                listBox.innerHTML = `<p class="small muted">${esc(
                    qBox.value ? 'Không có ô chữ nào khớp từ khoá.' : 'Mẫu này không có ô chữ sửa được.',
                )}</p>`;
                paintBar();
                return;
            }
            listBox.innerHTML = rows
                .map((c) => {
                    const after = draft[c.id]?.content?.update?.after || {};
                    const qn = after.qn !== undefined ? after.qn : c.qn || '';
                    const nom = after.nom !== undefined ? after.nom : c.nom || '';
                    rowsByVal.set(String(c.id), { qn, nom });
                    return `<div class="ws-cell${draft[c.id] ? ' is-edited' : ''}" data-idx="${c.id}">
                              <span class="ws-cell-num">${c.id}</span>
                              <input class="input ws-cell-qn" data-face="qn" value="${esc(qn)}"
                                     placeholder="Quốc ngữ" aria-label="Quốc ngữ ô ${c.id}">
                              <input class="input ws-cell-nom" data-face="nom" value="${esc(nom)}"
                                     placeholder="Nôm" aria-label="Nôm ô ${c.id}">
                            </div>`;
                })
                .join('');
            paintBar();
        };

        const initialOverride = HH.override(hhId, templateId);
        let initialized = false;
        const load = async (q = '') => {
            const mySeq = ++seq;
            listBox.innerHTML = skeleton(6);
            try {
                const [insp, ov] = await Promise.all([
                    HH.cells(hhId, templateId, { lang, q }),
                    initialized ? Promise.resolve(null) : initialOverride,
                ]);
                if (mySeq !== seq || !sheet.isConnected) return;
                if (!initialized) {
                    initialized = true;
                    base = ov?.cells || {};
                    draft = JSON.parse(JSON.stringify(base));
                    rev = ov?.rev || 0;
                }
                const w = (insp.worships || []).find((x) => x.lang === lang) || (insp.worships || [])[0];
                editable = !!w?.editable;
                rows = (w?.cells || []).filter((c) => !c.static);
                info.textContent = editable
                    ? `${rows.length} ô sửa được${w.total > rows.length ? ` · ${w.total} ô có chữ` : ''}${
                          Object.keys(draft).length ? ` · đang sửa ${Object.keys(draft).length} ô` : ''
                      }`
                    : 'Mẫu này là bản hiện đại — không sửa chữ trực tiếp được.';
                if (!editable) btnSave.disabled = btnReset.disabled = true;
                paintRows();
            } catch (err) {
                if (mySeq !== seq || !sheet.isConnected) return;
                listBox.innerHTML = errorBox(err?.message || 'Không tải được ô chữ');
                info.textContent = '';
            }
        };

        listBox.addEventListener('input', (e) => {
            const cell = e.target.closest('.ws-cell');
            const face = e.target.dataset.face;
            if (!cell || !face) return;
            const idx = cell.dataset.idx;
            const value = e.target.value;
            const orig = rowsByVal.get(String(idx)) || { qn: '', nom: '' };
            const entry = entryFor(idx, { [face]: value });
            const after = entry.content.update.after;
            if (!base[idx] && Object.entries(after).every(([key, next]) => next === orig[key])) delete draft[idx];
            else draft[idx] = entry;
            cell.classList.toggle('is-edited', !!draft[idx]);
            paintBar();
        });

        qBox.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => load(qBox.value.trim()), 300);
        });

        btnSave.addEventListener('click', () =>
            busy(btnSave, async () => {
                try {
                    const out = await HH.saveOverride(hhId, templateId, { cells: draft, rev });
                    rev = out?.rev ?? rev + 1;
                    base = JSON.parse(JSON.stringify(draft));
                    toast('Đã lưu chữ sửa cho hộ này');
                    sheet.close();
                    renderPreview({ force: true });
                } catch (err) {
                    if (err?.status === 409 || /CONFLICT/i.test(err?.message || '')) {
                        toast('Bản sớ đã đổi ở nơi khác. Chữ bạn vừa nhập vẫn còn trong cửa sổ này. Mở lại để lấy bản mới.', 'err');
                    } else {
                        toast(err?.message || 'Không lưu được', 'err');
                    }
                }
            }),
        );

        btnReset.addEventListener('click', () =>
            busy(btnReset, async () => {
                try {
                    await HH.dropOverride(hhId, templateId);
                    toast('Đã bỏ mọi sửa đổi của hộ này');
                    sheet.close();
                    renderPreview({ force: true });
                } catch (err) {
                    toast(err?.message || 'Không bỏ được sửa đổi', 'err');
                }
            }),
        );

        load('');
    };

    const openBatchSheet = () => {
        const ids = [...state.selection];
        if (!ids.length) return;
        const tpl = activeTemplate();
        const sheet = openSheet(
            `<h2>Xuất PDF cho ${ids.length} hộ</h2>
             <p class="small muted">Mỗi hộ một lá sớ theo mẫu đã chọn. Chỉ tạo file PDF trên máy chủ —
                <b>chưa gửi máy in</b> vì cấu hình giấy và máy in chưa được xác minh.</p>
             <div class="ws-batch-setup">
               <label class="field"><span>Mẫu sớ</span>
                 <select id="b-tpl">${state.templates
                     .map(
                         (t) =>
                             `<option value="${esc(String(t.id))}" ${String(t.id) === String(state.templateId) ? 'selected' : ''}>${esc(t.name || t.id)} · ${esc(t.lang || '')}</option>`,
                     )
                     .join('')}</select></label>
               <label class="field"><span>Khổ giấy</span>
                 <select id="b-paper">${PAPER.map(
                     (p) => `<option value="${p}" ${p === state.paper ? 'selected' : ''}>${esc(PAPER_LABEL[p] || p)}</option>`,
                 ).join('')}</select></label>
             </div>
             <div class="dialog-actions">
               <button class="btn" data-close="1" type="button">Đóng</button>
               <button class="btn btn-primary" id="b-start" type="button">Bắt đầu xuất</button>
             </div>
             <div id="b-progress" hidden></div>`,
        );
        const box = sheet.querySelector('#b-progress');
        let timer = null;
        let batchId = null;

        const stop = () => {
            if (timer) clearInterval(timer);
            timer = null;
        };
        const failText = (err) => `<p class="ws-error small">${esc(err?.message || 'Không tạo được lượt xuất')}</p>`;

        const paint = (b) => {
            const finished = ['done', 'done_with_errors', 'cancelled'].includes(b.status);
            box.innerHTML = `
                <div class="ws-batch-head">
                  <span class="chip">${BATCH_VI[b.status] || b.status}</span>
                  <span class="small muted">${esc(tpl && String(tpl.id) === String(b.templateId) ? tpl.name : '')} · ${esc(b.paper || '')}</span>
                </div>
                ${batchProgress(b)}
                <div class="ws-batch-actions">
                  ${
                      b.status === 'running'
                          ? '<button class="btn btn-sm" data-act="pause" type="button">Tạm dừng</button>'
                          : b.status === 'paused'
                            ? '<button class="btn btn-sm btn-primary" data-act="resume" type="button">Tiếp tục</button>'
                            : ''
                  }
                  ${!finished ? '<button class="btn btn-sm btn-ghost" data-act="cancel" type="button">Huỷ phần còn lại</button>' : ''}
                  ${(b.counts?.failed || 0) > 0 ? '<button class="btn btn-sm btn-ghost" data-act="retry" type="button">Thử lại lá lỗi</button>' : ''}
                </div>
                ${batchItemsHtml(b)}`;
            if (finished) stop();
        };

        const poll = async () => {
            if (!batchId || !sheet.isConnected) return stop();
            try {
                paint(await BATCH.get(batchId));
            } catch (err) {
                stop();
                box.insertAdjacentHTML('beforeend', failText(err));
            }
        };

        sheet.addEventListener('click', async (e) => {
            if (e.target.closest('[data-close]')) {
                stop();
                sheet.close();
                return;
            }
            const dl = e.target.closest('[data-dl]');
            if (dl) {
                const idx = Number(dl.dataset.dl);
                try {
                    const blob = await BATCH.itemPdf(batchId, idx);
                    downloadBlob(blob, `so-${String(idx + 1).padStart(3, '0')}.pdf`);
                } catch (err) {
                    toast(`Không tải được PDF: ${err?.message || 'lỗi'}`, 'err');
                }
                return;
            }
            const act = e.target.closest('[data-act]');
            if (act) {
                try {
                    const result = await BATCH.action(batchId, act.dataset.act);
                    paint(result.batch || result);
                    stop();
                    if (!['done', 'done_with_errors', 'cancelled'].includes((result.batch || result).status)) timer = setInterval(poll, 800);
                } catch (err) {
                    toast(err?.message || 'Không đổi được trạng thái', 'err');
                }
                return;
            }
            if (e.target.closest('#b-start') && !batchId) {
                const btn = sheet.querySelector('#b-start');
                const templateId = Number(sheet.querySelector('#b-tpl').value);
                const paper = sheet.querySelector('#b-paper').value;
                await busy(btn, async () => {
                    try {
                        const created = await BATCH.create({ templateId, householdIds: ids, paper });
                        batchId = created.id;
                        btn.hidden = true;
                        box.hidden = false;
                        box.innerHTML = `<p class="small muted">Đã tạo lượt xuất ${created.total} lá…</p>`;
                        paint(await BATCH.get(batchId));
                        stop();
                        timer = setInterval(poll, 800);
                    } catch (err) {
                        box.hidden = false;
                        box.innerHTML = failText(err);
                    }
                });
            }
        });
        sheet.addEventListener('close', stop);
    };

    /**
     * Lịch sử các lượt xuất PDF: xem lại, tải lá đã có, tiếp tục lượt đang dừng, xoá lượt.
     * Chỉ đọc dữ liệu đã tạo — không tạo lượt mới, không gửi máy in.
     */
    const openHistorySheet = () => {
        const sheet = openSheet(
            `<h2>Lịch sử xuất PDF</h2>
             <p class="small muted">Mỗi lượt là một lần xuất PDF cho nhóm hộ đã chọn. Tải lại file đã có
                mà không phải xuất lại; lượt đang chạy có thể tạm dừng/tiếp tục.</p>
             <div id="h-list">${skeleton(4)}</div>
             <div id="h-detail" hidden></div>
             <div class="dialog-actions">
               <button class="btn" data-close="1" type="button">Đóng</button>
             </div>`,
        );
        const listBox = sheet.querySelector('#h-list');
        const detail = sheet.querySelector('#h-detail');
        let timer = null;
        let openId = null;

        const stop = () => {
            if (timer) clearInterval(timer);
            timer = null;
        };
        const tplName = (id) => {
            const t = state.templates.find((x) => String(x.id) === String(id));
            return t ? t.name || String(id) : `mẫu ${id}`;
        };
        const when = (iso) => (iso ? fmtDate(iso, true) : '');
        const countsText = (b) => {
            const c = b.counts || {};
            return `PDF ${c.rendered || 0}/${b.total || 0}${c.failed ? ` · lỗi ${c.failed}` : ''}${
                c.cancelled ? ` · huỷ ${c.cancelled}` : ''
            }`;
        };

        const paintList = (batches) => {
            if (!batches.length) {
                listBox.innerHTML = `<p class="small muted">Chưa có lượt xuất nào. Chọn hộ rồi bấm
                    “Xuất PDF hàng loạt…” để tạo lượt đầu tiên.</p>`;
                return;
            }
            listBox.innerHTML = `<table class="ws-table ws-hist"><thead><tr>
                <th>Thời gian</th><th>Mẫu</th><th>Tiến độ</th><th>Trạng thái</th><th></th>
              </tr></thead><tbody>
              ${batches
                  .map(
                      (b) => `<tr data-bid="${esc(b.id)}">
                        <td class="small">${esc(when(b.createdAt))}</td>
                        <td class="small">${esc(tplName(b.templateName || b.templateId))}<br>
                            <span class="muted">${esc(PAPER_LABEL[b.paper] || b.paper || '')}</span></td>
                        <td class="small">${esc(countsText(b))}</td>
                        <td><span class="chip chip-${b.status === 'done' ? 'rendered' : b.status === 'done_with_errors' ? 'failed' : b.status === 'cancelled' ? 'cancelled' : 'pending'}">${esc(BATCH_VI[b.status] || b.status)}</span></td>
                        <td class="ws-hist-acts">
                          <button class="btn btn-sm btn-ghost" data-open="${esc(b.id)}" type="button">Mở</button>
                          <button class="btn btn-sm btn-ghost" data-del="${esc(b.id)}" type="button"
                                  title="Xoá lượt và các file PDF của lượt này">Xoá</button>
                        </td>
                      </tr>`,
                  )
                  .join('')}
              </tbody></table>`;
        };

        const paintDetail = (b) => {
            openId = b.id;
            detail.hidden = false;
            const running = ['running', 'paused'].includes(b.status);
            detail.innerHTML = `
                <h3 class="ws-hist-title">${esc(tplName(b.templateName || b.templateId))} ·
                    ${esc(PAPER_LABEL[b.paper] || b.paper || '')}</h3>
                <div class="ws-batch-head">
                  <span class="chip">${esc(BATCH_VI[b.status] || b.status)}</span>
                  <span class="small muted">Tạo lúc ${esc(when(b.createdAt))}</span>
                </div>
                ${batchProgress(b)}
                <div class="ws-batch-actions">
                  ${b.status === 'running' ? '<button class="btn btn-sm" data-act="pause" type="button">Tạm dừng</button>' : ''}
                  ${b.status === 'paused' ? '<button class="btn btn-sm btn-primary" data-act="resume" type="button">Tiếp tục</button>' : ''}
                  ${running ? '<button class="btn btn-sm btn-ghost" data-act="cancel" type="button">Huỷ phần còn lại</button>' : ''}
                  ${(b.counts?.failed || 0) > 0 ? '<button class="btn btn-sm btn-ghost" data-act="retry" type="button">Thử lại lá lỗi</button>' : ''}
                  <button class="btn btn-sm btn-ghost" data-close-detail="1" type="button">Đóng chi tiết</button>
                </div>
                ${batchItemsHtml(b)}`;
            stop();
            if (b.status === 'running') timer = setInterval(() => pollDetail(b.id), 1000);
        };

        const pollDetail = async (id) => {
            if (!sheet.isConnected || !detail.isConnected) return stop();
            try {
                const response = await BATCH.get(id);
                if (openId === id && sheet.open) paintDetail(response);
            } catch (err) {
                stop();
                toast(err?.message || 'Không đọc được lượt xuất', 'err');
            }
        };

        const loadList = async () => {
            try {
                const res = await BATCH.list({ limit: 30 });
                paintList(res.items || []);
            } catch (err) {
                listBox.innerHTML = `<p class="ws-error small">${esc(err?.message || 'Không tải được lịch sử')}</p>`;
            }
        };

        sheet.addEventListener('click', async (e) => {
            if (e.target.closest('[data-close]')) {
                stop();
                sheet.close();
                return;
            }
            if (e.target.closest('[data-close-detail]')) {
                stop();
                detail.hidden = true;
                detail.innerHTML = '';
                openId = null;
                return;
            }
            const open = e.target.closest('[data-open]');
            if (open) {
                await busy(open, async () => {
                    try {
                        paintDetail(await BATCH.get(open.dataset.open));
                    } catch (err) {
                        toast(err?.message || 'Không mở được lượt xuất', 'err');
                    }
                });
                return;
            }
            const del = e.target.closest('[data-del]');
            if (del) {
                const id = del.dataset.del;
                if (!window.confirm('Xoá lượt xuất này cùng các file PDF đã tạo?')) return;
                await busy(del, async () => {
                    try {
                        await BATCH.remove(id);
                        if (openId === id) {
                            stop();
                            detail.hidden = true;
                            detail.innerHTML = '';
                            openId = null;
                        }
                        await loadList();
                        toast('Đã xoá lượt xuất', 'ok');
                    } catch (err) {
                        toast(err?.message || 'Không xoá được lượt xuất', 'err');
                    }
                });
                return;
            }
            const dl = e.target.closest('[data-dl]');
            if (dl && openId) {
                const idx = Number(dl.dataset.dl);
                try {
                    const blob = await BATCH.itemPdf(openId, idx);
                    downloadBlob(blob, `so-${String(idx + 1).padStart(3, '0')}.pdf`);
                } catch (err) {
                    toast(`Không tải được PDF: ${err?.message || 'lỗi'}`, 'err');
                }
                return;
            }
            const act = e.target.closest('[data-act]');
            if (act && openId) {
                try {
                    const id = openId;
                    const result = await BATCH.action(id, act.dataset.act);
                    if (id === openId) paintDetail(result.batch || result);
                    await loadList();
                } catch (err) {
                    toast(err?.message || 'Không đổi được trạng thái', 'err');
                }
            }
        });
        sheet.addEventListener('close', stop);
        loadList();
    };

    const selectAllFiltered = async () => {
        const btn = $('#ws-selall');
        btn.disabled = true;
        try {
            const out = await HH.ids(listQuery(qInput.value.trim()));
            const ids = out.ids || [];
            for (const id of ids) state.selection.add(id);
            paintRows();
            if (out.truncated) toast(`Chỉ chọn được ${ids.length}/${out.total} hộ đầu tiên`, 'warn');
        } catch (err) {
            toast(`Không lấy được danh sách: ${err?.message || 'lỗi'}`, 'err');
        } finally {
            btn.disabled = false;
        }
    };

    /* ---------- hộ đang chọn ---------- */

    /* ---------- dữ liệu hộ (sửa tại chỗ, tự lưu) ---------- */

    const setSave = (text, kind = '') => {
        const el = midBody.querySelector('#ws-save');
        if (!el) return;
        el.textContent = text;
        el.className = `ws-save ${kind}`;
        midBody.querySelector('#ws-save-actions').hidden = kind !== 'err';
    };

    const saveState = { pending: new Map(), timer: null, inFlight: null, undo: [], redo: [] };

    const personOf = (id) => state.persons.find((p) => String(p.id) === String(id));

    const bodyForPerson = (p, field, value) => {
        if (field === 'fullName') return { fullName: value };
        if (field === 'year') return { dob: { day: p.dob?.day || '00', month: p.dob?.month || '00', year: value || '0000' } };
        if (field === 'day') return { dob: { day: value, month: p.dob?.month || '00', year: p.dob?.year || '0000' } };
        if (field === 'month') return { dob: { day: p.dob?.day || '00', month: value, year: p.dob?.year || '0000' } };
        if (field === 'gioiTinhId') return { gioiTinhId: value || null };
        if (field === 'xungHoId') return { xungHoId: value || null };
        if (field === 'tuoiChuoc') return { tuoiChuoc: Number(value || 0) };
        if (field === 'isHead') return { isHead: !!value };
        if (field === 'printable') return { printable: !!value };
        return { [field]: value };
    };

    const displayValue = (p, field) =>
        field === 'fullName'
            ? nameOf(p)
            : field === 'year'
              ? (p.dob?.year && p.dob.year !== '0000' ? p.dob.year : '')
              : field === 'gioiTinhId'
                ? p.gioiTinhId || ''
                : field === 'xungHoId'
                  ? p.xungHoId || ''
                  : field === 'tuoiChuoc'
                    ? p.tuoiChuoc ?? ''
                    : field === 'isHead'
                      ? !!p.isHead
                      : field === 'printable'
                        ? p.printable !== false
                        : '';

    const applyPatch = async (id, body) => {
        const p = personOf(id);
        if (!p) throw new Error('Không còn tín chủ này trong hộ');
        const out = await PERSONS.update(id, { ...body, rev: Number(p.rev) || 0 });
        if (out && out.rev !== undefined) p.rev = out.rev;
        for (const k of Object.keys(body)) {
            if (k === 'fullName') {
                if (out?.nameRaw) p.nameRaw = out.nameRaw;
                if (out?.properName) p.properName = out.properName;
            } else if (k === 'dob') {
                p.dob = { ...p.dob, ...(out?.dob || body.dob) };
            } else if (k === 'gioiTinhId') {
                p.gioiTinhId = body.gioiTinhId;
            } else if (k === 'xungHoId') {
                p.xungHoId = body.xungHoId;
            } else if (k === 'tuoiChuoc') {
                p.tuoiChuoc = body.tuoiChuoc;
            } else if (k === 'isHead') {
                p.isHead = !!body.isHead;
                if (p.isHead) state.persons.filter((other) => other !== p).forEach((other) => { other.isHead = false; });
            } else if (k === 'printable') {
                p.printable = !!body.printable;
            }
        }
        return out;
    };

    const hasUnsaved = () => saveState.pending.size > 0 || !!saveState.inFlight;
    setLeaveGuard(() => hasUnsaved() ? 'Bàn làm việc còn thay đổi chưa lưu' : null);

    const sendPendingSaves = async () => {
        const jobs = [...saveState.pending].filter(([, job]) => !job.error);
        if (!jobs.length) return;
        setSave('Đang lưu…', 'busy');
        for (const [key, job] of jobs) {
            // Một lần gõ mới có thể thay thế job đang chờ hoặc đang gửi.
            if (saveState.pending.get(key) !== job) continue;
            try {
                let before;
                let body = job.body;
                if (job.kind === 'person') {
                    const person = personOf(job.id);
                    before = person ? bodyForPerson(person, job.field, displayValue(person, job.field)) : job.before;
                    if (person && job.field === 'year') body = bodyForPerson(person, 'year', job.body.dob.year);
                    await applyPatch(job.id, body);
                } else {
                    const current = job.kind === 'hh' ? state.hh : state.ceremony;
                    before = Object.fromEntries(Object.keys(body).map((field) => [field, current?.[field] ?? job.before[field]]));
                    if (job.kind === 'hh') state.hh = { ...state.hh, ...await HH.update(job.hhId, body) };
                    else state.ceremony = await HH.saveCeremony(job.hhId, { ...body, rev: state.ceremony?.rev || 0 });
                }

                if (saveState.pending.get(key) === job) saveState.pending.delete(key);
                saveState.undo.push({ kind: job.kind, id: job.id, before, after: body });
                if (saveState.undo.length > 60) saveState.undo.shift();
                saveState.redo.length = 0;
            } catch (err) {
                const latest = saveState.pending.get(key);
                if (latest) latest.error = err;
                const conflict = err?.status === 409 || err?.code === 'CONFLICT';
                toast(conflict ? 'Dữ liệu đã bị thay đổi ở nơi khác. Bản sửa của bạn vẫn còn.' :
                    `Chưa lưu được: ${err?.message || 'lỗi'}`, 'err');
            }
        }
        if (!saveState.pending.size) {
            setSave(`Đã lưu ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`, 'ok');
            schedulePreviewRefresh();
        } else if ([...saveState.pending.values()].some((job) => job.error)) {
            setSave(`Còn ${saveState.pending.size} thay đổi chưa lưu`, 'err');
        }
    };

    const drainSaves = async () => {
        clearTimeout(saveState.timer);
        while (saveState.inFlight || [...saveState.pending.values()].some((job) => !job.error)) {
            if (!saveState.inFlight) {
                saveState.inFlight = sendPendingSaves().finally(() => {
                    saveState.inFlight = null;
                    if (root.isConnected) armUnloadGuard(hasUnsaved());
                });
            }
            await saveState.inFlight;
        }
        return !saveState.pending.size;
    };

    const scheduleSave = (key, job) => {
        const queued = saveState.pending.get(key);
        if (queued && JSON.stringify(queued.body) === JSON.stringify(job.body)) return;
        if (!queued && JSON.stringify(job.before) === JSON.stringify(job.body)) return;
        saveState.pending.set(key, { ...job, hhId: state.hhId, error: queued?.error });
        armUnloadGuard(true);
        setSave('Chưa lưu…', queued?.error ? 'err' : 'dirty');
        clearTimeout(saveState.timer);
        saveState.timer = setTimeout(drainSaves, 700);
    };

    const retrySaves = async () => {
        if (midBody.inert) return;
        midBody.inert = true;
        try {
            await drainSaves();
            const jobs = [...saveState.pending.values()];
            const conflicts = jobs.filter((job) => job.error?.status === 409 || job.error?.code === 'CONFLICT');
            if (conflicts.length) {
                if (!window.confirm('Dữ liệu đã thay đổi ở nơi khác. Áp dụng lại các trường bạn vừa sửa lên dữ liệu mới nhất?')) return;
                if (conflicts.some((job) => job.kind === 'person')) {
                    const { items } = await HH.persons(state.hhId);
                    state.persons = items || [];
                }
                if (conflicts.some((job) => job.kind === 'cere')) state.ceremony = await HH.ceremony(state.hhId);
            }
            for (const job of jobs) delete job.error;
            if (await drainSaves()) paintMid(true);
        } catch (err) {
            toast(err?.message || 'Không tải được dữ liệu mới nhất', 'err');
        } finally {
            midBody.inert = false;
        }
    };

    const discardSaves = async () => {
        if (midBody.inert || !window.confirm('Bỏ các thay đổi chưa lưu của hộ này?')) return;
        midBody.inert = true;
        try {
            await saveState.inFlight;
            saveState.pending.clear();
            clearTimeout(saveState.timer);
            armUnloadGuard(false);
            await loadHousehold(state.hhId);
        } finally {
            midBody.inert = false;
        }
    };

    let previewTimer = null;
    const schedulePreviewRefresh = () => {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(() => renderPreview({ force: true }), 900);
    };

    const undoLast = async () => {
        const entry = saveState.undo.pop();
        if (!entry) {
            toast('Không còn thao tác để hoàn tác (chỉ trong phiên này)', 'warn');
            return;
        }
        const prev = entry.before;
        midBody.inert = true;
        try {
            if (entry.kind === 'person') await applyPatch(entry.id, prev);
            else if (entry.kind === 'cere') {
                state.ceremony = await HH.saveCeremony(state.hhId, { ...prev, rev: state.ceremony?.rev || 0 });
            } else {
                const out = await HH.update(state.hhId, prev);
                state.hh = { ...state.hh, ...out };
            }
            saveState.redo.push(entry);
            paintMid();
            setSave('Đã hoàn tác', 'ok');
            schedulePreviewRefresh();
        } catch (err) {
            saveState.undo.push(entry);
            toast(`Không hoàn tác được: ${err?.message || 'lỗi'}`, 'err');
        } finally {
            midBody.inert = false;
        }
    };

    const redoLast = async () => {
        const entry = saveState.redo.pop();
        if (!entry) return;
        midBody.inert = true;
        try {
            if (entry.kind === 'person') await applyPatch(entry.id, entry.after);
            else if (entry.kind === 'cere') {
                state.ceremony = await HH.saveCeremony(state.hhId, { ...entry.after, rev: state.ceremony?.rev || 0 });
            } else {
                const out = await HH.update(state.hhId, entry.after);
                state.hh = { ...state.hh, ...out };
            }
            saveState.undo.push(entry);
            paintMid();
            setSave('Đã làm lại', 'ok');
            schedulePreviewRefresh();
        } catch (err) {
            saveState.redo.push(entry);
            toast(`Không làm lại được: ${err?.message || 'lỗi'}`, 'err');
        } finally {
            midBody.inert = false;
        }
    };

    const paintMid = (saved = false) => {
        if (!state.hh) {
            midBody.innerHTML = `<div class="ws-hint small muted">Chọn một hộ để xem thông tin.</div>`;
            return;
        }
        const h = state.hh;
        const addr = state.addresses[0]?.rows?.[0];
        const addrText = addr ? [addr.diaChi, addr.dvhc].filter(Boolean).join(', ') : '';
        const cere = state.ceremony;
        const genders = state.genders || [];

        midBody.innerHTML = `
          <div class="ws-hh">
            <label class="field ws-hh-name-field">
              <span class="sr-only">Tên hộ</span>
              <input class="ws-title-input" id="ws-hh-name" value="${esc(h.name || '')}"
                     placeholder="Tên hộ (vd: Hộ bà Nguyễn Thị A)" autocomplete="off" />
            </label>
            <div class="ws-save-row">
              <span class="ws-save" id="ws-save" role="status"></span>
              <span id="ws-save-actions" hidden>
                <button class="btn btn-sm" id="ws-save-retry" type="button">Thử lưu lại</button>
                <button class="btn btn-sm btn-ghost" id="ws-save-discard" type="button">Bỏ thay đổi</button>
              </span>
              <span class="small muted ws-undo-hint">Ctrl+Z hoàn tác · Ctrl+Shift+Z làm lại</span>
              <button class="btn btn-sm btn-ghost ws-delhh" id="ws-delhh" type="button"
                      title="Xoá hộ này khỏi danh sách (không xoá dữ liệu gốc)">Xoá hộ</button>
            </div>
            <label class="field">
              <span>Địa chỉ</span>
              <input id="ws-hh-addr" value="${esc(addrText || h.address || '')}" autocomplete="off" />
            </label>
            <div class="ws-cere-row">
              <label class="field">
                <span>Ngày cúng</span>
                <input id="ws-cere-date" type="date" value="${esc(cere?.ngayCung || '')}" />
              </label>
              <label class="field">
                <span>Giờ cúng</span>
                <input id="ws-cere-time" value="${esc(cere?.gioCung || '')}" placeholder="vd: 9h sáng" maxlength="40" autocomplete="off" />
              </label>
            </div>
            <div class="ws-cere-row">
              <label class="field">
                <span>Nơi cúng</span>
                <select id="ws-cere-noi">
                  <option value="">— chưa chọn —</option>
                  ${(state.dicts?.noiCung || [])
                      .map(
                          (d) =>
                              `<option value="${esc(d.id)}"${String(cere?.noiCungId || '') === String(d.id) ? ' selected' : ''}>${esc(d.qn || d.nom || d.id)}</option>`
                      )
                      .join('')}
                </select>
              </label>
              <label class="field">
                <span>Ngạch sớ</span>
                <select id="ws-cere-ngach">
                  <option value="">— mặc định của mẫu —</option>
                  ${(state.dicts?.ngachSo || [])
                      .map(
                          (d) =>
                              `<option value="${esc(d.id)}"${
                                  String((cere?.ngachSoIds || [])[0] || '') === String(d.id) ? ' selected' : ''
                              }>${esc(d.qn || d.nom || d.id)}</option>`
                      )
                      .join('')}
                </select>
              </label>
            </div>
          </div>

          <div class="ws-persons">
            <div class="ws-subhead">Tín chủ · ${state.persons.length}
              <button class="btn btn-sm btn-ghost" id="ws-addperson" type="button">+ Thêm</button>
            </div>
            ${
                state.persons.length
                    ? `<table class="ws-table ws-table-edit">
                        <thead><tr>
                          <th class="c-head" title="Chủ hộ">●</th>
                          <th>Họ tên</th>
                          <th class="c-year">Năm sinh</th>
                          <th class="c-gender">Giới tính</th>
                          <th class="c-print" title="Đưa vào sớ">In</th>
                          <th class="c-more"></th>
                          <th class="c-del"></th>
                        </tr></thead>
                        <tbody>
                        ${state.persons
                            .map(
                                (p) => `<tr data-pid="${p.id}">
                                <td class="c-head"><input type="radio" name="ws-head" class="ws-edit" data-field="isHead"
                                     data-id="${p.id}" ${p.isHead ? 'checked' : ''} aria-label="Chủ hộ" /></td>
                                <td><input class="ws-edit ws-edit-name" data-field="fullName" data-id="${p.id}"
                                     value="${esc(nameOf(p))}" autocomplete="off" aria-label="Họ tên" /></td>
                                <td class="c-year"><input class="ws-edit ws-edit-year" data-field="year" data-id="${p.id}"
                                     value="${esc(displayValue(p, 'year'))}" inputmode="numeric" maxlength="4"
                                     placeholder="năm" aria-label="Năm sinh" /></td>
                                <td class="c-gender"><select class="ws-edit" data-field="gioiTinhId" data-id="${p.id}"
                                     aria-label="Giới tính">
                                     <option value="">—</option>
                                     ${genders
                                         .map(
                                             (g) =>
                                                 `<option value="${g.id}"${String(p.gioiTinhId) === String(g.id) ? ' selected' : ''}>${esc(
                                                     g.qn || g.nom || '',
                                                 )}</option>`,
                                         )
                                         .join('')}
                                </select></td>
                                <td class="c-print"><input type="checkbox" class="ws-edit" data-field="printable"
                                     data-id="${p.id}" ${p.printable !== false ? 'checked' : ''} aria-label="In trong sớ" /></td>
                                <td class="c-more"><button class="ws-more" type="button" data-id="${p.id}"
                                     title="Chi tiết: xưng hô, tuổi chước…" aria-label="Chi tiết tín chủ">⋯</button></td>
                                <td class="c-del"><button class="ws-del" type="button" data-id="${p.id}"
                                     data-rev="${p.rev ?? 0}" title="Xoá tín chủ này" aria-label="Xoá tín chủ">×</button></td>
                              </tr>`,
                            )
                            .join('')}
                        </tbody></table>`
                    : `<p class="small muted">Hộ chưa có tín chủ — engine không render được sớ cho hộ trống.</p>`
            }
          </div>

          <div class="ws-controls">
            <div class="ws-subhead">Bản sớ</div>
            <label class="field">
              <span>Mẫu sớ</span>
              <select id="ws-tpl">
                ${state.templates
                    .map(
                        (t) =>
                            `<option value="${t.id}"${String(t.id) === String(state.templateId) ? ' selected' : ''}>${esc(
                                t.name,
                            )}</option>`,
                    )
                    .join('')}
              </select>
            </label>
            <label class="field">
              <span>Ngôn ngữ</span>
              <select id="ws-lang">
                ${['qn', 'nom', 'songngu']
                    .map((l) => `<option value="${l}"${l === activeLang() ? ' selected' : ''}>${esc(LANG_LABEL[l])}</option>`)
                    .join('')}
              </select>
            </label>
            <label class="field">
              <span>Khổ giấy khi xuất PDF</span>
              <select id="ws-paper">
                ${PAPER.map(
                    (p) => `<option value="${p}"${p === state.paper ? ' selected' : ''}>${esc(PAPER_LABEL[p] || p)}</option>`,
                ).join('')}
              </select>
            </label>
          </div>`;

        midBody.querySelector('#ws-save-retry').addEventListener('click', retrySaves);
        midBody.querySelector('#ws-save-discard').addEventListener('click', discardSaves);
        if (saveState.pending.size) setSave(`Còn ${saveState.pending.size} thay đổi chưa lưu`, 'err');
        else if (saved) setSave('Đã lưu', 'ok');

        // --- sửa hộ ---
        const hhName = midBody.querySelector('#ws-hh-name');
        const hhAddr = midBody.querySelector('#ws-hh-addr');
        const watchHousehold = (el, field) => {
            el.addEventListener('input', () => {
                const before = { [field]: state.hh[field] || '' };
                scheduleSave(`hh:${field}`, { kind: 'hh', body: { [field]: el.value }, before });
            });
        };
        watchHousehold(hhName, 'name');
        watchHousehold(hhAddr, 'address');

        // --- sửa ngày/giờ cúng: sớ đổi theo ngày âm nên render lại ngay sau khi lưu ---
        const cereDate = midBody.querySelector('#ws-cere-date');
        const cereTime = midBody.querySelector('#ws-cere-time');
        const watchCeremony = (el, field) => {
            const queueEdit = () => {
                const before = { [field]: state.ceremony?.[field] || '' };
                scheduleSave(`cere:${field}`, { kind: 'cere', body: { [field]: el.value }, before });
            };
            el.addEventListener('input', queueEdit);
            el.addEventListener('change', queueEdit);
        };
        watchCeremony(cereDate, 'ngayCung');
        watchCeremony(cereTime, 'gioCung');

        // nơi cúng / ngạch sớ: chọn từ từ điển, lưu chung đường ceremony
        const cereNoi = midBody.querySelector('#ws-cere-noi');
        cereNoi.addEventListener('change', () => {
            const value = cereNoi.value || null;
            const before = state.ceremony?.noiCungId || null;
            scheduleSave('cere:noiCungId', { kind: 'cere', body: { noiCungId: value }, before: { noiCungId: before } });
        });
        const cereNgach = midBody.querySelector('#ws-cere-ngach');
        cereNgach.addEventListener('change', () => {
            const value = cereNgach.value ? [cereNgach.value] : [];
            const before = state.ceremony?.ngachSoIds || [];
            scheduleSave('cere:ngachSoIds', { kind: 'cere', body: { ngachSoIds: value }, before: { ngachSoIds: before } });
        });

        // --- sửa tín chủ ---
        midBody.querySelectorAll('.ws-edit').forEach((el) => {
            const id = el.dataset.id;
            const field = el.dataset.field;
            const read = () => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value);
            const commit = () => {
                const p = personOf(id);
                if (!p) return;
                const value = read();
                const key = `${id}:${field}`;
                const before = bodyForPerson(p, field, displayValue(p, field));
                const body = bodyForPerson(p, field, value);
                scheduleSave(key, { kind: 'person', id, field, body, before });
            };
            if (el.tagName === 'INPUT' && el.type === 'text') {
                el.addEventListener('input', () => {
                    if (field === 'year') el.value = el.value.replace(/\D/g, '').slice(0, 4);
                    commit();
                });
            }
            el.addEventListener('change', commit);
        });

        midBody.querySelector('#ws-addperson').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            midBody.inert = true;
            try {
                if (!await drainSaves()) return;
                await HH.addPerson(state.hhId, { fullName: 'Tín chủ mới', printable: true });
                const out = await HH.persons(state.hhId);
                state.persons = out.items || [];
                paintMid();
                midBody.inert = false;
                const inputs = midBody.querySelectorAll('.ws-edit-name');
                const last = inputs[inputs.length - 1];
                if (last) {
                    last.focus();
                    last.select();
                }
                schedulePreviewRefresh();
            } catch (err) {
                toast(`Không thêm được tín chủ: ${err?.message || 'lỗi'}`, 'err');
            } finally {
                midBody.inert = false;
                btn.disabled = false;
            }
        });

        midBody.querySelector('#ws-delhh').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const name = state.hh?.name || 'hộ này';
            if (!window.confirm(`Xoá ${name} khỏi danh sách? Dữ liệu được giữ (xoá mềm), có thể khôi phục trong DB.`)) {
                return;
            }
            btn.disabled = true;
            midBody.inert = true;
            try {
                if (!await drainSaves()) return;
                await HH.remove(state.hhId);
                state.previewAbort?.abort();
                saveState.undo.length = 0;
                saveState.redo.length = 0;
                state.hhId = null;
                state.hh = null;
                state.persons = [];
                state.addresses = [];
                state.ceremony = null;
                replaceRoute('#/w');
                paintMid();
                paintStageInfo();
                const frame = root.querySelector('#ws-iframe');
                if (frame) frame.removeAttribute('srcdoc');
                btnPdf.disabled = true;
                btnEdit.disabled = true;
                btnReload.hidden = true;
                setStatus('Chọn một hộ để xem sớ.');
                toast('Đã xoá hộ khỏi danh sách');
                await loadList(qInput.value.trim());
            } catch (err) {
                toast(`Không xoá được hộ: ${err?.message || 'lỗi'}`, 'err');
            } finally {
                midBody.inert = false;
                btn.disabled = false;
            }
        });

        // gắn trên TỪNG nút (nút được tạo lại mỗi lần paintMid) — listener trên midBody sẽ bị nhân bản
        for (const btn of midBody.querySelectorAll('.ws-more')) {
            btn.addEventListener('click', () => openPersonSheet(btn.dataset.id));
        }
        for (const btn of midBody.querySelectorAll('.ws-del')) {
            btn.addEventListener('click', async () => {
                const person = state.persons.find((p) => String(p.id) === btn.dataset.id);
                const label = person ? nameOf(person) : 'tín chủ này';
                if (!window.confirm(`Xoá ${label} khỏi hộ?`)) return;
                btn.disabled = true;
                midBody.inert = true;
                try {
                    if (!await drainSaves()) return;
                    await PERSONS.remove(btn.dataset.id, { rev: Number(person?.rev) || 0 });
                    const out = await HH.persons(state.hhId);
                    state.persons = out.items || [];
                    paintMid();
                    toast('Đã xoá tín chủ');
                    schedulePreviewRefresh();
                } catch (err) {
                    toast(`Không xoá được tín chủ: ${err?.message || 'lỗi'}`, 'err');
                    if (err?.status === 409) await loadHousehold(state.hhId);
                } finally {
                    midBody.inert = false;
                    btn.disabled = false;
                }
            });
        }

        midBody.querySelector('#ws-tpl').addEventListener('change', (e) => {
            state.templateId = e.target.value;
            store.set(K_TEMPLATE, state.templateId);
            const t = activeTemplate();
            if (t) {
                state.langOverride = t.lang;
                store.set(K_LANG, state.langOverride);
                midBody.querySelector('#ws-lang').value = t.lang;
            }
            paintStageInfo();
            renderPreview({ force: true });
        });
        midBody.querySelector('#ws-lang').addEventListener('change', (e) => {
            state.langOverride = e.target.value;
            store.set(K_LANG, state.langOverride);
            paintStageInfo();
            renderPreview({ force: true });
        });
        midBody.querySelector('#ws-paper').addEventListener('change', (e) => {
            state.paper = e.target.value;
            store.set(K_PAPER, state.paper);
            paintStageInfo();
        });
    };

    const paintStageInfo = () => {
        if (!state.hh) {
            stageInfo.innerHTML = `<strong>Chưa chọn hộ</strong>
              <span class="small muted">Chọn một hộ ở danh sách bên trái để bắt đầu.</span>`;
            return;
        }
        const t = activeTemplate();
        stageInfo.innerHTML = `
          <strong>${esc(t ? t.name : 'Chọn mẫu sớ')}<span class="muted"> · ${esc(LANG_LABEL[activeLang()] || '')}</span></strong>
          <span class="small muted">${esc(PAPER_LABEL[state.paper] || state.paper)}</span>`;
    };

    const loadHousehold = async (id) => {
        if (!id) return;
        const seq = ++state.seq;
        if (state.detailAbort) state.detailAbort.abort();
        state.detailAbort = new AbortController();
        const signal = state.detailAbort.signal;

        state.previewAbort?.abort();
        btnPdf.disabled = true;
        btnEdit.disabled = true;
        btnReload.hidden = true;
        previewBox.innerHTML = skeleton(3);
        state.hhId = id;
        state.hh = null;
        paintRows();
        // URL chia sẻ được nhưng KHÔNG kích hoạt router (replaceState không bắn hashchange).
        replaceRoute(`#/w/${id}`);

        setStatus('Đang tải hộ…', 'busy');
        try {
            const [hh, persons, addresses, ceremony] = await Promise.all([
                HH.get(id, { signal }),
                HH.persons(id, { signal }),
                HH.addresses(id, { signal }),
                HH.ceremony(id, { signal }),
            ]);
            if (seq !== state.seq) return; // đã chọn hộ khác
            state.hh = hh;
            state.persons = persons.items || [];
            state.addresses = addresses.items || [];
            state.ceremony = ceremony || null;
            paintMid();
            paintStageInfo();
            await renderPreview({ force: true, seq });
        } catch (err) {
            if (err?.name === 'AbortError' || seq !== state.seq) return;
            setStatus(`Không tải được hộ: ${err?.message || 'lỗi không xác định'}`, 'err');
            midBody.innerHTML = errorBox(err, retryBtn);
            previewBox.innerHTML = '';
            midBody.querySelector('[data-retry]')?.addEventListener('click', () => loadHousehold(id));
        }
    };

    /* ---------- preview ---------- */

    const applyPaperBackground = (f) => {
        try {
            const bg = f.contentWindow && f.contentWindow.VLS_BG_BASE64;
            const sheet = f.contentDocument && f.contentDocument.getElementById('vlscontent');
            if (!bg || !sheet) return;
            sheet.style.backgroundImage = `url("${bg}")`;
            sheet.style.backgroundRepeat = 'no-repeat';
            sheet.style.backgroundPosition = 'center';
            sheet.style.backgroundSize = 'cover';
        } catch {
            /* iframe bị chặn: preview vẫn hiển thị, chỉ thiếu nền giấy */
        }
    };

    const fitPreview = (frame) => {
        if (!frame) return;
        const page = frame.contentDocument?.getElementById('vlscontent');
        const canvas = frame.parentElement;
        const box = previewBox.getBoundingClientRect();
        const pad = 32;
        const availW = Math.max(160, box.width - pad);
        const availH = Math.max(160, box.height - pad);
        let k = 1;
        const w = page?.offsetWidth || 0;
        const h = page?.offsetHeight || 0;
        if (w && h) {
            k = Math.min(availW / w, availH / h, 1);
            frame.style.width = `${w}px`;
            frame.style.height = `${h}px`;
            if (canvas) {
                canvas.style.width = `${Math.round(w * k)}px`;
                canvas.style.height = `${Math.round(h * k)}px`;
            }
        }
        frame.style.transform = `scale(${k})`;
        frame.style.transformOrigin = 'top left';
    };

    const renderPreview = async ({ force = false, seq = state.seq } = {}) => {
        const tpl = activeTemplate();
        state.previewAbort?.abort();
        if (!state.hh || !tpl) {
            previewBox.innerHTML = '';
            return;
        }
        // hộ chưa có tín chủ thì engine không dựng được sớ — báo hướng dẫn thay vì gọi API rồi lỗi 422
        if (!state.persons.length) {
            previewBox.innerHTML = '';
            btnPdf.disabled = true;
            btnEdit.disabled = true;
            btnReload.hidden = true;
            setStatus('Hộ chưa có tín chủ — thêm tín chủ để dựng sớ.');
            return;
        }
        state.previewAbort = new AbortController();
        const signal = state.previewAbort.signal;

        const started = performance.now();
        setStatus('Đang render bản sớ…', 'busy');
        btnPdf.disabled = true;
        btnEdit.disabled = true;
        btnReload.hidden = true;

        try {
            const out = await RENDER.preview(
                { templateId: Number(tpl.id), householdId: state.hhId, lang: activeLang() },
                { signal },
            );
            if (signal.aborted || seq !== state.seq) return;
            const html = out.html || '';
            if (!html) {
                setStatus('Engine trả về nội dung rỗng.', 'err');
                return;
            }
            const ms = Math.round(performance.now() - started);

            previewBox.innerHTML = `<div class="ws-canvas"><iframe class="ws-frame" id="ws-iframe" title="Bản sớ"
                sandbox="allow-same-origin allow-scripts"></iframe></div>`;
            const f = previewBox.querySelector('#ws-iframe');
            f.addEventListener('load', () => {
                if (signal.aborted || seq !== state.seq) return;
                applyPaperBackground(f);
                fitPreview(f);
                // Chỉ báo "sẵn sàng" khi iframe đã thực sự vẽ xong.
                btnPdf.disabled = false;
                btnEdit.disabled = false;
                btnReload.hidden = false;
                setStatus(
                    `Sớ đã sẵn sàng · ${Math.round((out.htmlLength || 0) / 1024)} KB`,
                    'ok',
                    `Render ${ms} ms · ${out.lsname || ''} · ${LANG_LABEL[out.lslang] || out.lslang || ''}`,
                );
            });
            f.srcdoc = html;
        } catch (err) {
            if (err?.name === 'AbortError' || seq !== state.seq) return;
            const msg =
                err?.code === 'HOUSEHOLD_EMPTY'
                    ? 'Hộ chưa có tín chủ nên engine không sinh được sớ. Thêm tín chủ ở màn Hộ trước.'
                    : err?.message || 'Lỗi không xác định';
            setStatus(`Không render được: ${msg}`, 'err');
            previewBox.innerHTML = errorBox({ message: msg }, retryBtn);
            previewBox.querySelector('[data-retry]')?.addEventListener('click', () => renderPreview({ force: true }));
        }
    };

    /* ---------- xuất PDF ---------- */

    const exportPdf = async () => {
        const tpl = activeTemplate();
        if (!state.hh || !tpl || midBody.inert) return;
        const { hhId, paper } = state;
        const name = state.hh.name;
        const lang = activeLang();
        await busy(btnPdf, async () => {
            if (!await drainSaves()) {
                toast('Lưu thay đổi trước khi xuất PDF.', 'warn');
                return;
            }
            if (hhId !== state.hhId) return;
            btnPdf.textContent = 'Đang tạo PDF…';
            setStatus('Đang tạo PDF…', 'busy');
            try {
                const blob = await RENDER.pdf({
                    templateId: Number(tpl.id),
                    householdId: hhId,
                    lang,
                    paper,
                });
                const safe = (s) => String(s || '').replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 60);
                downloadBlob(blob, `${safe(name || 'ho')}-${safe(tpl.name)}.pdf`);
                if (hhId === state.hhId) setStatus('Đã xuất PDF', 'ok', `${Math.round(blob.size / 1024)} KB · khổ ${paper}`);
                toast('Đã xuất PDF');
            } catch (err) {
                const msg =
                    err?.code === 'PDF_UNAVAILABLE'
                        ? 'Máy chủ chưa có bộ render PDF (Playwright/Chrome).'
                        : err?.message || 'Lỗi không xác định';
                setStatus(`Không tạo được PDF: ${msg}`, 'err');
                toast('Không tạo được PDF', 'err');
            } finally {
                btnPdf.textContent = 'Xuất PDF';
            }
        });
    };

    /* ---------- chọn hộ ---------- */

    let selectionEpoch = 0;
    let switching = false;
    const selectHousehold = async (id) => {
        if (!id || (midBody.inert && !switching)) return;
        const epoch = ++selectionEpoch;
        switching = true;
        midBody.inert = true;
        try {
            clearTimeout(saveState.timer);
            if (!await drainSaves()) {
                if (epoch === selectionEpoch) toast('Lưu hoặc bỏ thay đổi trước khi chuyển hộ.', 'warn');
                return;
            }
            if (epoch !== selectionEpoch || id === state.hhId || !root.isConnected) return;
            saveState.undo.length = 0;
            saveState.redo.length = 0;
            clearTimeout(previewTimer);
            await loadHousehold(id);
        } finally {
            if (epoch === selectionEpoch) {
                switching = false;
                midBody.inert = false;
            }
        }
    };

    /** Chọn/bỏ chọn nhiều hộ; shift để chọn khoảng liên tục trong danh sách đang thấy. */
    const togglePick = (id, { range = false } = {}) => {
        const idx = state.households.findIndex((h) => h.id === id);
        if (!range || state.anchorIndex < 0 || idx < 0) {
            if (state.selection.has(id)) state.selection.delete(id);
            else state.selection.add(id);
            state.anchorIndex = idx;
            paintRows();
            return;
        }
        const [a, b] = [state.anchorIndex, idx].sort((x, y) => x - y);
        const add = !state.selection.has(id);
        for (let i = a; i <= b; i++) {
            const hid = state.households[i]?.id;
            if (!hid) continue;
            if (add) state.selection.add(hid);
            else state.selection.delete(hid);
        }
        paintRows();
    };

    rows.addEventListener('click', (e) => {
        const pick = e.target.closest('.ws-pick');
        if (pick) {
            e.stopPropagation();
            togglePick(pick.dataset.id, { range: e.shiftKey });
            return;
        }
        const b = e.target.closest('.ws-row');
        if (b) selectHousehold(b.dataset.id);
    });
    // Bàn phím: ↑/↓ di chuyển lựa chọn trong danh sách, Space chọn nhiều.
    rows.addEventListener('keydown', (e) => {
        const btns = [...rows.querySelectorAll('.ws-row')];
        const i = btns.indexOf(document.activeElement);
        if (i < 0) return;
        if (e.key === ' ') {
            e.preventDefault();
            togglePick(btns[i].dataset.id, { range: e.shiftKey });
            return;
        }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const next = btns[i + (e.key === 'ArrowDown' ? 1 : -1)];
        if (next) {
            next.focus();
            selectHousehold(next.dataset.id);
        }
    });

    $('#ws-sort').value = state.sort;
    $('#ws-sort').addEventListener('change', (e) => {
        state.sort = e.target.value;
        store.set(K_SORT, state.sort);
        loadList(qInput.value.trim());
    });
    $('#ws-hasp').addEventListener('change', (e) => {
        state.hasPersons = e.target.checked;
        store.set(K_HASP, state.hasPersons ? '1' : '0');
        loadList(qInput.value.trim());
    });
    $('#ws-selall').addEventListener('click', selectAllFiltered);
    $('#ws-newhh').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const name = window.prompt('Tên hộ mới:', 'Hộ mới');
        if (name === null) return;
        const clean = name.trim();
        if (!clean) {
            toast('Cần nhập tên hộ');
            return;
        }
        btn.disabled = true;
        try {
            const created = await HH.create({ name: clean });
            // hộ mới chưa có tín chủ nên bị chip "Có tín chủ" ẩn đi — tắt chip để thấy hộ vừa tạo
            if (state.hasPersons) {
                state.hasPersons = false;
                store.set(K_HASP, '0');
                const chip = $('#ws-hasp');
                if (chip) chip.checked = false;
            }
            await loadList(qInput.value.trim());
            selectHousehold(created.id);
            toast('Đã tạo hộ');
        } catch (err) {
            toast(`Không tạo được hộ: ${err.message || err}`);
        } finally {
            btn.disabled = false;
        }
    });
    $('#ws-selview').addEventListener('click', viewSelection);
    btnBulk.addEventListener('click', openBatchSheet);
    $('#ws-selclear').addEventListener('click', () => {
        state.selection.clear();
        state.anchorIndex = -1;
        paintRows();
    });

    qInput.addEventListener('input', debounce(() => loadList(qInput.value.trim()), 300));
    btnReload.addEventListener('click', () => renderPreview({ force: true }));
    btnPdf.addEventListener('click', exportPdf);
    $('#ws-history').addEventListener('click', openHistorySheet);
    btnEdit.addEventListener('click', openCellsSheet);

    /* ---------- bề rộng phần chi tiết hộ ---------- */

    const grip = $('#ws-grip');
    const midMax = () => Math.min(520, Math.round(Math.max(260, window.innerWidth * 0.4)));
    const setMid = (px, { fit = true } = {}) => {
        state.midW = Math.min(midMax(), Math.max(260, px));
        root.style.setProperty('--ws-mid', `${state.midW}px`);
        store.set(K_MIDW, String(state.midW));
        if (fit) {
            const f = $('#ws-iframe');
            if (f) requestAnimationFrame(() => fitPreview(f));
        }
    };
    setMid(state.midW, { fit: false });

    grip.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        grip.classList.add('is-drag');
        const startX = e.clientX;
        const startW = state.midW;
        const move = (ev) => setMid(startW + (ev.clientX - startX));
        const up = () => {
            grip.classList.remove('is-drag');
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', up);
            grip.removeEventListener('pointercancel', up);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up);
        grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 64 : 16;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setMid(state.midW - step);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setMid(state.midW + step);
        } else if (e.key === 'Home') {
            e.preventDefault();
            setMid(260);
        } else if (e.key === 'End') {
            e.preventDefault();
            setMid(midMax());
        }
    });

    /* ---------- lifecycle ---------- */

    const onResize = () => {
        const f = $('#ws-iframe');
        if (f && root.isConnected) fitPreview(f);
        setMid(state.midW, { fit: false });
    };
    window.addEventListener('resize', onResize);

    // Ctrl+Z / Ctrl+Shift+Z (+ Ctrl+Y) — bỏ qua khi đang gõ trong ô nhập.
    const onKey = (e) => {
        if (midBody.inert || hasUnsaved() || !(e.ctrlKey || e.metaKey) || e.altKey) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        const k = (e.key || '').toLowerCase();
        if (k === 'z') {
            e.preventDefault();
            if (e.shiftKey) redoLast();
            else undoLast();
        } else if (k === 'y') {
            e.preventDefault();
            redoLast();
        }
    };
    window.addEventListener('keydown', onKey);

    /* ---------- nạp lần đầu ---------- */

    try {
        const g = await DICT.list('GioiTinh');
        state.genders = g.items || [];
    } catch {
        state.genders = [];
    }

    const loadDict = async (kind) => {
        try {
            const out = await DICT.list(kind);
            return out.items || [];
        } catch {
            return [];
        }
    };
    state.dicts = {
        noiCung: await loadDict('NoiCung'),
        ngachSo: await loadDict('NgachSo'),
        xungHo: await loadDict('XungHo'),
    };

    try {
        const out = await TPL.list({ limit: 60, q: 'Phúc Thọ' });
        state.templates = (out.items || []).filter((t) => t.kind === 'tradition' || t.kind === 'modern');
    } catch (err) {
        state.templates = [];
        toast('Không tải được danh sách mẫu sớ', 'err');
    }
    if (!state.templates.some((t) => String(t.id) === String(state.templateId))) {
        const prefer = state.templates.find((t) => t.id === '504') || state.templates[0];
        state.templateId = prefer ? String(prefer.id) : '';
        store.set(K_TEMPLATE, state.templateId);
        if (prefer) {
            state.langOverride = prefer.lang;
            store.set(K_LANG, state.langOverride);
        }
    }

    await loadList('');
    if (state.hhId) {
        await loadHousehold(state.hhId);
    } else {
        setStatus('Chọn một hộ để xem sớ.');
    }

    return () => {
        window.removeEventListener('resize', onResize);
        window.removeEventListener('keydown', onKey);
        clearTimeout(saveState.timer);
        clearTimeout(previewTimer);
        if (state.listAbort) state.listAbort.abort();
        if (state.detailAbort) state.detailAbort.abort();
        if (state.previewAbort) state.previewAbort.abort();
    };
}
