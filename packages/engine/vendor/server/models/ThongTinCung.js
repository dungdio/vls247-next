/**
 * Bảng dữ liệu thông tin cúng (dùng trong lòng sớ), mỗi thông tin cúng này liên kết với một hộ gia đình/khách hàng
 */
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
} from './KhachHang';
import constants from '../constants/models';
import common from '../utils/common';
import { ensureObjectId, ensureArrObjectIds } from '../utils/model';
import Translator from '../translator/general';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');

const { Schema } = mongoose;


const thongtinCungSchema = new Schema(
    {
        /**
         * nơi cúng
         */
        noiCung: {
            // required: true,
            type: Schema.Types.ObjectId,
            ref: 'NoiCung'
        },


        /**
         * tuần cúng
         */
        tuanCung: {
            type: Schema.Types.ObjectId,
            ref: 'TuanCung'
        },


        /**
         * giờ cúng (tí, sửu, dần, cát, ...)
         * lưu ý là viết chữ thường
         */
        gioCung: {
            type: String,
            enum: [...constants.LUNAR_HOURS, null]
        },


        /**
         * ngày cúng theo âm lịch
         */
        ngayCungAL: {
            required: true,
            type: {},
            default: {
                d: 'cát',
                m: 'kim',
                y: new Date().getFullYear(),
                leap: false, // năm nhuận?
            },
            validate: {
                validator: (dmy) => {
                    const { d, m, y } = dmy;
                    const nullCount = filter([d, m, y], (v) => isNull(v)).length;
                    if (nullCount < 2) {
                        // d, m, cũng có thể là string, ví dụ d = "cát", m = "kim", ...
                        const validD = (d === null || (d >= 1 && d <= 30) || isString(d));
                        const validM = (m === null || (m >= 1 && m <= 12) || isString(d));
                        const validY = (y === null || y >= 1900 || isString(d));
                        return validD && validM && validY;
                    }
                    return false;
                },
                message: 'ngày cúng AL không hợp lệ, {VALUE}'
            }
        },


        /**
         * các ngạch sớ dùng trong lòng sớ (có tối đa là 2 phần tử hoặc tối thiểu là 0 phần tử)
         * nếu mảng có 2 phần tử
         * - phần tử đầu tiên (0) là ngạch sớ chính (hoặc gọi là ngạch sớ tự động)
         * - phẩn tử thứ hai (1) là ngạch sớ phụ (hoặc gọi là ngạch sớ riêng)
         * nếu mảng có 1 phần tử
         * - phần tử đầu tiên (0) là ngạch sớ chính (hoặc gọi là ngạch sớ tự động)
         */
        cacNgachSo: [{
            type: Schema.Types.ObjectId,
            ref: 'NgachSo'
        }],


        /**
         * hộ gia đình
         */
        hoGiaDinh: {
            type: Schema.Types.ObjectId,
            ref: 'KhachHang'
        },


        active: {
            type: Boolean,
            default: true
        }
    },
    {
        collation: {
            locale: 'vi@collation=traditional',
            strength: 1, // so sánh string bỏ qua diacritics, ví dụ Tú và Tu là như nhau
            caseLevel: true, // sắp xếp string không tính đến hoa thường, ví dụ "A a B b" thay vì "a b A B" (chỉ có ý nghĩa khi strength < 3)
            normalization: true, // chuẩn hóa Unicode
            numericOrdering: true, // sắp xếp "số_10" ra sau "số_2" thay vì "số_2" đứng sau "số_10"
        },
        useNestedStrict: true,
        timestamps: {
            updatedAt: 'latestModified'
        }
    }
);

// thongtinCungSchema.plugin(explain);

thongtinCungSchema.index({
    latestModified: -1,
    active: -1,
});

/**
 * Dịch nơi cúng sang chữ Nôm, hàm trả về một `Promise`, ví dụ kết quả trả về
 * ```
 * { 
 *   _id: 5acdd046c0e1c83bf8ada715,
 *   qn: 'chi xứ',
 *   nom: '之處',
 *   latestModified: 2018-04-11T09:07:18.850Z 
 * }
 * ```
 * @param {*} lang 
 */
thongtinCungSchema.methods.translateNoiCung = function translateNoiCung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = this;
    const { noiCung } = ttc;
    if (noiCung) {
        if (noiCung instanceof mongoose.Types.ObjectId) {
            return Translator.instance.lookupWord(noiCung, 'noicung', lang);
        }
        return Translator.instance.lookupWord(noiCung._id, 'noicung', lang);
    }
    return Promise.reject(new Error('không thể dịch nơi cúng do không có dữ liệu'));
};


