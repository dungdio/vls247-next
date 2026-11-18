import filter from 'lodash/filter';
import size from 'lodash/size';
// import util from 'util';
import renderLongso, { loadConfigDefault, formatCellsCRT, estimateNoWorshipsRendered } from '../../utils/renderls';
import commonUtils, { getTenQuocNgu, convertAddress, worshipShortUId } from '../../utils/common';
import { getDataById as getDataTinChuById } from './TinChuService';
import { getDataById as getDataGiaTienById } from './GiaTienService';
import { read as readKH, getOldestCustomerId } from '../../models/KhachHang';
import VlsTplEngine from '../../vlstpl_engine/engine';
import { read as readLongsoById } from '../../models/LongSo';
import { sampleDataSo } from '../../constants/render';
import Logger from '../../utils/Logger';
import { saveToCache, readFromCache, clearCachedExceptKeys } from '../../caching/simplecached';
import Engine from '../../vlstpl_engine/engine';


const hashCode = obj => worshipShortUId('template', 'preview', JSON.stringify(obj || {}));

/**
 * Render khi in lòng sớ
 * @param {*} body
 */
const renderWorship = async (longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime = {}, fresh = false, lsOrderNo = 0, isPreview = false) => {
    const ttl = Number.parseInt(process.env.RENDER_TEMPLATE_CACHED_TTL || 300, 10);
    const suffix = size(contentLayoutRuntime) ? hashCode(contentLayoutRuntime) : '';
    const cachedKey = `${familyId}.${longSoId}.${lsOrderNo}.${suffix}`;
    // Logger.error('key', cachedKey);
    let longsoResult = readFromCache(cachedKey);
    const forced = fresh || !!size(contentLayoutRuntime);
    if (forced || longsoResult === undefined) {
        forced || Logger.debug('Cached miss!', `key: ${cachedKey}!`, 'bắt đầu quá trình render lại lòng sớ');
        const { worships, lsname, lslang } = await renderLongso(longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime, isPreview);
        (worships || []).forEach(({ lshtml, tinchu }) => {
            // mỗi phần tử lshtml là một object { html: "...", metaBundle: {...}} tham khảo hàm constructHTML file template.js
            // const tcName = (tinchu[lslang] || tinchu.qn || []).join('');
            const key = `${familyId}.${longSoId}.${lsOrderNo}.${suffix}`;
            const datum = {
                lshtml: lshtml.html, lsid: longSoId, lsname, lslang
            };
            if (!saveToCache(key, datum, ttl)) {
                Logger.warn(`Có lỗi khi thực hiện caching mã HTML của sớ ${lsname} - ${lslang}`);
            }
        });
    }

    longsoResult = readFromCache(cachedKey);

    return longsoResult;
};


export const renderTemplate = async (body) => {
    const {
        lsOrderNo = 0, longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime = {}, fresh = false
    } = body;
    const result = await renderWorship(longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime, fresh, lsOrderNo);
    return result;
};


// export const getTemplate = (key) => {
//     const longso = readFromCache(key);
//     if (longso) {
//         // cấu trúc longso = { lsid, lshtml, lsname, lslang }
//         return longso;
//     }
//     throw new Error('Lòng sớ không còn được cached, vui lòng thực hiện lại các bước sinh lại lòng sớ');
// };

const handleGiaQuyenCungLe = (tinChu) => {
    const { tenNom, hoh } = tinChu;
    const ten = tenNom ? getTenQuocNgu(tenNom) : null;
    return { ten, hoh };
};

const handleGiaTien = (giaTien) => {
    const { tenGiaTien, anTang } = giaTien;
    const { qn } = anTang ? convertAddress(anTang) : {};
    return { tenGiaTien, noiAnTang: qn };
};

const handleDanhSachCungLe = async (familyId) => {
    const thongTinKhachHang = await readKH(familyId)
        .select({ address: 1, giaQuyen: 1, cacGiaTien: 1 })
        .exec();
    const {
        address, cacGiaTien, giaQuyen
    } = thongTinKhachHang;
    // console.log(util.inspect(cacGiaTien, false, null));
    // console.log(util.inspect(giaQuyen, false, null));
    const [thongTinCacGiaQuyen, thongTinCacGiaTien] = await Promise.all([
        Promise.all(giaQuyen.map(getDataTinChuById)),
        Promise.all(cacGiaTien.map(getDataGiaTienById))
    ]);
    const handledGiaQuyen = thongTinCacGiaQuyen.map(handleGiaQuyenCungLe);
    const handledGiaTien = thongTinCacGiaTien.map(handleGiaTien);
    const [chuHo] = filter(handledGiaQuyen, tinChu => tinChu.hoh);
    return {
        address,
        hostName: chuHo ? chuHo.ten : null,
        giaQuyen: handledGiaQuyen,
        giaTien: handledGiaTien,
    };
};

