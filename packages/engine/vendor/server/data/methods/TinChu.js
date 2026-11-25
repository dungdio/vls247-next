/*
 * Sinh tự động từ models/TinChu.js bằng scripts/dev/extract-methods.mjs.
 * Bản thuần (plain-data) của các schema method: tham số đầu là `doc` — object thường,
 * có thể là kết quả JSON round-trip, KHÔNG cần Mongoose Document.
 * Không sửa tay: sửa model rồi chạy lại script.
 */
import { isObjectRef, toPlain } from '../helpers';
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import concat from 'lodash/concat';
import range from 'lodash/range';
import join from 'lodash/join';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import toUpper from 'lodash/toUpper';
import isString from 'lodash/isString';
import TenRieng from '../../models/TenRieng';
import NgaySinh from '../../models/Date';
import {
    addNew as addNewHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh,
    read as readHoGiaDinh
} from '../../models/KhachHang';
import common from '../../utils/common';
import { ensureObjectId } from '../../utils/model';
import Translator from '../../translator/general';
import useES from '../../plugins/es/vlses';
import Logger from '../../utils/Logger';
import { TINCHU_DONG, TINCHU_BANG } from '../../constants/common';

const isMale = (gender) => (gender === 'nam' || gender === 'tăng');

export function fullname(doc) {

    const { properName } = doc;
    return properName ? toUpper(properName.fullname) : 'KHÔNG TÊN';

}

export async function translateNgachSo(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tc = doc;
    const { ngachSoRieng } = tc;

    if (isObjectRef(ngachSoRieng)) {
        Logger.debug(`bỏ qua không dịch ngạch sớ ${ngachSoRieng}, để fix vấn đề này bạn cần gọi hàm populate trước`);
    } else if (ngachSoRieng) {
        const { _id, nsType, nsName } = ngachSoRieng;
        const cate = `ngachso.${nsType}`;
        const ngachsoTranslationPromise = await Translator.instance.lookupWord(_id, cate, lang);
        ngachsoTranslationPromise.name = nsName;
        return ngachsoTranslationPromise;
    }
    return null;

}

export function translateProperName(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    if (tinchu.properName) {
        const { surname, midname, lastname } = tinchu.properName;
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`tín chủ này chưa được nhập tên, tạm gọi là ${fullname(tinchu)} (${tinchu._id})`));

}

export function translateXungHo(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const obj = tinchu.xungHo;

    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin xưng hô trả về null

    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin xưng hô của tín chủ'));
    } else if (obj) {
        return Promise.resolve(obj);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin xưng hô của tín chủ ${fullname(tinchu)} (${tinchu._id})`));

}

export function translateGender(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const obj = tinchu.gender;

    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính

    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        return Promise.resolve(obj);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin giới tính của tín chủ ${fullname(tinchu)} (${tinchu._id})`));

}

