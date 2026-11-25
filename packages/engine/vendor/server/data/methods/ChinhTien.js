/*
 * Sinh tự động từ models/ChinhTien.js bằng scripts/dev/extract-methods.mjs.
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
import common from '../../utils/common';
import { autoHandlingDiaChiChanged, getReadableDiaChi } from '../../models/DiaChi';
import constants from '../../constants/models';
import TenRieng from '../../models/TenRieng';
import TienMa from '../../models/TienMa';
import BoKinh from '../../models/BoKinh';
import DCItem from '../../models/DCItem';
import {
    read as readHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh
} from '../../models/KhachHang';
import Translator from '../../translator/general';
import { ensureObjectId, ensureArrObjectIds, isMongoObjectId } from '../../utils/model';
import {
    HUONGTHO_DAO_HOA,
    HUONGTHO_DUONG_QUANG,
    HUONGTHO_HA_LINH,
    HUONGTHO_KY_DI,
    HUONGTHO_LINH_QUANG,
    HUONGTHO_MAO_DIET,
    HUONGTHO_THANH_XUAN,
    HUONGTHO_THO_KY,
    HUONGTHO_THU_SUONG,
    HUONGTHO_XUAN_QUANG,
    NGAY_KIM, NGAY_CAT, NGAY_MUOI, NGAY_DUONG,
    THANG_BAN, THANG_KIM, THANG_CAT, THANG_MUOI, THANG_DUONG
} from '../../constants/common';
import useES from '../../plugins/es/vlses';
import Logger from '../../utils/Logger';

export function fullname(doc) {

    const { properName } = doc;
    return properName ? toUpper(properName.fullname) : 'KHÔNG TÊN';

}

export function translateGender(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const obj = chinhtien.gender;
    if (isObjectRef(obj)) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của chính tiến'));
    } else if (obj) {
        return Promise.resolve(obj);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin giới tính của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));

}

export function translateNDC(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { nguoiDungCung } = chinhtien;
    if (!nguoiDungCung) return Promise.resolve(null); // không có thông tin người đứng cúng
    if (nguoiDungCung) {
        if (isObjectRef(nguoiDungCung)) {
            return Translator.instance.lookupWord(nguoiDungCung, 'nguoidungcung', lang);
        }
        return Translator.instance.lookupWord(nguoiDungCung._id, 'nguoidungcung', lang);
    }
    return Promise.reject(new Error('không thể dịch người đứng cúng do không có dữ liệu'));

}

export function translateXungho(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { xungHo } = chinhtien;
    if (xungHo) {
        if (isObjectRef(xungHo)) {
            // xưng hô phân biệt người sống (tín chủ) và người mất (gia tiên)
            return Translator.instance.lookupWord(xungHo, 'xungho.gia tiên', lang);
        }
        return Translator.instance.lookupWord(xungHo._id, `xungho.${xungHo.xhType}`, lang);
    }
    return Promise.reject(new Error('không thể dịch xưng hô của chính tiến do không có dữ liệu'));

}

export function translateProperName(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { properName } = chinhtien;
    if (properName) {
        const { surname, midname, lastname } = properName;
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`không tìm thấy tên riêng của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));

}

export function translateYoB(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { yearOfBirth } = chinhtien;
    if (yearOfBirth) {
        const namSinh = Translator.instance.translateNam(yearOfBirth);
        if (namSinh) {
            namSinh.name = yearOfBirth;
            // join can, chi của năm thành string theo yêu cầu của client
            namSinh.hanviet = join(namSinh.hanviet, ' ');
            namSinh.nom = join(namSinh.nom, '');
            return Promise.resolve(namSinh);
        }
        return Promise.reject(new Error(`không dịch được năm sinh của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));
    }
    // không có dữ liệu năm sinh trả về Promise resolve undefined
    return Promise.resolve();

}

export function translateYoD(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { yearOfDeath } = chinhtien;
    // dữ liệu năm mất của chính tiến luôn luôn có và đã được validate ở các step trước đấy
    // nên không cần phải check trước khi dịch
    const namMat = Translator.instance.translateNam(yearOfDeath);
    if (namMat) {
        namMat.name = yearOfDeath;
        // join can, chi của năm thành string theo yêu cầu của client
        namMat.hanviet = join(namMat.hanviet, ' ');
        namMat.nom = join(namMat.nom, '');
        return Promise.resolve(namMat);
    }
    return Promise.reject(new Error(`không dịch được năm mất của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));

}

export function translateMoD(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { monthOfDeath } = chinhtien;
    if (!monthOfDeath) return Promise.resolve(null);
    // dữ liệu tháng mất của chính tiến luôn luôn có và đã được validate ở các step trước đấy
    // nên không cần phải check trước khi dịch
    const thangMat = Translator.instance.translateThang(monthOfDeath);
    if (thangMat) {
        thangMat.name = monthOfDeath;
        return Promise.resolve(thangMat);
    }
    return Promise.reject(new Error(`không dịch được tháng mất của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));

}

export function translateDoD(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { dayOfDeath } = chinhtien;
    if (!dayOfDeath) return Promise.resolve(null);
    // dữ liệu ngày mất của chính tiến luôn luôn có và đã được validate ở các step trước đấy
    // nên không cần phải check trước khi dịch
    const ngayMat = Translator.instance.translateNgay(dayOfDeath);
    if (ngayMat) {
        ngayMat.name = dayOfDeath;
        return Promise.resolve(ngayMat);
    }
    return Promise.reject(new Error(`không dịch được ngày mất của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));

}

export function translateHoD(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { hourOfDeath } = chinhtien;
    if (!hourOfDeath) return Promise.resolve(null);
    // dữ liệu giờ mất của chính tiến luôn luôn có và đã được validate ở các step trước đấy
    // nên không cần phải check trước khi dịch
    const gioMat = Translator.instance.translateGioAL(hourOfDeath);
    return Promise.resolve({ qn: hourOfDeath, nom: gioMat });

}

export function translateTuanCung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { tuanCung } = chinhtien;
    if (tuanCung) {
        if (isObjectRef(tuanCung)) {
            return Translator.instance.lookupWord(tuanCung, 'tuancung', lang);
        }
        return Translator.instance.lookupWord(tuanCung._id, 'tuancung', lang);
    }
    return Promise.reject(new Error('không thể dịch tuần cúng do không có dữ liệu'));

}

export function translateCacTienMa(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { cacTienMa } = chinhtien;

    if (cacTienMa) {
        const amountPromises = map(cacTienMa, item => {
            const { amount } = item;
            const decimalObj = Translator.instance.translateDecimal(amount); // object hoặc null
            if (decimalObj) decimalObj.name = amount; // lưu vết của amount vào kết quả dịch để dùng cho tiện
            return Promise.resolve(decimalObj);
        });
        return new Promise((resolve, reject) => {
            Promise.all(amountPromises).then(
                amountsTranslation => {
                    const cacTienMaTranslation = map(cacTienMa, (item, idx) => {
                        let amountObj = amountsTranslation[idx];
                        if (isNil(amountObj)) {
                            const { amount } = item;
                            amountObj = {
                                name: amount,
                            };
                        }
                        const tienMaObject = toPlain(item);
                        tienMaObject.amount = amountObj;
                        return tienMaObject;
                    });
                    resolve(cacTienMaTranslation);
                },
                err => reject(err)
            );
        });
    }
    // return Promise.reject(new Error('không thể dịch các tiến mã do không có dữ liệu'));
    return Promise.resolve(null); // không có thông tin các tiến mã

}

export function translateCacKinhTriTung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { cacKinhTriTung } = chinhtien;

    if (cacKinhTriTung) {
        const amountPromises = map(cacKinhTriTung, item => {
            const { amount } = item;
            const decimalObj = Translator.instance.translateDecimal(amount); // object hoặc null
            if (decimalObj) decimalObj.name = amount; // lưu vết của amount vào kết quả dịch để dùng cho tiện
            return Promise.resolve(decimalObj);
        });
        return new Promise((resolve, reject) => {
            Promise.all(amountPromises).then(
                amountsTranslation => {
                    const cacKinhTriTungTranslation = map(cacKinhTriTung, (item, idx) => {
                        let amountObj = amountsTranslation[idx];
                        if (isNil(amountObj)) {
                            const { amount } = item;
                            amountObj = {
                                name: amount,
                            };
                        }
                        const kinhTriTungObject = toPlain(item);
                        kinhTriTungObject.amount = amountObj;
                        return kinhTriTungObject;
                    });
                    resolve(cacKinhTriTungTranslation);
                },
                err => reject(err)
            );
        });
    }
    // return Promise.reject(new Error('không thể dịch các kinh trì tụng do không có dữ liệu'));
    return Promise.resolve(null); // không có thông tin các kinh trì tụng

}

export function translateAnTang(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const address = chinhtien.anTang;

    // if (some(address, item => isObjectRef(item))) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy các thông tin an táng của chính tiến'));
    // }

    // chuyển sang mảng [[areaUnit, location], ...]
    // const translateDirectFromDB = []; // debug

    // const addressPairs = map(address, item => {
    //     const { qn, nom, dcType } = item; // tên địa danh
    //     const dvhcQn = dcType ? (dcType.qn || null) : null;
    //     const dvhcNom = dcType ? (dcType.nom || null) : null;
    //     translateDirectFromDB.push([dvhcNom, nom]);
    //     return [dvhcQn, qn];
    // });

    const addressPairs = address.map((item) => {
        const { dvhc, diaChi } = item;
        return [dvhc, diaChi];
    });

    // console.log('kết quả địa chỉ dịch trực tiếp từ DB', translateDirectFromDB);
    // console.log('addressPairs', addressPairs);

    // nếu hoạt động chính xác thì kết quả dịch bằng translator và dịch trực tiếp từ db phải giống nhau
    // tuy nhiên chúng ta sử dụng translator để đảm bảo cấu trúc dữ liệu trả về có chung format.
    return Translator.instance.translateAddress(addressPairs, lang);

}

export function translateHuongTho(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const chinhtien = doc;
    const { age, huongtho: huongThoValue } = huongtho(chinhtien);
    if (age < 1) {
        return Promise.reject(new Error(`năm sinh > năm mất, không thể transalte được hưởng thọ của chính tiến ${fullname(chinhtien)} (${chinhtien._id})`));
    }
    return Promise.resolve(Translator.instance.translateHuongTho(huongThoValue));

}

export function huongtho(doc) {

    const { yearOfBirth, yearOfDeath } = doc;
    const age = (yearOfDeath - yearOfBirth) + 1;
    let ht;
    if (age > 0 && age < 11) {
        ht = HUONGTHO_DAO_HOA;
    } else if (age > 10 && age < 21) {
        ht = HUONGTHO_THANH_XUAN;
    } else if (age > 20 && age < 31) {
        ht = HUONGTHO_XUAN_QUANG;
    } else if (age > 30 && age < 41) {
        ht = HUONGTHO_DUONG_QUANG;
    } else if (age > 40 && age < 51) {
        ht = HUONGTHO_THU_SUONG;
    } else if (age > 50 && age < 61) {
        ht = HUONGTHO_LINH_QUANG;
    } else if (age > 60 && age < 71) {
        ht = HUONGTHO_HA_LINH;
    } else if (age > 70 && age < 81) {
        ht = HUONGTHO_THO_KY;
    } else if (age > 80 && age < 92) {
        ht = HUONGTHO_MAO_DIET;
    } else {
        ht = HUONGTHO_KY_DI;
    }
    return {
        age,
        huongtho: ht,
    };

}