/**
 * Dịch tuần cúng sang chữ Nôm, hàm trả về một `Promise`, ví dụ kết quả trả về
 * 
 * ```
 * { 
 *   _id: 5acddb8a85558934544ab1e0,
 *   qn: 'đệ ngũ',
 *   nom: '第五',
 *   latestModified: 2018-04-11T09:55:22.538Z 
 * }
 * ```
 * 
 * @param {*} lang 
 */
thongtinCungSchema.methods.translateTuanCung = function translateTuanCung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = this;
    const { tuanCung } = ttc;
    if (!tuanCung) return Promise.resolve(null); // không có thông tin tuần cúng
    if (tuanCung) {
        if (tuanCung instanceof mongoose.Types.ObjectId) {
            return Translator.instance.lookupWord(tuanCung, 'tuancung', lang);
        }
        return Translator.instance.lookupWord(tuanCung._id, 'tuancung', lang);
    }
    return Promise.reject(new Error('không thể dịch tuần cúng do không có dữ liệu'));
};

/**
 * Dịch giờ cúng sang chữ Nôm, hàm trả về `Promise` (promise này luôn thành công), 
 * hàm sẽ trả về dữ liệu dạng
 * ```
 * {
 *   qn: 'tý',
 *   nom: '子'
 * }
 * ```
 * 
 * @param {*} lang 
 */
thongtinCungSchema.methods.translateGioCung = function translateGioCung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = this;
    const { gioCung } = ttc;
    if (!gioCung) return Promise.resolve(null); // không có thông tin giờ cúng
    const gioCungNom = Translator.instance.translateGioAL(gioCung);
    return Promise.resolve({ qn: gioCung, nom: gioCungNom });
};

/**
 * Dịch ngày cúng âm lịch sang chữ Nôm, hàm trả về một `Promise` (promise này luôn thành công)
 * 
 * Dữ liệu trả về như sau
 * ```
 * {
 *   day: {
 *     hanviet: 'tam thập',
 *     nom: '三十',
 *     name: '30'
 *   },
 *   month: {
 *     hanviet: 'cát',
 *     nom: '吉',
 *     name: 'cát'
 *   },
 *   year: null, // lỗi không dịch được hoặc do không có dữ liệu năm
 * }
 * ```
 * trường hợp lỗi hoặc không có dữ liệu ngày tháng năm, sẽ trả về
 * ```
 * {
 *   day: null, 
 *   month: null,
 *   year: null
 * }
 * ```
 * 
 * @param {*} lang 
 */
thongtinCungSchema.methods.translateNgayCungAL = function translateNgayCungAL(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = this;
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
};


/**
 * Dịch ngạch sớ sang chữ Nôm, hàm trả về một `Promise`, ví dụ kết quả trả về như sau
 * ```
 * [ 
 *   { 
 *     _id: 5acdcaec6c1f331fa80eb401,
 *     qn: 'phật hiến cung đương thiên tiến lễ tam nhật triệu hồn tống thần kiền kì âm siêu dương khánh quân lợi sự kim thần trai chủ',
 *     nom: '佛獻供當天進禮三日召魂送神虔祈陰超陽慶均利事今臣齋主',
 *     latestModified: 2018-04-11T08:44:28.012Z 
 *   },
 *   { 
 *     _id: 5acdcaee6c1f331fa80eb46f,
 *     qn: 'phật hiến cung đương thiên thỉnh phật tuyên kinh điền hoàn túc trái cung nghênh tiên thánh bảo hộ thai nhi hài đồng cầu bình an diên thọ',
 *     nom: '請佛宣經填還夙債恭迎仙聖保護胎兒孩僮求平安延壽',
 *     latestModified: 2018-04-11T08:44:30.433Z 
 *   },
 *   { 
 *     _id: 5acdcaea6c1f331fa80eb3ce,
 *     qn: 'phật hiến cung đương thiên lễ đảo cầu thăng phẩm vị lộc tài vượng tiến bản mệnh bình an sự kim thần tín chủ',
 *     nom: '佛獻供當天禮禱求陞品位祿財旺進本命平安事今臣信主',
 *     latestModified: 2018-04-11T08:44:26.870Z 
 *   } 
 * ]
 * ```
 * @param {*} lang 
 */
