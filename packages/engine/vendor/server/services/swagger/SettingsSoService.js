import { read, update, getPaperTypeConfig } from '../../models/SettingsSo';
import { convertTen } from '../../utils/common';
import { loadDictSao, update as updateSao } from '../../models/Sao';
import constants from '../../constants/models';
import printing from '../../utils/printing';
import Translator from '../../translator/general';
import { clearCachedExceptKeys } from '../../caching/simplecached';
import Logger from '../../utils/Logger';

const { getOnlinePrinters, availablePrinters } = printing;

export const getSettingsSo = async () => {
    const settings = await read();
    const {
        isHienNgachSoRieng,
        isTranslateNumber,
        // printingPriority,
        // capitalize,
        // isPrintAllInOne,
        // isHienBanMenhSinh,
        // isHienHanhCanh,
        // isHienTinhQuan,
        // isHienBatQuai,
        // isHienVanHan,
        // isNgatDongTinChu,
        // isInSoTrong,
        // isInDauNghachSoRieng,
        // isHienXungHo,
        // isDiaChiNuocNgoai,
        // isHienTenGiaChu,
        // isHienTenSo,
        // isInNamCung,
        // isInThangCung,
        // isInNgayCung,
        // isRutGonDiaChi,
        // isRutGonSaoTuoi,
        // isHienTenRutGon,
        isHienHuongDanSuDung,
        isGiuNguyenTuChuaDich,
        ngayCungMacDinh,
        gioCungMacDinh,
        noiCungMacDinh,
        cauHinhIn,
        fontChuMacDinh,
        // isTinChuShortForm,
        // isNgatDongDiaChi,
        loaiThayCung,
        tenThayCung,
        dpi,
        defaultPrinter,
        // isNgatDongGiaTien,
    } = settings;
    const { m, d, y } = ngayCungMacDinh;
    const thayCungNom = await settings.translateThayCung().catch(ex => ({ error: ex.message }));
    const tenThayCungObject = (thayCungNom && thayCungNom.tenThayCung && thayCungNom.tenThayCung.length && !thayCungNom.error) ? convertTen(thayCungNom.tenThayCung) : undefined;
    // console.log(thayCungNom);
    const {
        paper, width, height, top, bottom, left, right, cpc, globalPadding, flexDirection, columnDisplay, cpcsn, cpcqn, printingPriority, capitalize
    } = cauHinhIn;
    const { fontFamily, fontSize } = fontChuMacDinh;
    return {
        hienThiSo: {
            // isPrintAllInOne,
            // isHienBanMenhSinh,
            // isHienHanhCanh,
            // isHienTinhQuan,
            // isHienBatQuai,
            // isHienVanHan,
            // isNgatDongTinChu,
            // isInSoTrong,
            // isInDauNghachSoRieng,
            // isHienXungHo,
            // isDiaChiNuocNgoai,
            // isHienTenGiaChu,
            // isHienTenSo,
            // isInNamCung,
            // isInThangCung,
            // isInNgayCung,
            // isRutGonDiaChi,
            // isRutGonSaoTuoi,
            // isHienTenRutGon,
            isHienHuongDanSuDung,
            isGiuNguyenTuChuaDich,
            isHienNgachSoRieng,
            isTranslateNumber,
            printingPriority,
            capitalize
            // isTinChuShortForm,
            // isNgatDongDiaChi,
            // isNgatDongGiaTien,
        },
        thayCung: {
            loaiThayCung,
            tenThayCung,
        },
        thongTinCung: {
            ngayCungMacDinh: `${d}-${m}-${y}`,
            gioCungMacDinh: gioCungMacDinh || undefined,
            noiCungMacDinh: noiCungMacDinh || undefined,
        },
        cauHinhIn: {
            paper,
            width,
            height,
            top,
            bottom,
            left,
            right,
            cpc,
            cpcsn,
            cpcqn,
            globalPadding,
            flexDirection,
            columnDisplay: columnDisplay === 'flex'
        },
        fontChuMacDinh: { fontFamily, fontSize },
        thayCungNom: {
            loaiThayCung: thayCungNom.loaiThayCung,
            tenThayCung: tenThayCungObject,
        },
        dpi,
        defaultPrinter,
    };
};

