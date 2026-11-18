/**
 * @vls/engine — adapter tối thiểu quanh engine render đã port từ bản cũ.
 *
 * Hợp đồng (giữ nguyên để golden test và các phase sau dựa vào):
 *   init(uri)                         -> nối MongoDB + load từ điển
 *   render(longSoId, familyId, opts)  -> { lsname, lslang, worships:[{ lshtml, tinchu }] }
 *   describe(lshtml)                  -> { kind, pages, htmlLength }
 *   disconnect()
 *
 * ponytail: engine hiện vẫn đọc DB qua model mongoose của bản cũ (chưa inject repo).
 * Việc tách DB ra khỏi engine làm ở P1, golden test hiện tại là lưới an toàn cho refactor đó.
 */
import mongoose from 'mongoose';
import renderLongso, { formatCellsCRT } from '../vendor/server/utils/renderls';
import Translator from '../vendor/server/translator/general';

export const init = async (uri) => {
    await mongoose.connect(uri, {
        useNewUrlParser: true,
        bufferCommands: true,
        autoIndex: false,
        poolSize: 3,
        connectTimeoutMS: 15000,
        family: 4,
    });
    await Translator.instance.loadDict();
    return true;
};

export const disconnect = () => mongoose.disconnect();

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

export default { init, render, describe, disconnect };
