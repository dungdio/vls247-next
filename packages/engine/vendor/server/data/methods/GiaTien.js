/*
 * Sinh tự động từ models/GiaTien.js bằng scripts/dev/extract-methods.mjs.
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
import useES from '../../plugins/es/vlses';
import Logger from '../../utils/Logger';

export function fullname(doc) {

    const { properName } = doc;
    return properName ? toUpper(properName.fullname) : 'KHÔNG TÊN';

}

export function translateXungho(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const { xungHo } = giatien;
    if (xungHo) {
        if (isObjectRef(xungHo)) {
            // xưng hô phân biệt người sống (tín chủ) và người mất (gia tiên)
            return Translator.instance.lookupWord(xungHo, 'xungho.gia tiên', lang);
        }
        return Translator.instance.lookupWord(xungHo._id, `xungho.${xungHo.xhType}`, lang);
    }
    // return Promise.reject(new Error('không thể dịch xưng hô của gia tiên do không có dữ liệu'));
    return Promise.resolve(null); // không có dữ liệu xưng hô

}

export function translateProperName(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const { properName } = giatien;
    if (properName) {
        const { surname, midname, lastname } = properName;
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`không tìm thấy tên riêng của gia tiên ${fullname(giatien)} (${giatien._id})`));

}

export function translateDoD(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const { dateOfDeath } = giatien;
    if (!dateOfDeath) return Promise.resolve(null); // không có thông tin ngày tháng năm mất của gia tiên
    try {
        const { d, m, y } = common.parseNgayCungAL(dateOfDeath);
        const dodTranslation = {};
        if (y) {
            const namMat = Translator.instance.translateNam(y);
            if (namMat) {
                namMat.name = y;
                namMat.hanviet = join(namMat.hanviet, ' ');
                namMat.nom = join(namMat.nom, '');
                dodTranslation.y = namMat;
            }
        }
        if (m) {
            const thangMat = Translator.instance.translateThang(m);
            if (thangMat) {
                thangMat.name = m;
                dodTranslation.m = thangMat;
            }
        }
        if (d) {
            const ngayMat = Translator.instance.translateNgay(d);
            if (ngayMat) {
                ngayMat.name = d;
                dodTranslation.d = ngayMat;
            }
        }
        return Promise.resolve(dodTranslation);
    } catch (err) {
        return Promise.reject(err);
    }

}

export function translateCacTienMa(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const { cacTienMa } = giatien;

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
    return Promise.resolve(null); // không có thông tin tiến mã

}

export function translateCacKinhTriTung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const { cacKinhTriTung } = giatien;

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
    return Promise.resolve(null); // không có thông tin kinh trì tụng

}

export function translateAnTang(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const giatien = doc;
    const address = giatien.anTang;

    // if (some(address, item => isObjectRef(item))) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy các thông tin an táng của gia tiên'));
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

    const addressPairs = (address || []).map((item) => {
        const { dvhc, diaChi } = item;
        return [dvhc, diaChi];
    });

    // console.log('kết quả địa chỉ dịch trực tiếp từ DB', translateDirectFromDB);
    // console.log('addressPairs', addressPairs);

    // nếu hoạt động chính xác thì kết quả dịch bằng translator và dịch trực tiếp từ db phải giống nhau
    // tuy nhiên chúng ta sử dụng translator để đảm bảo cấu trúc dữ liệu trả về có chung format.
    return Translator.instance.translateAddress(addressPairs, lang);

}