export function translatePhapDanh(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const { phapDanh } = tinchu;

    if (!phapDanh) return Promise.resolve(null); // không có thông tin pháp danh trả về null

    if (phapDanh) {
        const [surname, midname, lastname] = common.parseProperNoun(phapDanh);
        // return Translator.instance.translateText(phapDanh);
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin pháp danh của tín chủ ${fullname(tinchu)} (${tinchu._id})`));

}

export function translateSao(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    return new Promise((resolve, reject) => {
        sao(tinchu).then(
            whichSao => {
                if (!whichSao) {
                    resolve(null); // không có thông tin sao
                    return;
                }
                Translator.instance.translateWord(whichSao, 'sao')
                    .then(res => {
                        if (!isEmpty(res)) {
                            resolve(res[0]);
                        } else {
                            // xẩy ra khi tín chủ có tuổi < 10 hoặc > 90 nên không tính được sao
                            reject(new Error(`không dịch được sao "${whichSao}" sang chữ Nôm`));
                        }
                    })
                    .catch(err => reject(err));
            },
            somethingWrong => reject(somethingWrong)
        );
    });

}

export function translateVanHan(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    return new Promise((resolve, reject) => {
        vanHan(tinchu).then(
            whichVanHan => {
                if (!whichVanHan) {
                    resolve(null);
                    return;
                }
                Translator.instance.translateWord(whichVanHan, 'vanhan')
                    .then(res => {
                        if (!isEmpty(res)) {
                            resolve(res[0]);
                        } else {
                            // xẩy ra khi tín chủ có tuổi < 10 hoặc > 88
                            reject(new Error(`không dịch được hạn "${whichVanHan}" sang chữ Nôm`));
                        }
                    })
                    .catch(err => reject(err));
            },
            somethingWrong => reject(somethingWrong)
        );
    });

}

export function translateCungMenh(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    return new Promise((resolve, reject) => {
        cungMenh(tinchu).then(
            whichCungMenh => {
                if (!whichCungMenh) {
                    resolve(null);
                    return;
                }
                Translator.instance.translateWord(whichCungMenh, 'cungmenh')
                    .then(res => {
                        if (!isEmpty(res)) {
                            resolve(res[0]);
                        } else {
                            reject(new Error(`không dịch được cung mệnh "${whichCungMenh}" sang chữ Nôm`));
                        }
                    })
                    .catch(err => reject(err));
            },
            somethingWrong => reject(somethingWrong)
        );
    });

}

export function canChiYearOfBirth(doc) {

    const tinchu = doc;
    const { dob } = tinchu;
    if (!dob || (dob && !dob.year)) return null; // không có ngày tháng năm sinh của tín chủ
    // if (!(dob instanceof Date)) {
    //     throw new Error('không thể tính can chi năm sinh của tín chủ do ngày/tháng/năm sinh không phải kiểu Date');
    // }
    let { year, month, day } = dob;
    try {
        year = Number.parseInt(year, 10);
        month = Number.parseInt(month, 10);
        day = Number.parseInt(day, 10);
    } catch (error) {
        Logger.error('Lỗi khi parsing ngày/tháng/năm sinh tín chủ:', error);
    }
    const dobDate = new Date(year, month || 6, day || 15);
    const lunarDate = common.convertDL2AL(dobDate);
    return common.canChiOfYear(lunarDate.year);

}

export function translateYoB(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    try {
        const canchiQn = canChiYearOfBirth(tinchu);
        if (!canchiQn) return Promise.resolve(null); // tín chủ không nhập ngày tháng năm sinh
        const canchiNom = Translator.instance.translateCanChi(canchiQn);
        return Promise.resolve({
            qn: canchiQn, nom: canchiNom
        });
    } catch (error) {
        return Promise.reject(new Error(`không thể dịch can chi năm sinh của tín chủ ${fullname(tinchu)} (${tinchu._id}) do không có năm sinh`));
    }

}

export function translateMoB(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const { dob } = tinchu;
    if (!dob || (dob && !dob.month)) return Promise.resolve(null); // tín chủ không nhập ngày tháng năm sinh
    const dobDate = new Date(dob.year, dob.month || 1, dob.day || 1);
    const {
        day, month, year, leap
    } = common.convertDL2AL(dobDate);
    const m = Translator.instance.translateThang(month);
    if (m) {
        return Promise.resolve({
            qn: m.hanviet,
            nom: m.nom,
        });
    }
    return Promise.reject(new Error(`không thể dịch tháng sinh của tín chủ ${fullname(tinchu)} (${tinchu._id})`));

}

export function translateDoB(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const { dob } = tinchu;
    if (!dob || (dob && !dob.day)) return Promise.resolve(null); // tín chủ không nhập ngày tháng năm sinh
    const dobDate = new Date(dob.year, dob.month || 1, dob.day || 1);
    const {
        day, month, year, leap
    } = common.convertDL2AL(dobDate);
    const d = Translator.instance.translateNgay(day);
    if (d) {
        return Promise.resolve({
            qn: d.hanviet,
            nom: d.nom,
        });
    }
    return Promise.reject(new Error(`không thể dịch ngày sinh của tín chủ ${fullname(tinchu)} (${tinchu._id})`));

}

export function translateBangDong(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const bd = bangDong(tinchu);
    return Promise.resolve(bd ? Translator.instance.translateBangDong(bd) : undefined);

}

export function translateTuoiChuoc(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const { tuoiChuoc } = tinchu;
    let tuoiChuocTC;
    if (tuoiChuoc) {
        tuoiChuocTC = Translator.instance.translateDecimal(tuoiChuoc);
        if (tuoiChuocTC) tuoiChuocTC.name = tuoiChuoc;
    }
    return Promise.resolve(tuoiChuocTC || undefined);

}

export function translateNamChuoc(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = doc;
    const tuoiChuoc = namChuoc(tinchu);
    if (tuoiChuoc) {
        const canchi = common.canChiOfYear(tuoiChuoc);
        const canchiNom = Translator.instance.translateCanChi(canchi);
        return Promise.resolve({
            qn: canchi, nom: canchiNom, name: tuoiChuoc,
        });
    }
    return Promise.resolve(undefined);

}

export function age(doc, amLich = true) {

    const tinchu = doc;
    const { dob } = tinchu;
    if (!dob || (dob && !dob.year)) return null; // tín chủ không có ngày tháng năm sinh
    // if (!(tinchu.dob instanceof Date)) {
    //     throw new Error(`không thể tính tuổi cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không rõ năm sinh`);
    // }
    const currentAge = common.currentYear() - dob.year; // tinchu.dob.getFullYear();
    return amLich ? currentAge + 1 : currentAge;

}

export function namChuoc(doc) {

    const tinchu = doc;
    if (!isNil(tinchu.tuoiChuoc)) {
        try {
            const tuoiAmHienTai = age(tinchu);
            if (tuoiAmHienTai) {
                return common.currentYear() + ((tinchu.tuoiChuoc || 1) - tuoiAmHienTai);
            }
        } catch (error) {
            Logger.error(`không thể tính năm chuộc của tín chủ ${fullname(tinchu)} (${tinchu._id}) do`, error);
        }
    }
    return undefined;

}

export function sao(doc) {

    const tinchu = doc;
    const obj = tinchu.gender;
    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính nên không tính sao
    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        try {
            const { qn } = obj;
            const tuoiMu = age(tinchu, true); // tuổi mụ
            if (!tuoiMu) return Promise.resolve(null); // tín chủ không có thông tin ngày tháng năm sinh
            const gt = qn.toLowerCase();
            const sao = common.tinhSao(tuoiMu, isMale(gt));
            return Promise.resolve(sao);
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return Promise.reject(new Error(`không thể tính sao cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không có thông tin giới tính`));

}

export function vanHan(doc) {

    const tinchu = doc;
    const obj = tinchu.gender;
    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính
    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        try {
            const { qn } = obj;
            const tuoiMu = age(tinchu, true); // tuổi mụ
            if (!tuoiMu) return Promise.resolve(null); // tín chủ không có thông tin ngày tháng năm sinh
            const gt = qn.toLowerCase();
            const han = common.tinhVanHan(tuoiMu, isMale(gt));
            return Promise.resolve(han);
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return Promise.reject(new Error(`không thể tính hạn cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không có thông tin giới tính`));

}

export function cungMenh(doc) {

    const tinchu = doc;
    const obj = tinchu.gender;

    if (!(obj && tinchu.dob)) return Promise.resolve(null); // thiếu một trong 2 điều kiện giới tính và ngày tháng năm sinh thì không tính cung mệnh

    // if (!(tinchu.dob instanceof Date)) {
    //     return Promise.reject(new Error(`không thể tính cung mệnh cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không rõ năm sinh`));
    // }

    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj && tinchu.dob.year) {
        const { qn } = obj;
        const gt = qn.toLowerCase();
        const cungmenh = common.tinhCungMenh(tinchu.dob.year, isMale(gt));
        return Promise.resolve(cungmenh);
    }
    return Promise.reject(new Error(`không thể tính cung mệnh cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không có thông tin giới tính`));

}

export function bangDong(doc) {

    const tinchu = doc;
    if (tinchu.dob) {
        // if (!(tinchu.dob instanceof Date)) {
        //     return Promise.reject(new Error(`không thể tính bàng động cho tín chủ ${fullname(tinchu)} (${tinchu._id}) do không rõ năm sinh`));
        // }
        const ageAL = age(doc, true);
        if (ageAL) {
            let bd = TINCHU_DONG;
            if (ageAL % 2 === 0) bd = TINCHU_BANG; // tuỗi chẵn là bàng, tuổi lẻ là động
            if (ageAL > 10 && ageAL < 121) return bd;
        }
    }
    return null;

}

export function familyRole(doc) {

    const tinchu = doc;
    return Promise.resolve(tinchu.vaiTro || null);

}