const handleGiaQuyenDangSao = (tinChu) => {
    const {
        tenNom, hoh, sao, han, batQuai, tuoiAm, namAm
    } = tinChu;
    const ten = tenNom ? getTenQuocNgu(tenNom) : null;
    return {
        ten, hoh, sao, han, batQuai, tuoiAm, namAm
    };
};

const handleDanhSachDangSao = async (familyId) => {
    const thongTinKhachHang = await readKH(familyId)
        .select({ address: 1, giaQuyen: 1 })
        .exec();
    const { address, giaQuyen } = thongTinKhachHang;
    // console.log(util.inspect(cacGiaTien, false, null));
    // console.log(util.inspect(giaQuyen, false, null));
    const [thongTinCacGiaQuyen] = await Promise.all([
        Promise.all(giaQuyen.map(getDataTinChuById)),
    ]);
    const handledGiaQuyen = thongTinCacGiaQuyen.map(handleGiaQuyenDangSao);
    const [chuHo] = filter(handledGiaQuyen, tinChu => tinChu.hoh);
    return {
        address,
        hostName: chuHo ? chuHo.ten : null,
        giaQuyen: handledGiaQuyen,
    };
};

export const renderCungLeDauNam = async (body) => {
    const familiesId = body;
    return Promise.all(familiesId.map(handleDanhSachCungLe));
};

export const renderDangSaoGiaiHan = async (body) => {
    const familiesId = body;
    return Promise.all(familiesId.map(handleDanhSachDangSao));
};

/**
 * Render khi preview mẫu sớ
 * @param {*} body
 */
// export const renderMauSo = async (body) => {
//     const {
//         mauSoId, cellsConfigRuntime, flexDirection
//     } = body;
//     // const engine = VlsTplEngine.instance;
//     const [
//         {
//             template, lang, name, kind, placeholders
//         },
//         { printingConfig, contentLayout }
//     ] = await Promise.all([
//         readLongsoById(mauSoId).select({
//             template: 1,
//             lang: 1,
//             name: 1,
//             kind: 1,
//             placeholders: 1
//         }).exec(),
//         loadConfigDefault()
//     ]);
//     const cellsCfgRT = formatCellsCRT(cellsConfigRuntime, lang);
//     const sampleDataSoByLang = mapValues(sampleDataSo, item => {
//         const value = item[lang];
//         if (value) return { [lang]: value };
//         return item;
//     });
//     const { dpi } = contentLayout;
//     const printingConfigRT = {
//         ...printingConfig,
//         ...{
//             width: commonUtils.mm2pixels(printingConfig.width, dpi),
//             height: commonUtils.mm2pixels(printingConfig.height, dpi),
//             top: commonUtils.mm2pixels(printingConfig.top, dpi),
//             bottom: commonUtils.mm2pixels(printingConfig.bottom, dpi),
//             left: commonUtils.mm2pixels(printingConfig.left, dpi),
//             right: commonUtils.mm2pixels(printingConfig.right, dpi),
//             flexDirection,
//         }
//     };
//     Logger.debug('Mẫu sớ', mauSoId, 'được render với cấu hình runtime', printingConfigRT);
//     const htmlLongso = await VlsTplEngine.instance.genLsHTML({
//         template, longsoId: mauSoId, name, lang, kind, placeholders
//     }, sampleDataSoByLang, cellsCfgRT, printingConfigRT, true);
//     return {
//         lshtml: htmlLongso,
//         lsname: name,
//         lslang: lang,
//     };
// };

export const renderMauSo = async (body) => {
    const {
        mauSoId, cellsConfigRuntime, flexDirection
    } = body;
    let familyId = readFromCache('sampleCustomerId');
    if (!familyId) {
        try {
            const customer = await getOldestCustomerId();
            familyId = customer._id.toString();
        } catch (error) {
            throw new Error('Không thể hiển thị mẫu sớ do database không có dữ liệu hộ gia đình nào');
        }
        saveToCache('sampleCustomerId', familyId, 0);
    }
    const result = await renderWorship(mauSoId, familyId, cellsConfigRuntime, {}, true, 0, true);
    return result;
};

export const measureTemplateNum = async ({ shortUIDlongSos, familyIds }) => {
    // giải phóng tài nguyên RAM nếu engine đang giữ quá nhiều RAM
    Engine.instance.freeMemory();
    const dataEstimated = await estimateNoWorshipsRendered(familyIds, shortUIDlongSos);
    return dataEstimated.total;
};
