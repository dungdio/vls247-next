import * as METHODS from '../data/methods/GiaTien';
/**
 * Cấu trúc dữ liệu Gia Tiên
 */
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
import common from '../utils/common';
import { autoHandlingDiaChiChanged, getReadableDiaChi } from './DiaChi';
import TenRieng from './TenRieng';
import TienMa from './TienMa';
import BoKinh from './BoKinh';
import DCItem from './DCItem';
import {
    read as readHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh
} from './KhachHang';
import Translator from '../translator/general';
import { ensureObjectId, ensureArrObjectIds, isMongoObjectId } from '../utils/model';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');

const { Schema } = mongoose;


const giatienSchema = new Schema(
    {
        /**
         *  chọn in
         */
        printable: {
            type: Boolean,
            default: true
        },

        /**
         *  xưng hô
         */
        xungHo: {
            type: Schema.Types.ObjectId,
            ref: 'XungHo'
        },

        /** 
         * họ tên gia tiên
         */
        properName: {
            required: true,
            type: TenRieng.schema,
            es_indexed: true,
            es_type: 'string',
            es_value: properName => (properName.fullname || common.properName2Fullname(properName)),
        },

        /**
         * ngày/tháng/[năm] mất của gia tiên theo ÂL, vì giá trị này được nhập khá tùy ý
         * nên lưu trữ theo string là hợp lý nhất
         */
        dateOfDeath: {
            type: String,
        },

        /**
         * tiến mã
         */
        cacTienMa: [TienMa.schema],

        /**
         *  kinh trì tụng
         */
        cacKinhTriTung: [BoKinh.schema],

        /**
         *  an táng
         */
        anTang: [{
            type: DCItem.schema,
            // ref: 'DiaChi'
        }],

        /**
         * địa chỉ an táng - dùng để đánh index
         */
        anTangText: {
            type: String,
            es_indexed: true,
        },

        /**
         * hộ gia đình
         */
        hoGiaDinh: {
            type: Schema.Types.ObjectId,
            ref: 'KhachHang',
            es_type: 'string',
            es_indexed: true,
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
        skipVersioning: {
            properName: true,
            cacTienMa: true,
            cacKinhTriTung: true,
            anTang: true
        },
        useNestedStrict: true,
        timestamps: {
            updatedAt: 'latestModified'
        }
    }
);


// giatienSchema.plugin(explain);
// giatienSchema.plugin(NoDiacriticalMark, { fieldNames: ['anTangText', 'properName'] });
useES(giatienSchema, {
    indexName: 'vlsGiaTien',
    typeName: 'giatien',
    noDiacriticFields: ['anTangText', 'properName']
});

giatienSchema.index({
    printable: -1,
    latestModified: -1,
    active: -1,
});
// giatienSchema.index({ latestModified: -1 });

giatienSchema.methods.fullname = function fullname() { return METHODS.fullname(this); };

/**
 * Dịch xưng hô của gia tiên sang Nôm, hàm trả về `Promise`, nếu thành công dữ liệu trả về có dạng
 * ```
 * {  
 *    _id: 5adcdbf4f942a00eb45d7bc1,
 *    qn: 'cao linh',
 *    nom: '及自',
 *    latestModified: 2018-04-22T19:01:08.779Z 
 * }
 * ```
 * @param {string} lang 
 */
giatienSchema.methods.translateXungho = function translateXungho(lang = 'nom') { return METHODS.translateXungho(this, lang); };


/**
 * Dịch tên gia tiên sang chữ Nôm, hàm trả về `Promise`, nếu thành công dữ liệu trả về có dạng
 * ```
 * [ 
 *   [ 
 *     { 
 *       qn: 'nguyễn',
 *       nom: '阮',
 *       found: true,
 *       dic: 'master',
 *       oid: 5adcd904fc497f19004543ae 
 *      } 
 *   ],
 *   [ 
 *     { 
 *       qn: 'văn',
 *       nom: '文',
 *       found: true,
 *       dic: 'master',
 *       oid: 5adcd928fc497f1900454d0b 
 *     } 
 *   ],
 *   [ 
 *     {  
 *       qn: 'a',
 *       nom: '阿',
 *       found: true,
 *       dic: 'master',
 *       oid: 5adcd911fc497f190045470e
 *     },
 *     { 
 *       qn: '8', 
 *       nom: '8', 
 *       found: false, 
 *       dic: 'secondary', 
 *       oid: null 
 *     } 
 *   ] 
 * ]
 * ```
 * @param {string} lang 
 */
giatienSchema.methods.translateProperName = function translateProperName(lang = 'nom') { return METHODS.translateProperName(this, lang); };


/**
 * Dịch ngày mất của gia tiên, phụ thuộc sự đầy đủ thông tin của ngày mất (ngày/tháng/năm)
 * mà hàm sẽ trả về kết quả tương ứng, ví dụ kết quả dịch
 * ```
 * { 
 *   y: { 
 *      hanviet: 'giáp tí', nom: '甲子', name: 1984 
 *   },
 *   m: { 
 *      hanviet: 'tam', nom: '三', name: 3 
 *   },
 *   d: { 
 *      hanviet: 'thập nhị', nom: '十二', name: 12 
 *   } 
 * }
 * ```
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {string} lang 
 */
giatienSchema.methods.translateDoD = function translateDoD(lang = 'nom') { return METHODS.translateDoD(this, lang); };

/**
 * Dịch các tiến mã sang Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 * [ 
 *   { 
 *     amount: { hanviet: 'tam bách bát thập lục', nom: '三百八十六', name: 386 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121b8, qn: 'quần', nom: '裙' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' } 
 *   },
 *   { 
 *     amount: { hanviet: 'tam bách bát thập ngũ', nom: '三百八十五', name: 385 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121ad, qn: 'hương lão', nom: '鄉老' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' } 
 *   },
 *   { 
 *     amount: { hanviet: 'ngũ thập tứ', nom: '五十四', name: 54 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121d5, qn: 'airblade', nom: '㓠逾' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b5b, qn: 'đầu', nom: '頭' } 
 *   },
 *   { 
 *     amount: { hanviet: 'bát bách lục thập nhị', nom: '八百六十二', name: 862 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121c9, qn: 'xóm', nom: '店' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' } 
 *   } 
 * ]
 * ```
 * @param {string} lang 
 */
giatienSchema.methods.translateCacTienMa = function translateCacTienMa(lang = 'nom') { return METHODS.translateCacTienMa(this, lang); };

/**
 * Dịch kinh trì tụng sang chữ Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 * [ 
 *   { 
 *     amount: { hanviet: 'tam bách cửu', nom: '三百九', name: 309 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6471, qn: 'lương hoàng', nom: '梁黃經' } 
 *   },
 *   { 
 *     amount: { hanviet: 'cửu bách lục thập tứ', nom: '九百六十四', name: 964 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' } 
 *   },
 *   { 
 *     amount: { hanviet: 'nhất bách tứ thập bát', nom: '一百四十八', name: 148 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' } 
 *   },
 *   { 
 *     amount: { hanviet: 'tứ thập bát', nom: '四十八', name: 48 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' } 
 *   },
 *   { 
 *     amount: { hanviet: 'lục bách cửu thập cửu', nom: '六百九十九', name: 699 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6474, qn: 'báo ân', nom: '報恩經' } 
 *   },
 *   { 
 *     amount: { hanviet: 'nhất bách bát thập thất', nom: '一百八十七', name: 187 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6471, qn: 'lương hoàng', nom: '梁黃經' } 
 *   } 
 * ]
 * ```
 * @param {string} lang 
 */
giatienSchema.methods.translateCacKinhTriTung = function translateCacKinhTriTung(lang = 'nom') { return METHODS.translateCacKinhTriTung(this, lang); };

/**
 * Dịch địa chỉ an táng của gia tiên sang chữ Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 *  [ 
 *    { 
 *      areaUnit:
 *        [ { qn: 'phường',
 *            nom: '坊',
 *            found: true,
 *            dic: 'master',
 *            oid: 5adcd6df2b536a3fb4faa56f } ],
 *      location:
 *        [ { qn: 'tứ hạ',
 *            nom: '四夏',
 *            found: true,
 *            dic: 'master',
 *            oid: 5adcd72f2b536a3fb4fabdc6 } ] 
 *    },
 *    { 
 *       areaUnit:
 *         [ { qn: 'quận',
 *             nom: '郡',
 *             found: true,
 *             dic: 'master',
 *             oid: 5adcd6df2b536a3fb4faa56c } ],
 *       location:
 *         [ { qn: 'cầu giấy',
 *             nom: '求𥿗',
 *             found: true,
 *             dic: 'master',
 *             oid: 5adcd6ea2b536a3fb4faa867 } ] 
 *     },
 *     { 
 *        areaUnit:
 *          [ { qn: 'thành phố',
 *              nom: '城鋪',
 *              found: true,
 *              dic: 'master',
 *              oid: 5adcd6de2b536a3fb4faa56b } ],
 *        location:
 *          [ { qn: 'long xuyên',
 *              nom: '龍川',
 *              found: true,
 *              dic: 'master',
 *              oid: 5adcd6fe2b536a3fb4faaed6 } ] 
 *      },
 *      { 
 *         areaUnit:
 *           [ { qn: 'tỉnh',
 *               nom: '省',
 *               found: true,
 *               dic: 'master',
 *               oid: 5adcd6dd2b536a3fb4faa56a } ],
 *         location:
 *           [ { qn: 'bắc kạn',
 *               nom: '北侃',
 *               found: true,
 *               dic: 'master',
 *               oid: 5adcd6e12b536a3fb4faa5d2 } ] 
 *      } 
 *  ]
 * ```
 * @param {string} lang 
 */
giatienSchema.methods.translateAnTang = function translateAnTang(lang = 'nom') { return METHODS.translateAnTang(this, lang); };


const GiaTienModel = mongoose.model('GiaTien', giatienSchema);


/**
 * Thêm hoặc xóa gia tiên trong danh sách hộ gia đình, hàm trả về một `Promise`
 * 
 * @param {*} gtId string | ObjectId của gia tiên
 * @param {*} familyId string | ObjectId
 * @param {boolean} add phân biệt 2 hành động _add_ hay _remove_ *gtId*
 */
const manipulateGiaTien = (gtId, familyId, add = true) => {
    const giatienObjId = ensureObjectId(gtId);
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
                let giatienIds = family.cacGiaTien; // null hoặc undefined khi KhachHang mới tạo nhưng chưa cập nhật thông tin

                if (isNil(giatienIds)) giatienIds = [];

                let candidateGiatienIds;
                if (add) {
                    // thêm gia tiên
                    candidateGiatienIds = unionWith(giatienIds, [giatienObjId], (o1, o2) => o1.equals(o2));
                } else {
                    // xóa gia tiên
                    candidateGiatienIds = filter(giatienIds, (item) => !item.equals(giatienObjId));
                }
                updateHoGiaDinh(hogiadinhId, { cacGiaTien: candidateGiatienIds }).then(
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
 * Tạo mới một instance của GiaTien, hàm này không insert record nào vào database
 * 
 * @param {*} familyId string | ObjectId của hộ gia đình có gia tiên
 * @param {*} xhId string | ObjectId xưng hô
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {string} dod ngày tháng năm mất, nhập tùy ý
 * @param {array} cacTienMa 
 * @param {array} cacKinhTriTung 
 * @param {*} anTang mảng [stirng | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ (dùng để đánh index)
 * @param {boolean} printable 
 * @param {boolean} active
 */
export function create(familyId, xhId, personName, dod, cacTienMa, cacKinhTriTung, anTang, anTangText, printable, active = true) {
    const hoGiaDinh = ensureObjectId(familyId);
    const xungHo = ensureObjectId(xhId);

    let properName;
    if (isString(personName)) {
        const [surname, midname, lastname] = common.parseProperNoun(personName);
        properName = { surname, midname, lastname };
    } else {
        properName = personName;
    }

    // const locationIds = ensureArrObjectIds(anTang);

    return new GiaTienModel({
        hoGiaDinh,
        xungHo,
        properName,
        dateOfDeath: dod,
        cacTienMa,
        cacKinhTriTung,
        anTang, // : locationIds,
        anTangText,
        printable,
        active
    });
}


/**
 * Thêm mới một record vào database Gia tiên, hàm trả đồng thời cập nhật danh sách tham chiếu gia tiên
 * ở collection KhachHang
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} familyId string | ObjectId của hộ gia đình có gia tiên
 * @param {*} xhId string | ObjectId xưng hô
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {string} dod ngày tháng năm mất, nhập tùy ý
 * @param {array} cacTienMa
 * @param {array} cacKinhTriTung
 * @param {*} anTang mảng [string | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ (dùng để đánh index)
 * @param {boolean} printable
 * @param {boolean} active
 */
export function addNew(
    familyId, xhId, personName, dod, cacTienMa, cacKinhTriTung,
    anTang, anTangText, printable, active = true
) {
    return new Promise((resolve, reject) => {
        create(
            familyId, xhId, personName, dod, cacTienMa,
            cacKinhTriTung, anTang, anTangText, printable, active
        ).save((err, giatien) => {
            if (!err) {
                if (!isNil(familyId)) {
                    manipulateGiaTien(giatien._id, familyId, true).then(
                        hoGd => resolve(giatien), // eslint-disable-line
                        err => reject(err)
                    );
                    return;
                }
                resolve(giatien);
            } else {
                // console.log('không thể tạo mới record gia tiên', err);
                reject(err);
            }
        });
    });
}

/**
 * Thêm đồng thời nhiều gia tiên vào database, tham số `cacGiaTien` là một mảng mà mỗi phần tử
 * tuân theo cấu trúc
 * ```
 * {
 *   familyId: ..., // tham khảo hàm addNew
 *   xhId: ...,
 *   personName: ...,
 *   dod: ...,
 *   cacTienMa: ...,
 *   cacKinhTriTung: ...,
 *   anTang: ...,
 *   anTangText: ...,
 *   printable: ...,
 * }
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacGiaTien các gia tiên cần thêm
 * @param {array} aggregationResult mảng chứa các gia tiên đã thêm
 */
export function addNewMany(cacGiaTien, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const giatien = cacGiaTien.shift();
        if (!giatien) {
            resolve(aggregationResult);
            return;
        }
        const {
            familyId, xhId, personName, dod, cacTienMa, cacKinhTriTung, anTang, anTangText, printable
        } = giatien;
        addNew(familyId, xhId, personName, dod, cacTienMa, cacKinhTriTung, anTang, anTangText, printable).then(
            gt => {
                aggregationResult.push(gt);
                addNewMany(cacGiaTien, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Cập nhật thông tin Gia Tiên, hàm đồng thời cập nhật tham chiếu danh sach gia tiên ở collection KhachHang
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} id string | ObjectId
 * @param {*} familyId string | ObjectId của hộ gia đình có gia tiên
 * @param {*} xhId string | ObjectId xưng hô
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {string} dod ngày tháng năm mất, nhập tùy ý
 * @param {array} cacTienMa
 * @param {array} cacKinhTriTung
 * @param {*} anTang mảng [stirng | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ (dùng để đánh index)
 * @param {boolean} printable
 * @param {boolean} active
 */
export function update(
    id, familyId = undefined, xhId = undefined, personName = undefined, dod = undefined, cacTienMa = undefined,
    cacKinhTriTung = undefined, anTang = undefined, anTangText = undefined, printable = undefined, active = undefined
) {
    const xungHo = ensureObjectId(xhId);
    const hoGiaDinh = ensureObjectId(familyId);

    let properName;
    if (isString(personName)) {
        const [surname, midname, lastname] = common.parseProperNoun(personName);
        properName = { surname, midname, lastname };
    } else {
        properName = personName;
    }

    // const locationIds = ensureArrObjectIds(anTang);

    const docToUpdated = pickBy({
        xungHo,
        properName,
        dateOfDeath: dod,
        cacTienMa,
        cacKinhTriTung,
        anTang, // : locationIds,
        anTangText,
        hoGiaDinh,
        printable,
        active
    }, (value) => !isUndefined(value));

    return new Promise((resolve, reject) => {
        GiaTienModel.findByIdAndUpdate(
            id, docToUpdated,
            {
                runValidators: true,
                new: false // trả về document trước khi updated
            },
            (err, giatien) => {
                if (!err) {
                    if (hoGiaDinh !== undefined) {
                        const newFamilyId = hoGiaDinh;
                        const oldFamilyId = giatien.hoGiaDinh;
                        if (!newFamilyId.equals(oldFamilyId)) {
                            const giatienId = giatien._id;
                            Promise.all([
                                manipulateGiaTien(giatienId, newFamilyId, true),
                                manipulateGiaTien(giatienId, oldFamilyId, false)
                            ]).then(
                                values => resolve(giatien), // eslint-disable-line
                                err => reject(err)
                            );
                            return;
                        }
                    }
                    resolve(giatien);
                } else {
                    reject(err);
                }
            }
        );
    });
}


/**
 * Dạng short-cut của hàm #update GiaTien, xem định nghĩa class GiaTien để biết cấu hình các property
 * cần cập nhật.
 * 
 * Hàm đồng thời cập nhật danh sách tham chiếu gia tiên ở collection KhachHang.
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties các property cần cập nhật, ví dụ _{xungHo: '87a96b76bdfa123fa90'}_
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        xungHo: undefined,
        properName: undefined,
        dateOfDeath: undefined,
        cacTienMa: undefined,
        cacKinhTriTung: undefined,
        anTang: undefined,
        anTangText: undefined,
        hoGiaDinh: undefined,
        printable: undefined,
        active: undefined
    };

    const {
        xungHo, properName, dateOfDeath, cacTienMa, cacKinhTriTung, anTang, anTangText, hoGiaDinh, printable, active
    } = { ...defaultProperties, ...properties };
    return update(
        id, hoGiaDinh, xungHo, properName, dateOfDeath,
        cacTienMa, cacKinhTriTung, anTang, anTangText, printable, active
    );
}


/**
 * Tự động tạo mới hoặc cập nhật record GiaTien vào db (bản thân hàm sử dụng lại hàm `addNew` và `update`
 * nên dữ liệu liên kết ở collection KhachHang cũng tự động được cập nhật. Ngoài ra một tính năng advance của
 * hàm này là đồng ý nhận vào giá trị **`anTang`** (thuộc tính của tham số `properties`) hoặc mảng các ObjectId
 * __[ ObjectId ]__ hoặc mảng các item có cấu trúc như sau
 * ```
 * // Ví dụ mảng anTang (một thuộc tính của tham số đầu vào properties)
 * [
 *   {
 *     areaUnit: [
 *       { // trường hợp này user không chỉnh sửa
 *         qn: 'ngách',
 *         nom: '𬤴',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'secondary',
 *         modified: false
 *       },
 *       ...
 *     ],
 *     location: [
 *       { // trường hợp này kết quả dịch bị sai và user có sửa lại kết quả => update
 *         qn: '13',
 *         nom: '十三',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'master',
 *         modified: true // cờ đánh webclient đánh dấu để biết dữ liệu này đã bị enduser modified
 *       },
 *       { // trường hợp này không dịch được và sau khi review thì user có chỉnh sửa kết quả => insert
 *         qn: 'toa',
 *         nom: '莎',
 *         oid: null,
 *         modified: true
 *       },
 *       ...
 *     ],
 *   },
 * ]
 * ```
 * Nhờ tính năng năng mà việc cập nhật dữ liệu từ điển DiaChi sẽ hoàn toàn tự động.
 * 
 * Các key có thể có trong `properties`:
 * - xungHo: string | ObjectId
 * - properName: string | {surname, midname, lastname} | undefined
 * - dateOfDeath: string | undefined
 * - cacTienMa: array | undefined
 * - cacKinhTriTung: array | undefined
 * - anTang: array | undefined
 * - anTangText: string | undefined
 * - hoGiaDinh: string | ObjectId | undefined
 * - printable: boolean | undefined
 * - active: boolean | undefined
 * 
 * Happy coding!
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties 
 */
export function upsertGiaTien(id, properties = {}) {
    //
    const upsertTask = (_id_, _properties_) => {
        if (!isNil(_id_)) {
            return shortcutUpdate(_id_, _properties_);
        }
        const {
            xungHo, properName, dateOfDeath, cacTienMa, cacKinhTriTung, anTang, anTangText, hoGiaDinh, printable, active
        } = _properties_;
        return addNew(hoGiaDinh, xungHo, properName, dateOfDeath, cacTienMa, cacKinhTriTung, anTang, anTangText, printable, active);
    };

    return new Promise((resolve, reject) => {
        const { anTang } = properties;
        if (anTang && !isEmpty(anTang)) {
            // autoHandlingDiaChiChanged(anTang).then(
            //     locationIds => {
            //         const anTangText = properties.anTangText || getReadableDiaChi(anTang);
            //         // Logger.debug('an táng gia tiên', anTangText);
            //         const newProps = { ...properties, ...{ anTang: locationIds, anTangText } };
            //         upsertTask(id, newProps).then(
            //             giatien => resolve(isMongoObjectId(giatien) ? giatien : giatien._id),
            //             err => reject(err)
            //         );
            //     },
            //     err => reject(err)
            // );
            const anTangText = properties.anTangText || getReadableDiaChi(anTang);
            // Logger.debug('an táng gia tiên', anTangText);
            const newProps = { ...properties, ...{ anTang, anTangText } };
            upsertTask(id, newProps).then(
                giatien => resolve(isMongoObjectId(giatien) ? giatien : giatien._id),
                err => reject(err)
            );
        } else {
            upsertTask(id, properties).then(
                giatien => resolve(isMongoObjectId(giatien) ? giatien : giatien._id),
                err => reject(err)
            );
        }
    });
}


/**
 * Upsert nhiều gia tiên một lúc, tham số `cacGiaTien` là một mảng mà mỗi phần tử theo format như sau
 * ```
 * [
 *   '5afd7837e86d5f23902368c5', // id của gia tiên => chi tiết xem hàm upsertGiaTien
 *   {...} // properties => chi tiết xem hàm upsertGiaTien
 * ]
 * ```
 * 
 * @param {array} cacGiaTien các gia tiên cần upsert
 * @param {array} aggregationResult mảng các kết quả gia tiên đã được upsert
 */
export function upsertGiaTienMany(cacGiaTien, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacGiaTien.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        upsertGiaTien(id, properties).then(
            giatien => {
                aggregationResult.push(giatien);
                upsertGiaTienMany(cacGiaTien, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}


/**
 * Liệt kê tất cả các gia tiên trong database, hàm trả về Query object
 */
export function readAll() {
    return GiaTienModel.find({});
}


/**
 * Load thông tin Gia tiên tương ứng với `id` cung cấp, hàm trả về Query object.
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return GiaTienModel.findById(id);
}


/**
 * Xóa Gia tiên khỏi database, hàm trả về Query object.
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return GiaTienModel.findByIdAndRemove(id);
}

export function readGtHasPopulation(id) {
    return read(id)
        .populate({
            path: 'xungHo',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'cacTienMa.tenMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'cacTienMa.donviMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'cacKinhTriTung.kinhTriTung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        // .populate({
        //     path: 'anTang',
        //     select: {
        //         __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
        //     },
        //     populate: {
        //         path: 'dcType',
        //         select: {
        //             __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
        //         },
        //     }
        // })
        .select({
            createdAt: 0,
            __v: 0,
            active: 0
        });
}

GiaTienModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', GiaTienModel.collection.name, error);
    }
});

export default GiaTienModel;
