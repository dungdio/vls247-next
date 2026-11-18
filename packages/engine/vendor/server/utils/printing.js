/**
 * Dịch vụ in ấn từ HTML ra máy in
 */
import PrintersMonitor from './printer';
import HTMLtoPDF from './html2pdf';
import renderWorshipPaper from './renderls';
import {
    loadSettings,
    read as readSoSetings,
    getPaperTypeConfig
} from '../models/SettingsSo';
import { read as readCustomerById } from '../models/KhachHang';
import { renderDanhSachCungLeDauNam, renderDanhSachDangSaoGiaiHan } from './renderds';
import common from './common';
import { PAPER_A3S, PAPER_A4 } from '../vlstpl_engine/constant';
import Logger from './Logger';
import boDau from './vi_no_diacritic_mark';

// const edge = require('edge-js');
// const path = require('path');

/**
 * Danh sách tất cả các máy in đang online (có thể in được)
 * 
 * @param {boolean} refresh lấy về danh sách máy in mới nhất đang online
 */
const getOnlinePrinters = (refresh = false) => {
    Logger.debug('Refresh danh sách máy in online:', refresh);
    if (refresh) {
        return PrintersMonitor.instance.refresh().onlinePrinterNames;
    }
    return PrintersMonitor.instance.onlinePrinterNames;
};

/**
 * Danh sách các máy in đang kết nối với máy tính
 * 
 * @param {boolean} refresh lấy về danh sách máy in mới nhất có kết nối với máy tính
 */
const availablePrinters = (refresh = false) => {
    Logger.debug('Refresh danh sách máy in connected:', refresh);
    if (refresh) {
        return PrintersMonitor.instance.refresh().connectedPrinterNames;
    }
    return PrintersMonitor.instance.connectedPrinterNames;
};

/**
 * Kiểm trả máy in thực sự có online hay không?
 * 
 * @param {string} printerName 
 * @param {*} onlinePrinters array hoặc Set
 */
const isPrinterRealyOnline = (printerName) => {
    const onlinePrintersSet = new Set(getOnlinePrinters());
    return onlinePrintersSet.has(printerName);
};

/**
 * Thực hiện in lòng sớ (đẩy file PDF vào queue chờ in)
 * 
 * Hàm trả về một `Promise` và resolve(boolean) để báo thành công hoặc thất bại khi đẩy PDF vào queue chờ in
 * hoặc ném ra exception khi có lỗi trong quá trình in.
 * 
 * @param {*} worshipId string | ObjectId lòng sớ
 * @param {*} familyId  string | ObjectId hộ gia đình
 * @param {*} cellsCfgRT cấu hình các cell được người dùng chỉnh sửa, nếu không có truyền undefined
 * @param {*} worshipLayoutCfgRT cấu hình layout của lòng sớ (gồm cả cấu hình kích thước cỡ giấy), cấu trúc tham khảo model SettingsSo
 * @param {*} printerName tên máy in sẽ thực hiện tác vụ in
 * @param {*} nCopies số bản copies của lòng sớ được in, mặc định là 1
 */
const printWorshipPaper = async (worshipId, familyId, cellsCfgRT, worshipLayoutCfgRT, printerName, nCopies = 1) => {
    let printerNameSelected;
    try {
        const settings = await loadSettings();
        const { cauHinhIn, dpi, defaultPrinter } = settings;
        const rtDPI = worshipLayoutCfgRT.dpi || dpi;
        if (rtDPI === 0) {
            throw new Error('Chưa nhận được thông tin DPI của client, hiện tại DPI=0 (default)');
        }
        const cauHinhInRT = worshipLayoutCfgRT.cauHinhIn; // cấu hình in runtime
        const printingConfig = { ...cauHinhIn, ...(cauHinhInRT || {}) }; // merge để tìm width*height của file PDF
        const htmlpdfConversion = HTMLtoPDF.instance; // new HTMLtoPDF();
        // thông tin width*height đã được lưu ở đơn vị mm

        // let hohName;
        // try {
        //     hohName = (await readCustomerById(familyId).exec()).headOfHouse().properName.fullname;
        // } catch (e) {
        //     hohName = familyId;
        // }

        const { width, height, paper } = printingConfig;
        Logger.info('Printing configuration:', `dpi=${rtDPI}, w*h =${width.toFixed(1)}x${height.toFixed(1)}mm`);

        Logger.debug('Printing LS - Sinh mã HTML cho lòng sớ');
        // lshtml là một mảng các HTML tương ứng với toàn bộ hoặc từng tín chủ của hộ gia đình
        const { worships, lsname, lslang } = await renderWorshipPaper(worshipId, familyId, cellsCfgRT, worshipLayoutCfgRT, false);

        Logger.debug('Printing LS - Chuyển đổi HTML sang PDF');
        const pdfConversionPromises = worships.map(async ({ lshtml, tinchu }, idx) => {
            const tcName = boDau((tinchu[lslang] || tinchu.qn || ['noname']).join('')).replace(/\s+/g, '_');
            try {
                const pdfFilepath = await htmlpdfConversion.convert(
                    lshtml.html,
                    `${familyId.toString().slice(-5)}-${tcName}`, // hộ gia đình
                    `${worshipId.toString().slice(-5)}-${boDau(lsname).replace(/\s+/g, '_')}.${idx}`, // lòng sớ
                    width,
                    height,
                    [1],
                );
                return pdfFilepath;
            } catch (error) {
                Logger.error('Lỗi khi sinh PDF từ HTML', error);
                return null;
            }
        });
        const pdfFiles = await Promise.all(pdfConversionPromises);
        printerNameSelected = printerName || defaultPrinter;
        if (!isPrinterRealyOnline(printerNameSelected)) {
            const reason = `Máy in ${printerNameSelected} không ONLINE, hãy kiểm tra lại kết nối của máy in với máy tính`;
            Logger.error(reason);
            throw new Error(reason);
        }
        Logger.debug('Printing LS - Đẩy file PDF vào queue chờ in trên máy in', printerNameSelected);
        // đẩy file PDF và queue chờ in hàm trả về true/false, hàm sẽ trả về ngay mà không chờ đợi
        pdfFiles.filter(item => !!item).forEach(pdfFilepath => {
            const success = PrintersMonitor.instance.addPDF2Printer(
                printerNameSelected,
                pdfFilepath,
                common.mm2pixels(width, rtDPI),
                common.mm2pixels(height, rtDPI),
                paper || PAPER_A3S,
                nCopies,
            );
            if (!success) {
                Logger.error(`Có lỗi khi đẩy file ${pdfFilepath} vào hàng đợi chờ in!`);
            }
        });
    } catch (error) {
        PrintersMonitor.instance.addAFailurePrintingTask(printerNameSelected || printerName, {
            reason: error.message,
        }).totalTasks++;
        const reason = `Có lỗi trong quá trình in sớ ${error.lsname || ''}-${error.lslang || ''} (${worshipId}) của hộ gia đình ${familyId}`;
        Logger.error(reason, error);
        throw error;
    }
};

