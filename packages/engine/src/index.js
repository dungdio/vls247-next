/**
 * @vls/engine — adapter tối thiểu quanh engine render đã port từ bản cũ.
 *
 * Hợp đồng:
 *   init({ access, dictSource })            -> bơm nguồn dữ liệu + load từ điển
 *   render(longSoId, familyId, opts)        -> render legacy (đọc DB qua `access`)
 *   buildSnapshot({...})                    -> { snapshot, output } — repository đóng gói dữ liệu
 *   renderSnapshot(snapshot, opts)          -> render thuần từ snapshot (không chạm DB)
 *   describe(lshtml)                        -> { kind, pages, htmlLength }
 *   html(lshtml)                            -> chuỗi HTML thật
 *
 * Engine KHÔNG mở kết nối database, KHÔNG biết URI. Caller (API, script, test) tự tạo kết nối
 * rồi truyền `access` (13 hàm đọc dữ liệu — xem vendor/server/data/access.js).
 */
import renderLongso, { formatCellsCRT } from '../vendor/server/utils/renderls';
import Translator from '../vendor/server/translator/general';
import Engine from '../vendor/server/vlstpl_engine/engine';
import { sao as tinhSao, vanHan as tinhVanHan, cungMenh as tinhCungMenh, age as tinhTuoi } from '../vendor/server/data/methods/TinChu';
import { setAccess, getAccess, ACCESS_KEYS } from '../vendor/server/data/access';
import { setLoaders } from '../vendor/server/data/loaders';
import { snapshotLoaders } from './snapshot/record';
import { decode } from './snapshot/codec';
import { buildSnapshot as recordSnapshot, pickOutput, SNAPSHOT_VERSION } from './snapshot/build';
import common from '../vendor/server/utils/common';

export { ACCESS_KEYS, getAccess, SNAPSHOT_VERSION };
export { encode, decode, assertJsonSafe } from './snapshot/codec';export { SnapshotMissingError, snapshotLoaders } from './snapshot/record';
// dùng cho test/probe: thay nguồn dữ liệu (modelsLoaders = bản đọc DB mặc định)
export { setLoaders, getLoaders, modelsLoaders } from '../vendor/server/data/loaders';

// The legacy render core changes shared loaders and a shared inspection hook.
let renderTail = Promise.resolve();
const runRender = (work) => {
    const result = renderTail.then(work);
    renderTail = result.catch(() => {});
    return result;
};

export const buildSnapshot = (opts) => runRender(() => recordSnapshot(opts));

const REQUIRED = ACCESS_KEYS;

export const init = async ({ access, dictSource } = {}) => {
    // Hệ thống mới không bao giờ ghi ngược style override vào template dùng chung
    // (override theo hộ nằm ở collection soOverrides, áp lúc render).
    Engine.instance.allowTemplateWrite = false;
    if (access) {
        const missing = REQUIRED.filter(k => typeof access[k] !== 'function');
        if (missing.length) {
            throw new Error(`access thiếu hàm: ${missing.join(', ')}`);
        }
        setAccess(access);
    }
    if (dictSource) Translator.instance.setDictSource(dictSource);
    await Translator.instance.loadDict();
    return true;
};

const renderCore = async (longSoId, familyId, { lang = 'songngu', isPreview = false, cells = null } = {}) => {
    const cellsCfgRT = formatCellsCRT(structuredClone(cells || {}), lang);
    const out = await renderLongso(longSoId, familyId, cellsCfgRT, {}, isPreview);
    return pickOutput(out);
};

export const render = (...args) => runRender(() => renderCore(...args));

/**
 * Render thuần từ snapshot: mọi dữ liệu lấy trong `snapshot.records`, không truy vấn DB.
 * Thiếu dữ liệu -> SnapshotMissingError (không render ra bản thiếu).
 * `cells` (override nội dung ô) ưu tiên tham số truyền vào, sau đó `snapshot.cells`.
 */
const renderFrozen = async (snapshot, { longsoId, familyId, lang, isPreview = false, cells } = {}) => {
    if (!snapshot || !snapshot.records) throw new Error('renderSnapshot: snapshot không hợp lệ');
    if (snapshot.v !== SNAPSHOT_VERSION) {
        throw new Error(`renderSnapshot: snapshot version ${snapshot.v} không hỗ trợ (cần ${SNAPSHOT_VERSION})`);
    }
    const id = longsoId !== undefined ? longsoId : snapshot.longsoId;
    const family = familyId !== undefined ? familyId : snapshot.familyId;
    const cellLang = lang || snapshot.lang || 'songngu';
    const cellOverrides = cells !== undefined ? cells : snapshot.cells;

    const restore = setLoaders(snapshotLoaders(snapshot.records));
    try {
        const cellsRT = formatCellsCRT(structuredClone(decode(cellOverrides || {})), cellLang);
        const out = await renderLongso(id, family, cellsRT, { printLayout: snapshot.printLayout }, isPreview);
        return pickOutput(out);
    } finally {
        restore();
    }
};

