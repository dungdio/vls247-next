/**
 * Bàn làm việc D0 — một ngữ cảnh cho cả hành trình: tìm hộ → chọn mẫu → xem sớ → PDF.
 *
 * Nguyên tắc D0:
 *  - Chỉ dùng API thật đang có (`/v1/households*`, `/v1/templates`, `/v1/render/*`).
 *  - Không rời trang khi đổi hộ/mẫu: chỉ hash đổi `#/w/<id>`, view tự mount lại, mẫu đang
 *    chọn lưu ở sessionStorage nên không mất ngữ cảnh.
 *  - Không giả lập: hành động nào chưa an toàn (tạo yêu cầu in thật) thì hiện trạng thái
 *    "chưa sẵn sàng" + lý do, không cho bấm ra vẻ thành công.
 */

import { households as HH, templates as TPL, render as RENDER } from '../api.js';
import { esc, toast, skeleton, errorBox, retryBtn, downloadBlob, busy, debounce, nameOf } from '../ui.js';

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

const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('vi-VN');
};

export async function mountWorkspace({ params, main, setTitle, setActions, prev }) {
    const sameView = prev && /^#\/w(\/|$)/.test(prev);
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
        previewHtml: '',
        renderMs: 0,
        midW: Number(store.get(K_MIDW, '340')) || 340,
        previewAbort: null,
        listAbort: null,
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
            <input id="ws-q" type="search" placeholder="Tìm theo tên, điện thoại…" autocomplete="off" />
          </label>
          <div class="ws-count small muted" id="ws-count">Đang tải…</div>
        </div>
        <div class="ws-rows" id="ws-rows">${skeleton(6)}</div>
      </section>
      <div class="ws-grip" id="ws-grip" role="separator" aria-orientation="vertical" tabindex="0"
           aria-label="Kéo để đổi bề rộng vùng nội dung"></div>
      <section class="ws-mid" aria-label="Hộ đang chọn">
        <div id="ws-mid-body">${skeleton(4)}</div>
      </section>
      <section class="ws-stage" aria-label="Bản sớ">
        <header class="ws-stage-head">
          <div class="ws-stage-info" id="ws-stage-info">
            <strong>Chưa chọn hộ</strong>
            <span class="small muted">Chọn một hộ ở danh sách bên trái để bắt đầu.</span>
          </div>
          <div class="ws-stage-actions">
            <button class="btn btn-sm" id="ws-reload" title="Render lại bản sớ">Render lại</button>
            <button class="btn btn-sm btn-primary" id="ws-pdf" disabled>Xuất PDF</button>
            <button class="btn btn-sm" id="ws-print" disabled
                    title="Chưa sẵn sàng ở D0: cần cấu hình giấy và máy in đã xác minh">Tạo yêu cầu in</button>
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
    const btnReload = $('#ws-reload');
    const qInput = $('#ws-q');

    const setStatus = (html, kind = '') => {
        statusEl.className = `ws-stage-status ${kind}`;
        statusEl.innerHTML = html;
    };

    const activeTemplate = () => state.templates.find((t) => String(t.id) === String(state.templateId)) || null;
    const activeLang = () => state.langOverride || activeTemplate()?.lang || 'qn';

    /* ---------- danh sách hộ ---------- */

    const paintRows = () => {
        $('#ws-count').textContent = state.total
            ? `${state.households.length}/${state.total} hộ`
            : 'Không có hộ';
        if (!state.households.length) {
            rows.innerHTML = `<p class="ws-empty small muted">Không tìm thấy hộ phù hợp.</p>`;
            return;
        }
        rows.innerHTML = state.households
            .map((h) => {
                const on = h.id === state.hhId;
                const meta = [h.address || '', h.personCount ? `${h.personCount} tín chủ` : 'chưa có tín chủ']
                    .filter(Boolean)
                    .join(' · ');
                return `<button class="ws-row${on ? ' is-on' : ''}" data-id="${h.id}"
                    aria-pressed="${on}">
                    <span class="ws-row-name">${esc(h.name || '(chưa đặt tên hộ)')}</span>
                    <span class="ws-row-meta">${esc(meta)}</span>
                </button>`;
            })
            .join('');
    };

    const loadList = async (q = '') => {
        if (state.listAbort) state.listAbort.abort();
        state.listAbort = new AbortController();
        try {
            const out = await HH.list({ limit: 200, q });
            state.households = out.items || [];
            state.total = out.total || state.households.length;
            paintRows();
        } catch (err) {
            if (err?.name === 'AbortError') return;
            rows.innerHTML = errorBox(err, retryBtn);
            rows.querySelector('[data-retry]')?.addEventListener('click', () => loadList(qInput.value.trim()));
        }
    };

    /* ---------- hộ đang chọn ---------- */

    const paintMid = () => {
        if (!state.hh) {
            midBody.innerHTML = `<div class="ws-hint small muted">Chọn một hộ để xem thông tin.</div>`;
            return;
        }
        const h = state.hh;
        const addr = state.addresses[0]?.rows?.[0];
        const addrText = addr ? [addr.diaChi, addr.dvhc].filter(Boolean).join(', ') : h.address || '—';
        const cere = state.ceremony;
        const tpl = activeTemplate();

        midBody.innerHTML = `
          <div class="ws-hh">
            <h2 class="ws-hh-name">${esc(h.name || '(chưa đặt tên hộ)')}</h2>
            <dl class="ws-kv">
              <dt>Địa chỉ</dt><dd>${esc(addrText)}</dd>
              <dt>Ngày cúng</dt><dd>${esc(fmtDate(cere?.ngayCung))}${cere?.gioCung ? ' · ' + esc(cere.gioCung) : ''}</dd>
              <dt>Tín chủ</dt><dd>${state.persons.length} người</dd>
            </dl>
          </div>

          <div class="ws-persons">
            <div class="ws-subhead">Tín chủ</div>
            ${
                state.persons.length
                    ? `<table class="ws-table"><thead><tr><th>#</th><th>Họ tên</th><th>Năm sinh</th></tr></thead><tbody>
                        ${state.persons
                            .map(
                                (p, i) => `<tr>
                                    <td class="num">${i + 1}</td>
                                    <td>${p.isHead ? '<span class="ws-head" title="Chủ hộ">●</span> ' : ''}${esc(nameOf(p))}</td>
                                    <td class="num">${esc(fmtDob(p.dob))}</td>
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
                            )} · ${esc(LANG_LABEL[t.lang] || t.lang)}</option>`,
                    )
                    .join('')}
              </select>
            </label>
            <label class="field">
              <span>Ngôn ngữ bản sớ</span>
              <select id="ws-lang">
                ${['qn', 'nom', 'songngu']
                    .map((l) => `<option value="${l}"${l === activeLang() ? ' selected' : ''}>${esc(LANG_LABEL[l])}</option>`)
                    .join('')}
              </select>
            </label>
            <label class="field">
              <span>Khổ giấy (áp cho PDF)</span>
              <select id="ws-paper">
                ${PAPER.map(
                    (p) => `<option value="${p}"${p === state.paper ? ' selected' : ''}>${esc(PAPER_LABEL[p] || p)}</option>`,
                ).join('')}
              </select>
            </label>
            <p class="small muted">${tpl ? `${tpl.placeholdersCount || 0} chỗ điền · ${esc(tpl.kind)}` : ''}</p>
          </div>`;

        midBody.querySelector('#ws-tpl').addEventListener('change', (e) => {
            state.templateId = e.target.value;
            store.set(K_TEMPLATE, state.templateId);
            const t = activeTemplate();
            if (t) {
                state.langOverride = t.lang;
                store.set(K_LANG, state.langOverride);
            }
            paintMid();
            renderPreview({ force: true });
        });
        midBody.querySelector('#ws-lang').addEventListener('change', (e) => {
            state.langOverride = e.target.value;
            store.set(K_LANG, state.langOverride);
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
          <strong>${esc(t ? t.name : 'Chọn mẫu sớ')} <span class="muted">· ${esc(LANG_LABEL[activeLang()] || '')}</span></strong>
          <span class="small muted">${esc(state.hh.name || '')} · ${esc(PAPER_LABEL[state.paper] || state.paper)}</span>`;
    };

    const loadHousehold = async (id) => {
        if (!id) return;
        setStatus('Đang tải hộ…', 'busy');
        try {
            const [hh, persons, addresses, ceremony] = await Promise.all([
                HH.get(id),
                HH.persons(id),
                HH.addresses(id),
                HH.ceremony(id),
            ]);
            state.hh = hh;
            state.persons = persons.items || [];
            state.addresses = addresses.items || [];
            state.ceremony = ceremony || null;
            paintMid();
            paintStageInfo();
            await renderPreview({ force: true });
        } catch (err) {
            setStatus(`Không tải được hộ: ${esc(err?.message || 'lỗi không xác định')}`, 'err');
            midBody.innerHTML = errorBox(err, retryBtn);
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

    const renderPreview = async ({ force = false } = {}) => {
        if (!state.hh || !state.templateId) return;
        if (state.previewAbort) state.previewAbort.abort();
        if (!force && state.previewHtml) return;
        state.previewAbort = new AbortController();
        const started = performance.now();
        setStatus('Đang render bản sớ…', 'busy');
        btnPdf.disabled = true;
        const tpl = activeTemplate();
        if (!tpl) {
            setStatus('Chưa chọn mẫu sớ.', 'err');
            return;
        }
        try {
            const out = await RENDER.preview(
                {
                    templateId: Number(tpl.id),
                    householdId: state.hhId,
                    lang: activeLang(),
                },
                { signal: state.previewAbort.signal },
            );
            state.renderMs = Math.round(performance.now() - started);
            state.previewHtml = out.html || '';
            if (!state.previewHtml) {
                setStatus('Engine trả về nội dung rỗng.', 'err');
                return;
            }
            previewBox.innerHTML = `<div class="ws-canvas"><iframe class="ws-frame" id="ws-iframe" title="Bản sớ"
                sandbox="allow-same-origin allow-scripts"></iframe></div>`;
            const f = previewBox.querySelector('#ws-iframe');
            f.addEventListener('load', () => {
                applyPaperBackground(f);
                fitPreview(f);
            });
            f.srcdoc = state.previewHtml;
            btnPdf.disabled = false;
            setStatus(
                `Đã render ${esc(out.lsname || '')} · ${esc(LANG_LABEL[out.lslang] || out.lslang || '')} · ` +
                    `<strong>${state.renderMs} ms</strong> · ${Math.round((out.htmlLength || 0) / 1024)} KB`,
                'ok',
            );
        } catch (err) {
            if (err?.name === 'AbortError') return;
            state.previewHtml = '';
            const msg = err?.code === 'HOUSEHOLD_EMPTY'
                ? 'Hộ chưa có tín chủ nên engine không sinh được sớ. Thêm tín chủ ở màn Hộ trước.'
                : err?.message || 'Lỗi không xác định';
            setStatus(`Không render được: ${esc(msg)}`, 'err');
            previewBox.innerHTML = errorBox({ message: msg }, retryBtn);
            previewBox.querySelector('[data-retry]')?.addEventListener('click', () => renderPreview({ force: true }));
        }
    };

    /* ---------- xuất PDF ---------- */

    const exportPdf = async () => {
        const tpl = activeTemplate();
        if (!state.hh || !tpl) return;
        await busy(btnPdf, async () => {
            btnPdf.textContent = 'Đang tạo PDF…';
            setStatus('Đang tạo PDF bằng pipeline in của hệ thống…', 'busy');
            try {
                const blob = await RENDER.pdf({
                    templateId: Number(tpl.id),
                    householdId: state.hhId,
                    lang: activeLang(),
                    paper: state.paper,
                });
                const safe = (s) => String(s || '').replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 60);
                downloadBlob(blob, `${safe(state.hh.name || 'ho')}-${safe(tpl.name)}-${safe(LANG_LABEL[activeLang()])}.pdf`);
                setStatus(`Đã tạo PDF · ${Math.round(blob.size / 1024)} KB · khổ ${esc(state.paper)}`, 'ok');
                toast('Đã xuất PDF');
            } catch (err) {
                const msg =
                    err?.code === 'PDF_UNAVAILABLE'
                        ? 'Máy chủ chưa có bộ render PDF (Playwright/Chrome).'
                        : err?.message || 'Lỗi không xác định';
                setStatus(`Không tạo được PDF: ${esc(msg)}`, 'err');
                toast('Không tạo được PDF', 'err');
            } finally {
                btnPdf.textContent = 'Xuất PDF';
            }
        });
    };

    /* ---------- chọn hộ ---------- */

    const selectHousehold = (id) => {
        if (!id || id === state.hhId) return;
        state.hhId = id;
        paintRows();
        const url = `#/w/${id}`;
        if (location.hash === url) loadHousehold(id);
        else location.hash = url; // router mount lại view, giữ nguyên mẫu đã chọn
    };

    rows.addEventListener('click', (e) => {
        const b = e.target.closest('.ws-row');
        if (b) selectHousehold(b.dataset.id);
    });
    qInput.addEventListener(
        'input',
        debounce(() => loadList(qInput.value.trim()), 300),
    );
    btnReload.addEventListener('click', () => renderPreview({ force: true }));
    btnPdf.addEventListener('click', exportPdf);

    // Đổi kích thước cửa sổ: preview co giãn theo vùng hiển thị.
    window.addEventListener('resize', () => {
        const f = $('#ws-iframe');
        if (f && document.body.contains(f)) fitPreview(f);
    });

    // Grip: đổi bề rộng vùng nội dung (giữa), lưu lại cho lần sau.
    const grip = $('#ws-grip');
    const setMid = (px) => {
        state.midW = Math.min(520, Math.max(260, px));
        root.style.setProperty('--ws-mid', `${state.midW}px`);
        store.set(K_MIDW, String(state.midW));
        const f = $('#ws-iframe');
        if (f) requestAnimationFrame(() => fitPreview(f));
    };
    setMid(state.midW);
    grip.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        const startX = e.clientX;
        const startW = state.midW;
        const move = (ev) => setMid(startW + (ev.clientX - startX));
        const up = () => {
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', up);
            grip.removeEventListener('pointercancel', up);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up);
        grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        setMid(state.midW + (e.key === 'ArrowRight' ? 24 : -24));
    });

    /* ---------- nạp lần đầu ---------- */

    try {
        const out = await TPL.list({ limit: 60, q: 'Phúc Thọ' });
        state.templates = (out.items || []).filter((t) => t.kind === 'tradition' || t.kind === 'modern');
    } catch (err) {
        state.templates = [];
        toast('Không tải được danh sách mẫu sớ', 'err');
    }
    // Mẫu mặc định: 504 (Phúc Thọ, quốc ngữ) nếu có, không thì mẫu đầu tiên.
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
        paintRows();
        await loadHousehold(state.hhId);
    } else if (!sameView) {
        setStatus('Chọn một hộ để xem sớ.', '');
    }

    return () => {
        if (state.previewAbort) state.previewAbort.abort();
        if (state.listAbort) state.listAbort.abort();
    };
}