const printDanhSach = async (html, familyId, listName, printerName, nCopies = 1) => {
    let printerNameSelected;
    try {
        const settings = await loadSettings();
        const { dpi, defaultPrinter } = settings;
        const htmlpdfConversion = HTMLtoPDF.instance; // new HTMLtoPDF();
        // const { width, height } = cauHinhIn;
        // FIX Paper size to A4
        const { width, height } = getPaperTypeConfig(PAPER_A4);
        Logger.info('printDanhSach configuration:', `dpi=${dpi}, w*h =${width}x${height}mm(A4)`);
        Logger.debug('Printing DS - Chuyển đổi HTML sang PDF');
        const pdfFilepath = await htmlpdfConversion.convert(
            html,
            `family-${familyId}`, // hộ gia đình
            listName,
            width,
            height,
            null // print all
        );
        printerNameSelected = printerName || defaultPrinter;
        if (!isPrinterRealyOnline(printerNameSelected)) {
            const reason = `Máy in ${printerNameSelected} không ONLINE, hãy kiểm tra lại kết nối của máy in với máy tính`;
            Logger.error(reason);
            throw new Error(reason);
        }
        Logger.debug('Printing DS - Đẩy file PDF vào queue chờ in');
        // đẩy file PDF và queue chờ in hàm trả về true/false, hàm sẽ trả về ngay mà không chờ đợi
        return PrintersMonitor.instance.addPDF2Printer(
            printerNameSelected,
            pdfFilepath,
            common.mm2pixels(width, dpi),
            common.mm2pixels(height, dpi),
            PAPER_A4, // danh sách thì mặc định in cỡ A4
            nCopies,
        );
    } catch (error) {
        PrintersMonitor.instance.addAFailurePrintingTask(printerNameSelected || printerName, {
            reason: error.message,
        }).totalTasks++;
        const reason = `Có lỗi trong quá trình in danh sách ${listName} của hộ gia đình ${familyId}`;
        Logger.error(reason, error);
        throw error;
    }
};

export const printDanhSachCungLeDauNam = async (listFamiliesId, printerName, nCopies) => {
    const html = await renderDanhSachCungLeDauNam(listFamiliesId);
    const [familyId] = listFamiliesId;
    return printDanhSach(html, familyId, 'DanhSachCungLeDauNam', printerName, nCopies);
};

export const printDanhSachDangSaoGiaiHan = async (listFamiliesId, printerName, nCopies) => {
    const html = await renderDanhSachDangSaoGiaiHan(listFamiliesId);
    const [familyId] = listFamiliesId;
    return printDanhSach(html, familyId, 'DanhSachDangSaoGiaiHan', printerName, nCopies);
};

// export const startPrint = (files, printerName, paperSize, copies) => {
//     const result = [];
//     const printingFiles = files || [];
//     for (let i = 0; i < printingFiles.length; i++) { 
//         const print = edge.func({
//             assemblyFile: path.join(process.env.PRINTER_DLL_DIR || path.join(__dirname, '..', 'lib'), 'printer.dll'),
//             typeName: 'Vls.Printer.Printing',
//         });
//         Logger.debug('[EDGE-JS] printing file:', printingFiles[i]);
//         print({
//             pathName: printingFiles[i],
//             printerName,
//             paperSize,
//             copies: copies || 1,
//         }, function (error, printingStatus) {
//             if (error) {
//                 Logger.error('Lib Edge printing error:', error);
//                 throw error;
//             }
//             result.push(printingStatus);
//         });
//     }
//     return result;
// };

export default {
    printWorshipPaper,
    getOnlinePrinters,
    availablePrinters,
};