thongtinCungSchema.methods.translateCacNgachSo = function translateCacNgachSo(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const ttc = this;
    const { cacNgachSo } = ttc;
    const cacNgachSoTranslationPromise = [];
    const cacNgachSoTypes = [];
    if (cacNgachSo && !isEmpty(cacNgachSo)) {
        each(cacNgachSo, ngachso => {
            if (ngachso instanceof mongoose.Types.ObjectId) {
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
};

const ThongtinCungModel = mongoose.model('ThongtinCung', thongtinCungSchema);


/**
 * Thêm hoặc xóa thông tin cúng trong danh sách hộ gia đình
 * 
 * @param {*} ttcId string | ObjectId của thông tin cúng
 * @param {*} familyId string | ObjectId
 * @param {boolean} add phân biệt 2 hành động _add_ hay _remove_ *ttcId*
 */
const manipulateThongtinCung = (ttcId, familyId, add = true) => {
    const thongtincungId = ensureObjectId(ttcId);
    const hogiadinhId = ensureObjectId(familyId);
    return new Promise((resolve, reject) => {
        readHoGiaDinh(hogiadinhId).exec((err, family) => {
            if (!err) {
                if (!family) {
                    // FIXED: trường hợp tín chủ được tạo nhưng không thuộc về một hộ gia đình nào
                    // case này chỉ xẩy ra khi test/dev thực tế không thể xẩy ra trường hợp này
                    resolve();
                    return;
                }
                let thongtincungIds = family.cacThongtinCung; // null hoặc undefined khi KhachHang mới tạo nhưng chưa cập nhật thông tin

                if (isNil(thongtincungIds)) thongtincungIds = [];

                let candidateThongtincungIds;
                if (add) {
                    // thêm thông tin cúng
                    candidateThongtincungIds = unionWith(thongtincungIds, [thongtincungId], (o1, o2) => o1.equals(o2));
                } else {
                    // xóa thông tin cúng
                    candidateThongtincungIds = filter(thongtincungIds, (item) => !item.equals(thongtincungId));
                }
                updateHoGiaDinh(hogiadinhId, { cacThongtinCung: candidateThongtincungIds }).then(
                    hoGd => resolve(hoGd),
                    err => reject(err),
                );
            } else {
                reject(err);
            }
        });
    });
};


/**
 * Tạo mới một instance ThongTinCung, hàm *không tạo* mới record trong database
 * 
 * @param {*} noiCungId string | ObjectId
 * @param {*} tuanCungId string | ObjectId
 * @param {*} ngachSoIds array [string | ObjectId]
 * @param {*} familyId string | ObjectId
 * @param {string} gioCung tí, sửu, dần, mão, ...
 * @param {*} ngayCung string | object {d,m,y} lấy theo ngày tháng AL
 *                      ví dụ "14/1/2018" hoặc {d:14, m:1, y:2018} hoặc {d:'cát', m:1, y:2018}
 * @param {boolean} active 
 */
export function create(noiCungId, tuanCungId, ngachSoIds, familyId, gioCung, ngayCung, active = true) {
    const noiCung = ensureObjectId(noiCungId);
    const tuanCung = ensureObjectId(tuanCungId);
    const hoGiaDinh = ensureObjectId(familyId);

    const { d, m, y } = isString(ngayCung) ? common.parseNgayCungAL(ngayCung) : ngayCung;
    const ngayCungAL = { d, m, y };

    const cacNgachSo = ensureArrObjectIds(ngachSoIds);

    return new ThongtinCungModel({
        noiCung, tuanCung, hoGiaDinh, ngayCungAL, gioCung, cacNgachSo, active
    });
}


/**
 * Tạo mới một record trong bảng ThongTinCung, hàm trả đồng thời cập nhật tham chiếu thông tin cúng
 * ở collection KhachHang.
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} noiCungId string | ObjectId
 * @param {*} tuanCungId string | ObjectId
 * @param {*} ngachSoIds array [string | ObjectId]
 * @param {*} familyId string | ObjectId
 * @param {string} gioCung ví dụ tí, sửu, dần, mão, ...
 * @param {*} ngayCung string | object {d,m,y}, ngày tháng năm theo AL
 *                      ví dụ "14/1/2018" hoặc {d:14, m:1, y:2018} hoặc {d:'cát', m:1, y:2018}
 * @param {boolean} active
 */
export function addNew(noiCungId, tuanCungId, ngachSoIds, familyId, gioCung, ngayCung, active = true) {
    return new Promise((resolve, reject) => {
        create(noiCungId, tuanCungId, ngachSoIds, familyId, gioCung, ngayCung, active).save((err, thongtincung) => {
            if (!err) {
                if (!isNil(familyId)) {
                    manipulateThongtinCung(thongtincung._id, familyId, true).then(
                        hoGd => resolve(thongtincung), // eslint-disable-line
                        err => reject(err)
                    );
                    return;
                }
                resolve(thongtincung);
            } else {
                // console.log('không thể tạo mới record thông tin cúng', err);
                reject(err);
            }
        });
    });
}


/**
 * Thêm nhiều thông tin cúng một lúc vào database, tham số `cacThongTinCung` là một mảng mà mỗi
 * phần tử tuân theo cấu trúc
 * ```
 * {
 *   noiCungId: '5afd646abbff8b3f10b7b2d8', // string hoặc ObjectId
 *   tuanCungId: '5afd646abbff8b3f10b7b2d9', // string hoặc ObjectId
 *   ngachSoIds: ['5afd646abbff8b3f10b7b2e0', '5afd646abbff8b3f10b7b2e1', ...], // string hoặc ObjectId
 *   familyId: '5afd646abbff8b3f10b7b2fd', // string hoặc ObjectId
 *   gioCung: 'tí',
 *   ngayCung: '14/1/2018', // hoặc {d:14, m:1, y:2018} hoặc {d:'cát', m:1, y:2018}
 * }
 * ```
 * 
 * @param {array} cacThongTinCung các thông tin cúng cần thêm
 * @param {array} aggregationResult lưu kết quả các thông tin cúng được thêm
 */
export function addNewMany(cacThongTinCung, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const ttc = cacThongTinCung.shift();
        if (!ttc) {
            resolve(aggregationResult);
            return;
        }
        const {
            noiCungId, tuanCungId, ngachSoIds, familyId, gioCung, ngayCung
        } = ttc;
        addNew(noiCungId, tuanCungId, ngachSoIds, familyId, gioCung, ngayCung).then(
            thongtincung => {
                aggregationResult.push(thongtincung);
                addNewMany(cacThongTinCung, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Cập nhật thông tin cúng, hàm trả đồng thời cập nhật thông tin cúng trong collection KhachHang
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} id string | ObjectId
 * @param {*} noiCungId string | ObjectId
 * @param {*} tuanCungId string | ObjectId
 * @param {*} ngachSoIds array [string | ObjectId]
 * @param {*} familyId string | ObjectId
 * @param {string} gioCung ví dụ tí, sửu, dần, mão, ...
 * @param {*} ngayCung string | object {d,m,y}, ngày tháng năm theo AL
 *                      ví dụ "14/1/2018" hoặc {d:14, m:1, y:2018} hoặc {d:'cát', m:1, y:2018}
 * @param {boolean} active
 */
export function update(
    id, noiCungId = undefined, tuanCungId = undefined, ngachSoIds = undefined,
    familyId = undefined, gioCung = undefined, ngayCung = undefined, active = undefined
) {
    const noiCung = ensureObjectId(noiCungId);
    const tuanCung = ensureObjectId(tuanCungId);
    const hoGiaDinh = ensureObjectId(familyId);

    const dmy = isString(ngayCung) ? common.parseNgayCungAL(ngayCung) : ngayCung;
    let ngayCungAL;
    if (dmy !== undefined) {
        const { d, m, y } = dmy;
        ngayCungAL = { d, m, y };
    }

    const cacNgachSo = ensureArrObjectIds(ngachSoIds);

    const docToUpdated = pickBy({
        noiCung, tuanCung, hoGiaDinh, ngayCungAL, cacNgachSo, active, gioCung
    }, (value) => !isUndefined(value));

    if (ngachSoIds && ngachSoIds.length > 0 && cacNgachSo === undefined) docToUpdated.cacNgachSo = undefined;

    return new Promise((resolve, reject) => {
        ThongtinCungModel.findByIdAndUpdate(
            id, docToUpdated,
            {
                runValidators: true,
                new: false // trả về document trước khi được update
            },
            (err, thongtincung) => {
                if (!err) {
                    if (hoGiaDinh !== undefined) {
                        const newFamilyId = hoGiaDinh;
                        const oldFamilyId = thongtincung.hoGiaDinh;
                        if (!newFamilyId.equals(oldFamilyId)) {
                            const ttcId = thongtincung._id;
                            Promise.all([
                                manipulateThongtinCung(ttcId, newFamilyId, true),
                                manipulateThongtinCung(ttcId, oldFamilyId, false)
                            ]).then(
                                values => resolve(thongtincung._id), // eslint-disable-line
                                err => reject(err)
                            );
                            return;
                        }
                    }
                    resolve(thongtincung._id);
                } else {
                    reject(err);
                }
            }
        );
    });
}


/**
 * Dạng short-cut của hàm cập nhật thông tin cúng #update, xem thêm class ThongTinCung để tham khảo 
 * danh sách các property.
 * Hàm đồng thời cập nhật tham chiếu thông tin cúng ở collection KhachHang
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties object chứa các property cần cập nhật, ví dụ _{noiCung: '98ab90cd8945a09ef', active: true}_
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        noiCung: undefined,
        tuanCung: undefined,
        hoGiaDinh: undefined,
        ngayCungAL: undefined,
        cacNgachSo: undefined,
        active: undefined,
        gioCung: undefined
    };
    const {
        noiCung, tuanCung, hoGiaDinh, ngayCungAL, cacNgachSo, active, gioCung
    } = { ...defaultProperties, ...properties };
    return update(id, noiCung, tuanCung, cacNgachSo, hoGiaDinh, gioCung, ngayCungAL, active);
}

/**
 * Update nhiều thông tin cúng cùng một lúc, tham số `cacThongTinCung` là một mảng mà mỗi phần tử
 * là pair tuple tuân theo format như sau
 * ```
 * [
 *   '5add83207274ce3ce4f18898', // string hoặc ObjectId => tham khảo hàm update hoặc shortcutUpdate
 *   {...} // properties => tham khảo hàm update hoặc shortcutUpdate
 * ]
 * ```
 * 
 * Hàm trả về một `Promise`.
 * 
 * @param {array} cacThongTinCung các thông tin cúng cần cập nhật
 * @param {array} aggregationResult lưu các kết quả thông tin cúng được cập nhật
 */
export function updateMany(cacThongTinCung, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacThongTinCung.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        shortcutUpdate(id, properties).then(
            ttcId => {
                aggregationResult.push(ttcId);
                updateMany(cacThongTinCung, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Insert hoặc update thông tin cúng, tham số `properties` là một object có cấu trúc như sau
 * ```
 * {
 *   noiCung: string | ObjectId | undefined
 *   tuanCung: string | ObjectId | undefined
 *   hoGiaDinh: string | ObjectId | undefined
 *   ngayCungAL: string | object {d,m,y} | undefined, ngày tháng năm theo AL ví dụ "14/1/2018" hoặc {d:14, m:1, y:2018} hoặc {d:'cát', m:1, y:2018}
 *   cacNgachSo: array[string | ObjectId] | undefined
 *   gioCung: string | undefined, ví dụ tí , sửu, dần, mão, ...
 *   active: true | false | undefined
 * }
 * ```
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties cấu trúc dữ liệu như mô tả trên
 */
export function upsertThongtinCung(id, properties) {
    if (isNil(id)) {
        // insert
        const {
            noiCung, tuanCung, hoGiaDinh, ngayCungAL, cacNgachSo, gioCung
        } = properties;
        // trả về ObjectId để đồng bộ kết quả với shortcutUpdate
        return addNew(noiCung, tuanCung, cacNgachSo, hoGiaDinh, gioCung, ngayCungAL).then(ttc => ttc._id);
    }
    // update
    return shortcutUpdate(id, properties);
}

/**
 * Upsert đồng thời nhiều thông tin cúng một lúc vào database, tham số `cacThongtinCung` là một mảng mà
 * mỗi phần tử là một cấu trúc tuần theo format như sau
 * ```
 * {
 *   '5add83207274ce3ce4f18898', // string | ObjectId của thông tin cúng => chi tiết tham khảo hàm upsertThongtinCung
 *   {...} // properties => tham khảo chi tiết hàm upsertThongtinCung
 * }
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacThongtinCung các thông tin cúng cần upsert
 * @param {array} aggregationResult 
 */
export function upsertThongtinCungMany(cacThongtinCung, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacThongtinCung.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        upsertThongtinCung(id, properties).then(
            ttc => {
                aggregationResult.push(ttc);
                upsertThongtinCungMany(cacThongtinCung, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Load tất cả thông tin cúng có trong database, hàm trả về Query object
 */
export function readAll() {
    return ThongtinCungModel.find({});
}


/**
 * Đọc thông tin cúng, hàm trả về Query object
 * 
 * @param {*} id stirng | ObjectId
 */
export function read(id) {
    return ThongtinCungModel.findById(id);
}


/**
 * Xóa thông tin cúng, hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return ThongtinCungModel.findByIdAndRemove(id);
}


export function readTtcHasPopulation(id) {
    return read(id)
        .populate({
            path: 'noiCung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'tuanCung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'cacNgachSo',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .select({
            __v: 0,
            createdAt: 0,
            active: 0
        });
}

ThongtinCungModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', ThongtinCungModel.collection.name, error);
    }
});

export default ThongtinCungModel;