export const saveSettingsSo = async (settings) => {
    const {
        hienThiSo,
        thayCung,
        thongTinCung,
        cauHinhIn = {},
        fontChuMacDinh,
        dpi,
        defaultPrinter,
    } = settings;
    const {
        // isPrintAllInOne,
        // isHienBanMenhSinh,
        // isHienHanhCanh,
        // isHienTinhQuan,
        // isHienBatQuai,
        // isHienVanHan,
        // isNgatDongTinChu,
        // isInSoTrong,
        // isInDauNghachSoRieng,
        // isHienXungHo,
        // isDiaChiNuocNgoai,
        // isHienTenGiaChu,
        // isHienTenSo,
        // isInNamCung,
        // isInThangCung,
        // isInNgayCung,
        // isRutGonDiaChi,
        // isRutGonSaoTuoi,
        // isHienTenRutGon,
        isHienHuongDanSuDung,
        isGiuNguyenTuChuaDich,
        isHienNgachSoRieng,
        isTranslateNumber,
        printingPriority,
        capitalize
        // isTinChuShortForm,
        // isNgatDongDiaChi,
        // isNgatDongGiaTien,
    } = hienThiSo || {};
    const {
        ngayCungMacDinh,
        gioCungMacDinh,
        noiCungMacDinh,
    } = thongTinCung || {};
    const {
        loaiThayCung,
        tenThayCung
    } = thayCung || {};

    let ngayCungDB;
    if (ngayCungMacDinh) {
        const [dd, mm, yyyy] = ngayCungMacDinh.split('-');
        ngayCungDB = {
            d: dd, m: mm, y: yyyy
        };
    }

    if (cauHinhIn.paper && cauHinhIn.paper !== 'option') {
        const { width, height } = getPaperTypeConfig(cauHinhIn.paper);
        cauHinhIn.width = width;
        cauHinhIn.height = height;
        //     cauHinhIn.top = common.mm2pixels(cauHinhIn.top, dpi);
        //     cauHinhIn.bottom = common.mm2pixels(cauHinhIn.bottom, dpi);
        //     cauHinhIn.left = common.mm2pixels(cauHinhIn.left, dpi);
        //     cauHinhIn.right = common.mm2pixels(cauHinhIn.right, dpi);
        cauHinhIn.columnDisplay = cauHinhIn.columnDisplay ? 'flex' : 'block';
    }
    if (printingPriority) {
        cauHinhIn.printingPriority = printingPriority;
    }
    if (capitalize) {
        cauHinhIn.capitalize = capitalize;
    }

    await update({
        // isTinChuShortForm,
        // isNgatDongDiaChi,
        // isPrintAllInOne,
        // isHienBanMenhSinh,
        // isHienHanhCanh,
        // isHienTinhQuan,
        // isHienBatQuai,
        // isHienVanHan,
        // isNgatDongTinChu,
        // isInSoTrong,
        // isInDauNghachSoRieng,
        // isHienXungHo,
        // isDiaChiNuocNgoai,
        // isHienTenGiaChu,
        // isHienTenSo,
        // isInNamCung,
        // isInThangCung,
        // isInNgayCung,
        // isRutGonDiaChi,
        // isRutGonSaoTuoi,
        // isHienTenRutGon,
        isHienHuongDanSuDung,
        isGiuNguyenTuChuaDich,
        isHienNgachSoRieng,
        isTranslateNumber,
        // printingPriority,
        // capitalize,
        loaiThayCung,
        tenThayCung,
        ngayCungMacDinh: ngayCungDB,
        gioCungMacDinh,
        noiCungMacDinh,
        cauHinhIn,
        fontChuMacDinh,
        dpi,
        defaultPrinter,
        // isNgatDongGiaTien
    });

    const nDeletedKeys = clearCachedExceptKeys('settings');
    Logger.debug('Đã xóa', nDeletedKeys, 'keys khỏi cached!');

    // đọc lại để có thông tin dịch họ tên thầy cúng
    return getSettingsSo();
    // return newSettingSo;
};

const handleSao = (sao) => {
    const { _id, qn, saoType } = sao;
    return { id: _id, name: qn, isXau: saoType === constants.SAO_KIND[0] };
};

export const getListSao = async () => {
    const saos = await loadDictSao().exec();
    return saos.map(handleSao);
};

export const saveSaoXau = async (body) => {
    const { id, isXau } = body;
    try {
        await updateSao(id, undefined, undefined, constants.SAO_KIND[isXau ? 0 : 1]).exec();
        Translator.instance.noticeSubDictChanged({ sao: true });

        const nDeletedKeys = clearCachedExceptKeys('settings');
        Logger.debug('Đã xóa', nDeletedKeys, 'keys khỏi cached!');

        return true;
    } catch (error) {
        console.log(error);
        return false;
    }
};

export const getListOnlinePrinters = (refresh) => getOnlinePrinters(refresh);

export const getAllPrinters = (refresh) => availablePrinters(refresh);
