/**
 * Màn hình soạn sớ: xem sớ, sửa ô chữ của riêng bản sớ này, xuất/in.
 * Không render lại preview vô ích: chỉ render khi nạp trang hoặc sau khi lưu ô chữ.
 */

import * as API from '../api.js';
import { esc, toast, skeleton, errorBox, retryBtn, debounce, dialog, busy, emptyState, downloadBlob, nameOf, plain } from '../ui.js';
import { go } from '../nav.js';

const LANGS = [
    ['songngu', 'Song ngữ (chữ quốc ngữ + Hán Nôm)'],
    ['qn', 'Chỉ chữ quốc ngữ'],
    ['nom', 'Chỉ Hán Nôm'],
];

export async function mountEditor({ main, params, setTitle, setActions, setBack }) {
    const hid = params[0];
    const tid = params[1] ? Number(params[1]) : null;
    setBack(tid ? 3 : 2);

    let hh;
    try {
        hh = await API.households.get(hid);
    } catch (err) {
        main.innerHTML = errorBox(err, retryBtn);
        main.querySelector('[data-retry]')?.addEventListener('click', () => go(`#/households/${hid}`));
        return null;
    }

    if (!tid) return picker(main, hh, { setTitle, setActions });

    let tpl;
    try {
        tpl = await API.templates.get(tid);
    } catch (err) {
        main.innerHTML = errorBox(err, retryBtn);
        main.querySelector('[data-retry]')?.addEventListener('click', () => go(`#/households/${hid}`));
        return null;
    }

    setTitle(tpl.name);
    setActions(
        `<a class="btn btn-ghost btn-sm" href="#/households/${hid}">Hộ</a>
         <a class="btn btn-ghost btn-sm" href="#/jobs">Việc in</a>`,
    );

    const state = {
        lang: 'songngu',
        paper: 'A3s',
        zoom: 1,
        worships: [],
        cellsByW: [], // [{worshipName, editable, cells:[...]}]
        activeW: 0,
        override: { cells: {}, rev: 0 },
        previewHtml: '',
        previewAt: 0,
        dirtyCells: false,
    };

    main.innerHTML = `
      <div class="stack">
        <div class="notice small">
          <span><strong>${esc(hh.name)}</strong> · ${esc(tpl.name)}</span>
        </div>
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" data-tab="preview" aria-selected="true">Xem sớ</button>
          <button class="tab" role="tab" data-tab="cells" aria-selected="false">Ô chữ</button>
          <button class="tab" role="tab" data-tab="data" aria-selected="false">Dữ liệu</button>
          <button class="tab" role="tab" data-tab="output" aria-selected="false">In / PDF</button>
        </div>
        <div id="ed-body"></div>
      </div>`;

    const body = main.querySelector('#ed-body');
    const tabs = main.querySelectorAll('.tab');
    tabs.forEach((t) =>
        t.addEventListener('click', () => {
            tabs.forEach((x) => x.setAttribute('aria-selected', String(x === t)));
            render(t.dataset.tab);
        }),
    );

    let previewAbort = null;

    async function renderPreview({ force = false } = {}) {
        body.innerHTML = `
          <div class="preview-wrap">
            <div class="preview-tools">
              <select id="ed-lang" aria-label="Ngôn ngữ sớ" style="max-width:260px">
                ${LANGS.map(([v, l]) => `<option value="${v}" ${v === state.lang ? 'selected' : ''}>${esc(l)}</option>`).join('')}
              </select>
              <button class="btn btn-sm" data-zoom="out" aria-label="Thu nhỏ">−</button>
              <span class="small muted mono" id="ed-zoom">100%</span>
              <button class="btn btn-sm" data-zoom="in" aria-label="Phóng to">+</button>
              <button class="btn btn-sm" id="ed-refresh">Cập nhật</button>
            </div>
            <div id="ed-preview">${skeleton(2)}</div>
          </div>`;

        const pv = body.querySelector('#ed-preview');
        const paint = () => {
            if (!state.previewHtml) {
                pv.innerHTML = errorBox({ message: 'Chưa có nội dung sớ' }, retryBtn);
                pv.querySelector('[data-retry]')?.addEventListener('click', () => renderPreview({ force: true }));
                return;
            }
            pv.innerHTML = `<iframe class="preview-frame" id="ed-iframe" title="Bản sớ" sandbox="allow-same-origin allow-scripts"></iframe>`;
            const f = pv.querySelector('#ed-iframe');
            // bản gốc: editor.min.js gán CSS nền sau khi iframe nạp xong (HTML chỉ mang window.VLS_BG_BASE64)
            // KHÔNG dùng { once:true }: load của about:blank có thể ăn mất lần load thật → mất nền im lặng
            f.addEventListener('load', () => applyPaperBackground(f));
            f.srcdoc = state.previewHtml;
            applyZoom();
        };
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
                /* không truy cập được iframe thì bỏ qua, preview vẫn hiển thị */
            }
        };
        const applyZoom = () => {
            const f = pv.querySelector('#ed-iframe');
            if (!f) return;
            f.style.transformOrigin = 'top left';
            f.style.transform = `scale(${state.zoom})`;
            f.style.width = `${100 / state.zoom}%`;
            f.style.height = `${(pv.clientHeight || 360) / state.zoom}px`;
            const z = body.querySelector('#ed-zoom');
            if (z) z.textContent = `${Math.round(state.zoom * 100)}%`;
        };

        body.querySelectorAll('[data-zoom]').forEach((b) =>
            b.addEventListener('click', () => {
                state.zoom = Math.min(1.6, Math.max(0.5, state.zoom + (b.dataset.zoom === 'in' ? 0.15 : -0.15)));
                applyZoom();
            }),
        );
        body.querySelector('#ed-refresh').addEventListener('click', () => renderPreview({ force: true }));
        body.querySelector('#ed-lang').addEventListener('change', (e) => {
            state.lang = e.target.value;
            state.previewAt = 0;
            renderPreview({ force: true });
        });

        if (state.previewHtml && !force) return paint();

        if (previewAbort) previewAbort.abort();
        previewAbort = new AbortController();
        try {
            const out = await API.render.preview(
                { templateId: tid, householdId: hid, lang: state.lang },
                { signal: previewAbort.signal },
            );
            state.previewHtml = out.html || '';
            state.previewAt = Date.now();
            paint();
        } catch (err) {
            if (err.name === 'AbortError') return;
            pv.innerHTML = errorBox(
                err.code === 'HOUSEHOLD_EMPTY'
                    ? { message: 'Hộ chưa có tín chủ nào. Thêm tín chủ rồi quay lại.' }
                    : err,
                retryBtn,
            );
            pv.querySelector('[data-retry]')?.addEventListener('click', () => renderPreview({ force: true }));
        }
    }

    async function renderCells() {
        body.innerHTML = `
          <div class="stack">
            <div class="row wrap">
              <select id="cel-w" aria-label="Tờ sớ" style="max-width:100%"></select>
              <div class="search grow"><input id="cel-q" type="search" placeholder="Tìm ô chữ" aria-label="Tìm ô chữ" /></div>
            </div>
            <div class="notice small" id="cel-note">Chọn một ô để sửa. Sửa ở đây chỉ đổi <strong>bản sớ của hộ này</strong>.</div>
            <div id="cel-list">${skeleton(4)}</div>
          </div>`;
        const listEl = body.querySelector('#cel-list');
        const wSel = body.querySelector('#cel-w');
        const qInput = body.querySelector('#cel-q');
        const note = body.querySelector('#cel-note');
        let q = '';
        let loading = false;

        const load = async () => {
            if (loading) return;
            loading = true;
            listEl.innerHTML = skeleton(4);
            try {
                const [cells, ov] = await Promise.all([
                    API.households.cells(hid, tid),
                    API.households.override(hid, tid),
                ]);
                state.worships = cells.worships || [];
                state.override = { cells: ov.cells || {}, rev: ov.rev || 0 };
                state.cellsByW = state.worships;
                if (state.activeW >= state.worships.length) state.activeW = 0;
                wSel.innerHTML = state.worships
                    .map(
                        (w, i) => `<option value="${i}" ${i === state.activeW ? 'selected' : ''}>${esc(w.name || `Tờ ${i + 1}`)}${
                            w.editable ? '' : ' (chỉ đọc)'
                        } — ${w.total} ô</option>`,
                    )
                    .join('');
                paintCells();
            } catch (err) {
                listEl.innerHTML = errorBox(
                    err.code === 'HOUSEHOLD_EMPTY'
                        ? { message: 'Hộ chưa có tín chủ nào để dựng sớ.' }
                        : err,
                    retryBtn,
                );
                listEl.querySelector('[data-retry]')?.addEventListener('click', load);
            } finally {
                loading = false;
            }
        };

        const paintCells = () => {
            const w = state.worships[state.activeW];
            if (!w) {
                listEl.innerHTML = emptyState('Không có ô chữ', 'Mẫu sớ này không có ô chữ nào để sửa.');
                return;
            }
            const cells = (w.cells || []).filter(
                (c) => !q || (c.qn || '').toLowerCase().includes(q) || (c.nom || '').toLowerCase().includes(q),
            );
            note.innerHTML = w.editable
                ? `Sửa ở đây chỉ đổi <strong>bản sớ của hộ này</strong> — dữ liệu gốc (tín chủ, địa chỉ) không đổi.`
                : `Tờ này là <strong>chữ cố định</strong> của mẫu; không sửa được.`;
            listEl.innerHTML = cells.length
                ? `<div class="cell-list">${cells
                      .map((c) => {
                          const over = state.override.cells[c.id] !== undefined;
                          return `<button class="cell-row" data-cell="${c.id}" data-static="${c.static ? 1 : 0}">
                            <span class="cell-idx">${c.id}</span>
                            <span class="cell-text">${esc(c.qn || c.nom || '(trống)')}</span>
                            ${over ? '<span class="cell-flag">riêng</span>' : ''}
                          </button>`;
                      })
                      .join('')}</div>`
                : emptyState('Không khớp ô nào', 'Thử từ khoá khác.');
            listEl.querySelectorAll('[data-cell]').forEach((b) =>
                b.addEventListener('click', () => editCell(w, Number(b.dataset.cell), b.dataset.static === '1')),
            );
        };

        wSel.addEventListener('change', () => {
            state.activeW = Number(wSel.value);
            paintCells();
        });
        qInput.addEventListener(
            'input',
            debounce((e) => {
                q = e.target.value.trim().toLowerCase();
                paintCells();
            }, 200),
        );
        await load();
    }

    function editCell(worship, cellId, isStatic) {
        const cell = (worship.cells || []).find((c) => c.id === cellId);
        if (!cell) return;
        const existing = state.override.cells[cellId];
        const cur = {
            qn: existing?.content?.update?.after?.qn ?? cell.qn ?? '',
            nom: existing?.content?.update?.after?.nom ?? cell.nom ?? '',
        };
        if (!worship.editable || isStatic) {
            dialog({
                title: 'Ô chữ cố định',
                body: `<p class="small">Ô này thuộc phần chữ in sẵn của mẫu sớ. Muốn đổi nội dung mẫu, cần sửa mẫu dùng chung (đang khoá ở P3).</p>`,
                confirmText: 'Đã hiểu',
                cancelText: 'Đóng',
            });
            return;
        }
        const el = document.createElement('dialog');
        el.innerHTML = `
          <form class="dialog-body" id="cef">
            <h2>Sửa ô ${cell.id}</h2>
            <div class="field"><label for="ce-qn">Chữ quốc ngữ</label>
              <input id="ce-qn" name="qn" value="${esc(cur.qn)}" />
              <span class="hint">Đang in: ${esc(cell.qn || '(trống)')}</span></div>
            <div class="field"><label for="ce-nom">Hán Nôm</label>
              <input id="ce-nom" name="nom" value="${esc(cur.nom)}" class="han" />
              <span class="hint">Đang in: ${esc(cell.nom || '(trống)')}</span></div>
            <p class="tiny muted">Bỏ trống cả hai rồi lưu = trả ô này về như mẫu gốc.</p>
            <p class="err" id="ce-err" role="alert" hidden></p>
          </form>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="cancel">Huỷ</button>
            <button class="btn btn-primary" id="ce-save">Lưu ô</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());
        el.querySelector('button[value="cancel"]').addEventListener('click', () => el.close());

        el.querySelector('#ce-save').addEventListener('click', async (e) => {
            e.preventDefault();
            const qn = el.querySelector('#ce-qn').value.trim();
            const nom = el.querySelector('#ce-nom').value.trim();
            const cells = { ...state.override.cells };
            if (!qn && !nom) delete cells[cell.id];
            else cells[cell.id] = { content: { update: { after: { qn, nom } } } };
            await busy(el.querySelector('#ce-save'), async () => {
                try {
                    const ov = await API.households.saveOverride(hid, tid, { cells, rev: state.override.rev });
                    state.override = { cells: ov.cells || {}, rev: ov.rev || 0 };
                    state.previewAt = 0;
                    if (ov.cells && Object.keys(ov.cells).length === 0) {
                        // Giữ rev mới nhưng không còn override: ghi nhận để UI không hiểu nhầm.
                        state.override.rev = ov.rev || 0;
                    }
                    el.close();
                    toast('Đã lưu ô chữ');
                    renderCells();
                    state.previewHtml = ''; // buộc render lại khi mở tab xem
                } catch (err) {
                    const box = el.querySelector('#ce-err');
                    if (err.code === 'CONFLICT') {
                        box.innerHTML = `Ô chữ đã bị sửa ở phiên khác.
                          <button type="button" class="btn btn-sm" id="ce-reload">Tải bản mới</button>`;
                        box.hidden = false;
                        box.querySelector('#ce-reload').addEventListener('click', async () => {
                            const ov = await API.households.override(hid, tid);
                            state.override = { cells: ov.cells || {}, rev: ov.rev || 0 };
                            el.close();
                            renderCells();
                            toast('Đã tải bản mới — sửa lại nếu cần');
                        });
                    } else {
                        box.textContent = err.message || 'Không lưu được';
                        box.hidden = false;
                    }
                }
            });
        });
        setTimeout(() => el.querySelector('#ce-qn').focus(), 30);
    }

    async function renderData() {
        body.innerHTML = `<div class="stack">${skeleton(2)}</div>`;
        try {
            const [personsOut, cer] = await Promise.all([API.households.persons(hid), API.households.ceremony(hid)]);
            const items = personsOut.items || [];
            body.innerHTML = `
              <div class="stack">
                <div class="notice small">Đây là <strong>dữ liệu dùng chung</strong> của hộ: sửa xong, mọi bản sớ đều đổi theo.
                  Muốn chỉ đổi một bản sớ, dùng tab <strong>Ô chữ</strong>.</div>
                <div class="card">
                  <div class="card-head"><h2>Tín chủ (${items.length})</h2>
                    <a class="btn btn-sm" href="#/households/${hid}">Sửa dữ liệu hộ</a></div>
                  ${items.length ? `<div class="list">${items
                      .map(
                          (p) => `<div class="item"><div class="item-main">
                            <span class="item-title">${esc(nameOf(p))} ${p.isHead ? '<span class="chip chip-seal">chủ hộ</span>' : ''}</span>
                            <span class="item-sub">${esc(p.vaiTro || 'thành viên')}</span></div></div>`,
                      )
                      .join('')}</div>` : `<p class="small muted">Chưa có tín chủ — sớ sẽ không dựng được.</p>`}
                </div>
                <div class="card">
                  <div class="card-head"><h2>Cung</h2></div>
                  <dl class="kv">
                    <dt>Ngày cúng</dt><dd>${esc(cer.ngayCung || '—')}</dd>
                    <dt>Giờ cúng</dt><dd>${esc(cer.gioCung || '—')}</dd>
                  </dl>
                </div>
              </div>`;
        } catch (err) {
            body.innerHTML = errorBox(err, retryBtn);
            body.querySelector('[data-retry]')?.addEventListener('click', renderData);
        }
    }

    function renderOutput() {
        body.innerHTML = `
          <div class="stack">
            <div class="card stack tight">
              <h2>Khổ giấy</h2>
              <div class="field"><label for="ed-paper">Chọn khổ</label>
                <select id="ed-paper">${API.PAPERS.map(
                    ([v, l]) => `<option value="${v}" ${v === state.paper ? 'selected' : ''}>${esc(l)}</option>`,
                ).join('')}</select></div>
              <div class="row wrap">
                <button class="btn" id="ed-pdf">Tải PDF</button>
                <button class="btn btn-primary" id="ed-print">Tạo lệnh in</button>
              </div>
              <p class="tiny muted">Lệnh in đi qua Windows Print Agent trong mạng nội bộ. Điện thoại chỉ gửi lệnh, không điều khiển driver.</p>
            </div>
            <div class="notice"><span>Muốn sửa chữ trước khi in? Xem tab <strong>Ô chữ</strong> — PDF và lệnh in dùng đúng bản đã lưu.</span></div>
          </div>`;
        body.querySelector('#ed-paper').addEventListener('change', (e) => {
            state.paper = e.target.value;
        });
        body.querySelector('#ed-pdf').addEventListener('click', async (e) => {
            await busy(e.currentTarget, async () => {
                try {
                    const blob = await API.render.pdf({
                        templateId: tid,
                        householdId: hid,
                        lang: state.lang,
                        paper: state.paper,
                    });
                    downloadBlob(blob, `so-${tid}-${hid.slice(-6)}.pdf`);
                    toast('Đã tải PDF');
                } catch (err) {
                    toast(err.code === 'HOUSEHOLD_EMPTY' ? 'Hộ chưa có tín chủ' : err.message || 'Không tạo được PDF', 'err');
                }
            });
        });
        body.querySelector('#ed-print').addEventListener('click', async (e) => {
            await busy(e.currentTarget, async () => {
                try {
                    const job = await API.print.create({ templateId: tid, householdId: hid, lang: state.lang, paper: state.paper });
                    toast('Đã tạo lệnh in — theo dõi ở Việc in', 'ok');
                    go('#/jobs');
                } catch (err) {
                    toast(err.message || 'Không tạo được lệnh in', 'err');
                }
            });
        });
    }

    async function render(tab) {
        if (tab === 'preview') return renderPreview();
        if (tab === 'cells') return renderCells();
        if (tab === 'data') return renderData();
        return renderOutput();
    }

    await render('preview');
    return () => {
        if (previewAbort) previewAbort.abort();
    };
}

/* --- chọn mẫu khi vào từ hộ (#/so/:hid) --- */
async function picker(main, hh, { setTitle }) {
    setTitle('Chọn lòng sớ');
    main.innerHTML = `
      <div class="stack">
        <div class="notice small"><span><strong>${esc(hh.name)}</strong> — chọn lòng sớ để soạn.</span></div>
        <div class="search"><input id="pk-search" type="search" placeholder="Tìm lòng sớ" aria-label="Tìm lòng sớ" /></div>
        <div id="pk-list">${skeleton(4)}</div>
      </div>`;
    const list = main.querySelector('#pk-list');
    let q = '';
    const draw = async () => {
        list.innerHTML = skeleton(4);
        try {
            const out = await API.templates.list({ limit: 30, q });
            const items = out.items || [];
            list.innerHTML = items.length
                ? `<div class="list">${items
                      .map(
                          (t) => `<a class="item" href="#/so/${hh.id}/${t.id}">
                            <div class="item-main"><span class="item-title">${esc(t.name)}</span>
                            <span class="item-sub">${esc(t.kind || 'mẫu')} · ${t.placeholdersCount} chỗ trống</span></div>
                            <span class="item-go">›</span></a>`,
                      )
                      .join('')}</div>`
                : emptyState('Không tìm thấy lòng sớ', 'Thử từ khoá khác.');
        } catch (err) {
            list.innerHTML = errorBox(err, retryBtn);
            list.querySelector('[data-retry]')?.addEventListener('click', draw);
        }
    };
    main.querySelector('#pk-search').addEventListener(
        'input',
        debounce((e) => {
            q = e.target.value.trim();
            draw();
        }, 250),
    );
    await draw();
    return null;
}

export const __test__ = { plain };
