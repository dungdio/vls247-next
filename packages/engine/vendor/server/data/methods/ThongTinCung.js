/*
 * Sinh tự động từ models/ThongTinCung.js bằng scripts/dev/extract-methods.mjs.
 * Bản thuần (plain-data) của các schema method: tham số đầu là `doc` — object thường,
 * có thể là kết quả JSON round-trip, KHÔNG cần Mongoose Document.
 * Không sửa tay: sửa model rồi chạy lại script.
 */
import { isObjectRef, toPlain } from '../helpers';
import pickBy from 'lodash/pickBy';
import isNull from 'lodash/isNull';
import isEmpty from 'lodash/isEmpty';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import each from 'lodash/each';
import join from 'lodash/join';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import isString from 'lodash/isString';
import {
    read as readHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh
} from '../../models/KhachHang';
import constants from '../../constants/models';
import common from '../../utils/common';
import { ensureObjectId, ensureArrObjectIds } from '../../utils/model';
import Translator from '../../translator/general';
import Logger from '../../utils/Logger';

export function translateNoiCung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = doc;
    const { noiCung } = ttc;
    if (noiCung) {
        if (isObjectRef(noiCung)) {
            return Translator.instance.lookupWord(noiCung, 'noicung', lang);
        }
        return Translator.instance.lookupWord(noiCung._id, 'noicung', lang);
    }
    return Promise.reject(new Error('không thể dịch nơi cúng do không có dữ liệu'));

}

export function translateTuanCung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = doc;
    const { tuanCung } = ttc;
    if (!tuanCung) return Promise.resolve(null); // không có thông tin tuần cúng
    if (tuanCung) {
        if (isObjectRef(tuanCung)) {
            return Translator.instance.lookupWord(tuanCung, 'tuancung', lang);
        }
        return Translator.instance.lookupWord(tuanCung._id, 'tuancung', lang);
    }
    return Promise.reject(new Error('không thể dịch tuần cúng do không có dữ liệu'));

}

export function translateGioCung(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = doc;
    const { gioCung } = ttc;
    if (!gioCung) return Promise.resolve(null); // không có thông tin giờ cúng
    const gioCungNom = Translator.instance.translateGioAL(gioCung);
    return Promise.resolve({ qn: gioCung, nom: gioCungNom });

}

export function translateNgayCungAL(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = doc;
    const { ngayCungAL } = ttc;
    const {
        d, m, y, leap
    } = ngayCungAL;
    const dayTranslation = Translator.instance.translateNgay(d);
    const monthTranslation = Translator.instance.translateThang(m);
    const yearTranslation = Translator.instance.translateNam(y);
    // lưu vết luôn dữ liệu gốc nào thuộc tính `name`
    if (dayTranslation) dayTranslation.name = d;
    if (monthTranslation) monthTranslation.name = m;
    if (yearTranslation) {
        yearTranslation.name = y;
        // join can, chi của năm thành string theo yêu cầu của client
        yearTranslation.hanviet = join(yearTranslation.hanviet, ' ');
        yearTranslation.nom = join(yearTranslation.nom, '');
    }
    let seasonTranslation;
    try {
        const day = Number.parseInt(d, 10);
        const month = Number.parseInt(m, 10);
        const year = Number.parseInt(y, 10);
        const qn = common.detectSeason(year, month, day, leap);
        const nom = Translator.instance.translateMua(qn);
        seasonTranslation = { qn, nom };
    } catch (error) {
        Logger.debug('Bỏ qua xác định mùa do d/m/y:', d, m, y);
    }
    const result = {
        day: dayTranslation,
        month: monthTranslation,
        year: yearTranslation,
        season: seasonTranslation,
    };
    return Promise.resolve(result);

}

export function translateCacNgachSo(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = doc;
    const { cacNgachSo } = ttc;
    const cacNgachSoTranslationPromise = [];
    const cacNgachSoTypes = [];
    if (cacNgachSo && !isEmpty(cacNgachSo)) {
        each(cacNgachSo, ngachso => {
            if (isObjectRef(ngachso)) {
                Logger.debug(`bỏ qua không dịch ngạch sớ ${ngachso}, để fix vấn đề này bạn cần gọi hàm populate trước`);
            } else {
                const { _id, nsType, nsName } = ngachso;
                const cate = `ngachso.${nsType}`;
                const ngachsoTranslationPromise = Translator.instance.lookupWord(_id, cate, lang);
                cacNgachSoTranslationPromise.push(ngachsoTranslationPromise);
                cacNgachSoTypes.push({ nsType, nsName });
            }
        });
    }
    return Promise.all(cacNgachSoTranslationPromise).then(cacNS => {
        each(cacNS, (ns, idx) => {
            const { nsName, nsType } = cacNgachSoTypes[idx];
            ns.nsType = nsType;
            ns.name = nsName;
        });
        return cacNS;
    });

}
