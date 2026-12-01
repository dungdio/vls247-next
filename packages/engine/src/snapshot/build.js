/*
 * Repository: tải dữ liệu cần cho một lần render (qua loader của nguồn) và đóng gói thành snapshot.
 *
 * Vì sao "record" thay vì tự đoán id: render path có nhiều nhánh (tín chủ printable, địa chỉ cúng
 * active, ngạch sớ riêng, thầy cúng…). Cách duy nhất chắc chắn đủ dữ liệu là đi đúng đường render
 * một lần và ghi lại mọi lần đọc. Snapshot vì thế là dữ liệu, không phải suy đoán.
 *
 * Luồng mới:  repository (có DB) → snapshot (JSON) → renderSnapshot (thuần, không DB)
 * Luồng tham chiếu: render legacy (đọc thẳng DB) — giữ để đối chiếu trong quá trình chuyển đổi.
 */
import renderLongso, { formatCellsCRT } from '../../vendor/server/utils/renderls';
import { setLoaders, modelsLoaders } from '../../vendor/server/data/loaders';
import { createRecorder } from './record';
import { encode, decode } from './codec';

// v1 + field `cells` tuỳ chọn: snapshot cũ (không có `cells`) vẫn render y như trước.
export const SNAPSHOT_VERSION = 1;

/**
 * `cells` = override nội dung/style từng ô của MỘT bản sớ (khoá theo cellId, đúng định dạng
 * `cellsConfigRuntime` của engine: `{ [cellId]: { content: { above, update: { after: {qn, nom} }, below, del }, style, anchor } }`).
 *
 * Phải clone mỗi lần render: `validateAndTuningStaticCells` sửa/xoá thẳng trên object này.
 */
const cellsRT = (cells, lang) => formatCellsCRT(structuredClone(decode(cells) || {}), lang);

const renderOptions = ({ lang = 'songngu', isPreview = false, cells = null, printLayout } = {}) => ({
    cellsConfigRT: cellsRT(cells, lang),
    groupPrintingConfig: { printLayout },
    isPreview,
});

/** shape tối thiểu của kết quả engine mà tầng trên dùng */
export const pickOutput = out => ({
    lsname: out.lsname,
    lslang: out.lslang,
    worships: (out.worships || []).map(w => ({ lshtml: w.lshtml, tinchu: w.tinchu })),
});

/**
 * Render một lần qua nguồn dữ liệu thật và trả về cả snapshot lẫn output tham chiếu.
 *
 * @param {object}   options
 * @param {object}   [options.source]  loader nguồn (mặc định: legacy models)
 * @param {string|number} options.longsoId
 * @param {string|number} options.familyId
 * @param {string}   [options.lang]
 * @param {boolean}  [options.isPreview]
 */
export const buildSnapshot = async ({
    source = modelsLoaders,
    longsoId,
    familyId,
    lang = 'songngu',
    isPreview = false,
    cells = null,
    printLayout,
} = {}) => {
    if (longsoId === undefined || longsoId === null) throw new Error('buildSnapshot: thiếu longsoId');
    if (familyId === undefined || familyId === null) throw new Error('buildSnapshot: thiếu familyId');

    const { loaders, records } = createRecorder(source);
    const restore = setLoaders(loaders);
    let output;
    try {
        const opts = renderOptions({ lang, isPreview, cells, printLayout });
        output = await renderLongso(longsoId, familyId, opts.cellsConfigRT, opts.groupPrintingConfig, opts.isPreview);
    } finally {
        restore();
    }

    return {
        snapshot: {
            v: SNAPSHOT_VERSION,
            longsoId: String(longsoId),
            familyId: String(familyId),
            lang,
            cells: encode(cells || {}),
            records,
            ...(printLayout ? { printLayout } : {}),
        },
        output: pickOutput(output),
    };
};