export const renderSnapshot = (...args) => runRender(() => renderFrozen(...args));

export const describe = (lshtml) => {
    if (!lshtml) return { kind: 'null', pages: 0, htmlLength: 0 };
    if (typeof lshtml === 'string') return { kind: 'string', pages: 1, htmlLength: lshtml.length };
    if (Array.isArray(lshtml)) {
        return { kind: 'array', pages: lshtml.length, htmlLength: lshtml.join('').length };
    }
    const html = typeof lshtml.html === 'string' ? lshtml.html : null;
    return {
        kind: html ? 'html+meta' : 'object',
        pages: html ? 1 : Object.keys(lshtml).length,
        htmlLength: html ? html.length : JSON.stringify(lshtml).length,
    };
};

/**
 * Liệt kê các ô chữ của một lần render (để UI sửa chữ trên sớ).
 *
 * Chỉ sớ `tradition` mới áp được override nội dung ô (engine: validateAndTuningStaticCells),
 * nên `editable` = false với các sớ `modern`.
 *
 * Kết quả: `{ worships: [{ name, lang, kind, editable, cells: [{ id, qn, nom, static }] }] }`
 * `id` = chỉ số ô trong `cellsConfigRuntime` — chính là khoá mà PUT override dùng.
 */
export const inspectCells = ({ longsoId, familyId, lang = 'songngu', isPreview = true, cells = null } = {}) => runRender(async () => {
    if (longsoId === undefined || longsoId === null) throw new Error('inspectCells: thiếu longsoId');
    if (familyId === undefined || familyId === null) throw new Error('inspectCells: thiếu familyId');

    const engine = Engine.instance;
    const previousHook = engine.cellsHook;
    const collected = [];
    engine.cellsHook = (lsData, vlstpl) => {
        const list = (vlstpl && vlstpl.cells) || [];
        collected.push({
            name: lsData && lsData.name,
            lang: lsData && lsData.lang,
            kind: lsData && lsData.kind,
            editable: lsData && lsData.kind === 'tradition',
            cells: list.map((cell, index) => ({
                id: index,
                qn: (cell && cell.qn && cell.qn.word) || '',
                nom: (cell && cell.nom && cell.nom.word) || '',
                static: !!(cell && (cell.isStatic || cell.isFaked)),
            })),
        });
    };
    try {
        await renderCore(longsoId, familyId, { lang, isPreview, cells });
    } finally {
        engine.cellsHook = previousHook || null;
    }
    return { worships: collected };
});

/**
 * Sao / hạn / bát quái của một tín chủ.
 *
 * Dùng đúng ba hàm mà bản sớ dùng (`data/methods/TinChu.js`) nên số hiển thị trên UI
 * luôn khớp với số engine đưa vào sớ — không viết lại công thức ở tầng API.
 * Trả `null` khi thiếu giới tính / ngày sinh (engine cũng bỏ trống trong trường hợp đó).
 */
export const astro = async (tinchuId) => {
    const q = getAccess().readTinchuPopById(tinchuId);
    const doc = q && typeof q.exec === 'function' ? await q.exec() : await q;
    if (!doc) return null;
    const safe = (p) => Promise.resolve(p).catch(() => null);
    const [s, h, c] = await Promise.all([safe(tinhSao(doc)), safe(tinhVanHan(doc)), safe(tinhCungMenh(doc))]);
    // legacy trả chuỗi thường ('la hầu'); hiển thị cho người dùng thì viết hoa đầu.
    const word = (v) => (typeof v === 'string' && v ? v.charAt(0).toUpperCase() + v.slice(1) : null);
    return { tuoiMu: tinhTuoi(doc, true) || null, sao: word(s), han: word(h), batQuai: word(c) };
};

/**
 * Tách họ tên theo đúng luật của bản gốc (`common.parseProperNoun`) — form gốc chỉ có
 * MỘT ô "Họ tên", engine mới là nơi quyết định họ/đệm/tên.
 */
export const parseFullName = (fullNameText) => {
    const [surname, midname, lastname] = common.parseProperNoun(String(fullNameText || ''));
    return { surname: surname || '', midname: midname || '', lastname: lastname || '' };
};

/** Ghép lại họ tên đầy đủ từ cấu trúc properName. */
export const fullNameOf = (properName = {}) => [properName.surname, properName.midname, properName.lastname]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');

/**
 * Lấy chuỗi HTML thật từ kết quả engine (sớ truyền thống trả {html, meta…},
 * sớ hiện đại trả string thuần).
 */
export const html = (lshtml) => {
    if (!lshtml) return '';
    if (typeof lshtml === 'string') return lshtml;
    if (Array.isArray(lshtml)) return lshtml.map(html).join('');
    return typeof lshtml.html === 'string' ? lshtml.html : '';
};

export default { init, render, renderSnapshot, buildSnapshot, inspectCells, astro, describe, html, parseFullName, fullNameOf };
