/**
 * @vls/engine — adapter tối thiểu quanh engine render đã port từ bản cũ.
 *
 * Hợp đồng:
 *   init({ access, dictSource })      -> bơm nguồn dữ liệu + load từ điển
 *   render(longSoId, familyId, opts)  -> { lsname, lslang, worships:[{ lshtml, tinchu }] }
 *   describe(lshtml)                  -> { kind, pages, htmlLength }
 *
 * Engine KHÔNG mở kết nối database, KHÔNG biết URI. Caller (API, script, test)
 * tự tạo kết nối rồi truyền `access` (13 hàm đọc dữ liệu — xem vendor/server/data/access.js).
 */
import renderLongso, { formatCellsCRT } from '../vendor/server/utils/renderls';
import Translator from '../vendor/server/translator/general';
import { setAccess, getAccess, ACCESS_KEYS } from '../vendor/server/data/access';

export { ACCESS_KEYS, getAccess };

const REQUIRED = ACCESS_KEYS;

export const init = async ({ access, dictSource } = {}) => {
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

export const render = async (longSoId, familyId, { lang = 'songngu', isPreview = false } = {}) => {
    const cellsCfgRT = formatCellsCRT({}, lang);
    const out = await renderLongso(longSoId, familyId, cellsCfgRT, {}, isPreview);
    return {
        lsname: out.lsname,
        lslang: out.lslang,
        worships: (out.worships || []).map(w => ({ lshtml: w.lshtml, tinchu: w.tinchu })),
    };
};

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
 * Lấy chuỗi HTML thật từ kết quả engine (sớ truyền thống trả {html, meta…},
 * sớ hiện đại trả string thuần).
 */
export const html = (lshtml) => {
    if (!lshtml) return '';
    if (typeof lshtml === 'string') return lshtml;
    if (Array.isArray(lshtml)) return lshtml.map(html).join('');
    return typeof lshtml.html === 'string' ? lshtml.html : '';
};

export default { init, render, describe, html };
