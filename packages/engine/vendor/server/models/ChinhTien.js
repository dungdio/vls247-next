import * as METHODS from '../data/methods/ChinhTien';
/**
 * Bảng dữ liệu Chính tiến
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
import constants from '../constants/models';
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
} from '../constants/common';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');

const { Schema } = mongoose;

const chinhtienSchema = new Schema(
    {
        /**
         *  người đứng cúng
         */
        nguoiDungCung: {
            type: Schema.Types.ObjectId,
            ref: 'NguoiDungCung'
        },

        /** 
         * xưng hô 
         */
        xungHo: {
            required: true,
            type: Schema.Types.ObjectId,
            ref: 'XungHo'
        },

        /**
         *  họ tên người chính tiến
         */
        properName: {
            required: true,
            type: TenRieng.schema,
            es_indexed: true,
            es_type: 'string',
            es_value: properName => (properName.fullname || common.properName2Fullname(properName)),
        },

        /**
         *  năm sinh
         */
        yearOfBirth: {
            type: Number,
            required: true,
            min: 1900,
            validate: {
                validator: (year) => {
                    const currentYear = common.currentYear();
                    return year <= currentYear;
                },
                message: 'Năm sinh không thể vượt quá năm hiện tại ({VALUE})'
            }
        },

        /**
         *  giới tính chính tiến
         */
        gender: {
            required: true,
            type: Schema.Types.ObjectId,
            ref: 'GioiTinh'
        },

        /** 
         * năm mất
         */
        yearOfDeath: {
            type: Number,
            required: true,
            min: 1900,
            validate: {
                validator: (year) => {
                    const currentYear = common.currentYear();
                    return year <= currentYear;
                },
                message: 'Năm mất không thể vượt quá năm hiện tại ({VALUE})'
            }
        },

        /**
         * tháng mất chính tiến
         */
        monthOfDeath: {
            type: String,
            // required: true,
            enum: [null, ...concat(range(1, 13), THANG_BAN, THANG_KIM, THANG_CAT, THANG_MUOI, THANG_DUONG).map(x => x.toString())],
        },

        /**
         * ngày mất chính tiến
         */
        dayOfDeath: {
            type: String,
            // required: true,
            enum: [null, ...concat(range(1, 31), NGAY_KIM, NGAY_CAT, NGAY_MUOI, NGAY_DUONG).map(x => x.toString())],
        },

        /**
         *  giờ mất
         */
        hourOfDeath: {
            type: String,
            // required: true,
            enum: [null, ...constants.LUNAR_HOURS],
        },

        /**
         *  tuần cúng
         */
        tuanCung: {
            type: Schema.Types.ObjectId,
            required: true,
            ref: 'TuanCung'
        },

        /**
         *  tiến mã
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

// chinhtienSchema.plugin(explain);
// chinhtienSchema.plugin(NoDiacriticalMark, { fieldNames: ['anTangText', 'properName'] });
useES(chinhtienSchema, {
    indexName: 'vlsChinhTien',
    typeName: 'chinhtien',
    noDiacriticFields: ['anTangText', 'properName']
});

chinhtienSchema.index({
    latestModified: -1,
    active: -1,
});
// const isMale = (gender) => (gender === 'nam' || gender === 'tăng');

chinhtienSchema.methods.fullname = function fullname() { return METHODS.fullname(this); };


/**
 * Dịch giới tính của chính tiến sang chữ Nôm, hàm trả về `Promise`
 * 
 * Thành công trả về cấu trúc dữ liệu như ví dụ dưới, ngược lại trả thông tin lỗi trong Promise.reject
 * 
 * ```
 * { __t: 'GioiTinh', qn: 'nam', nom: '男' }
 * ```
 * 
 * @param {*} lang 
 */
chinhtienSchema.methods.translateGender = function translateGender(lang = 'nom') { return METHODS.translateGender(this, lang); };


/**
 * Dịch người đứng cúng sang Nôm, hàm trả về `Promise`, nếu thành công dữ liệu trả về có dạng
 * ```
 * { 
 *    _id: 5adcd9b800ff990aeca9315f,
 *    qn: 'chính tiến chân linh hiển tỉ',
 *    nom: '正薦真灵顯妣',
 *    latestModified: 2018-04-22T18:51:36.229Z 
 * }
 * ```
 * @param {string} lang 
 */
chinhtienSchema.methods.translateNDC = function translateNDC(lang = 'nom') { return METHODS.translateNDC(this, lang); };

/**
 * Dịch xưng hô của chính tiến sang Nôm, hàm trả về `Promise`, nếu thành công dữ liệu trả về có dạng
 * ```
 * {  
 *    _id: 5adcdbf4f942a00eb45d7bc1,
 *    qn: 'cập từ tỷ',
 *    nom: '及自妣',
 *    latestModified: 2018-04-22T19:01:08.779Z 
 * }
 * ```
 * @param {string} lang 
 */
chinhtienSchema.methods.translateXungho = function translateXungho(lang = 'nom') { return METHODS.translateXungho(this, lang); };

/**
 * Dịch tên chính tiến sang chữ Nôm, hàm trả về `Promise`, nếu thành công dữ liệu trả về có dạng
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
chinhtienSchema.methods.translateProperName = function translateProperName(lang = 'nom') { return METHODS.translateProperName(this, lang); };

chinhtienSchema.methods.translateYoB = function translateYoB(lang = 'nom') { return METHODS.translateYoB(this, lang); };

chinhtienSchema.methods.translateYoD = function translateYoD(lang = 'nom') { return METHODS.translateYoD(this, lang); };

chinhtienSchema.methods.translateMoD = function translateMoD(lang = 'nom') { return METHODS.translateMoD(this, lang); };

chinhtienSchema.methods.translateDoD = function translateDoD(lang = 'nom') { return METHODS.translateDoD(this, lang); };

chinhtienSchema.methods.translateHoD = function translateHoD(lang = 'nom') { return METHODS.translateHoD(this, lang); };

/**
 * Dịch tuần cúng chính tiến sang Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 * { 
 *   _id: 5adcdbca88ccec3c9cb0c633,
 *   qn: 'tổng thất',
 *   nom: '總七',
 *   latestModified: 2018-04-22T19:00:26.318Z 
 * }
 * ```
 * @param {string} lang 
 */
chinhtienSchema.methods.translateTuanCung = function translateTuanCung(lang = 'nom') { return METHODS.translateTuanCung(this, lang); };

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
chinhtienSchema.methods.translateCacTienMa = function translateCacTienMa(lang = 'nom') { return METHODS.translateCacTienMa(this, lang); };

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
chinhtienSchema.methods.translateCacKinhTriTung = function translateCacKinhTriTung(lang = 'nom') { return METHODS.translateCacKinhTriTung(this, lang); };

/**
 * Dịch địa chỉ an táng của chính tiến sang chữ Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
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
chinhtienSchema.methods.translateAnTang = function translateAnTang(lang = 'nom') { return METHODS.translateAnTang(this, lang); };

/**
 * Dịch hưởng thọ, hàm trả về `Promise`, thành công hàm resolve cấu trúc dữ liệu như sau
 * ```
 * {
 *   qn: 'hưởng kỳ di',
 *   nom: '享耆頤'
 * }
 * ```
 * @param {string} lang 
 */
chinhtienSchema.methods.translateHuongTho = function translateHuongTho(lang = 'nom') { return METHODS.translateHuongTho(this, lang); };


chinhtienSchema.methods.huongtho = function huongtho() { return METHODS.huongtho(this); };


const ChinhTienModel = mongoose.model('ChinhTien', chinhtienSchema);


/**
 * Thêm hoặc xóa chính tiến trong danh sách hộ gia đình, hàm trả về một `Promise`
 * 
 * @param {*} chinhtienId string | ObjectId của chính tiến
 * @param {*} familyId string | ObjectId
 * @param {boolean} add phân biệt 2 hành động _add_ hay _remove_ *chinhtienId*
 */
const manipulateChinhTien = (chinhtienId, familyId, add = true) => {
    const chinhtienObjId = ensureObjectId(chinhtienId);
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
                let chinhtienIds = family.cacChinhTien; // null hoặc undefined khi KhachHang mới tạo nhưng chưa cập nhật thông tin

                if (isNil(chinhtienIds)) chinhtienIds = [];

                let candidateChinhtienIds;
                if (add) {
                    // thêm chính tiến
                    candidateChinhtienIds = unionWith(chinhtienIds, [chinhtienObjId], (o1, o2) => o1.equals(o2));
                } else {
                    // xóa chính tiến
                    candidateChinhtienIds = filter(chinhtienIds, (item) => !item.equals(chinhtienObjId));
                }
                updateHoGiaDinh(hogiadinhId, { cacChinhTien: candidateChinhtienIds }).then(
                    hoGd => resolve(hoGd),
                    err => reject(err)
                );
            } else {
                reject(err);
            }
        });
    });
};


/**
 * Tạo mới một instance của ChinhTien, hàm này không insert record nào vào database
 * 
 * @param {*} familyId string | ObjectId hộ gia đình chứa chính tiến này
 * @param {*} ndcId string | Object người đứng cúng
 * @param {*} xhId string | Object xưng hô
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {string} genderId giới tính string | ObjectId
 * @param {number} yob năm sinh
 * @param {number} yod năm mất 
 * @param {string} mod tháng mất
 * @param {string} dod ngày mất
 * @param {string} hod giờ mất, ví dụ tí, sửu, dần, mão, ...
 * @param {*} tuanCungId string | ObjectId
 * @param {array} cacTienMa 
 * @param {array} cacKinhTriTung 
 * @param {*} anTang array [string | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ do user nhập (lưu để đánh index)
 * @param {boolean} active
 */
export function create(
    familyId, ndcId, xhId, personName, genderId, yob, yod, mod, dod, hod, tuanCungId,
    cacTienMa, cacKinhTriTung, anTang, anTangText, active = true
) {
    const nguoiDungCung = ensureObjectId(ndcId);
    const xungHo = ensureObjectId(xhId);
    const tuanCung = ensureObjectId(tuanCungId);
    const hoGiaDinh = ensureObjectId(familyId);
    const gender = ensureObjectId(genderId);

    let properName;
    if (isString(personName)) {
        const [surname, midname, lastname] = common.parseProperNoun(personName);
        properName = { surname, midname, lastname };
    } else {
        properName = personName;
    }

    // const locationIds = ensureArrObjectIds(anTang);

    return new ChinhTienModel({
        hoGiaDinh,
        nguoiDungCung,
        xungHo,
        tuanCung,
        properName,
        gender,
        yearOfBirth: yob,
        yearOfDeath: yod,
        monthOfDeath: mod,
        dayOfDeath: dod,
        hourOfDeath: hod,
        cacTienMa,
        cacKinhTriTung,
        anTang, // : locationIds,
        anTangText,
        active
    });
}


/**
 * Thêm mới một record vào database Chính tiến, hàm đồng thời cập nhật tham chiếu danh sách chính tiến 
 * ở collection KhachHang.
 * 
 * Hàm trả về một `Promise`, thành công hàm trả về chính tiến được tạo mới
 * 
 * @param {*} familyId string | ObjectId hộ gia đình chứa chính tiến này
 * @param {*} ndcId string | Object người đứng cúng
 * @param {*} xhId string | Object xưng hô
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {string} genderId giới tính string | ObjectId
 * @param {number} yob năm sinh
 * @param {number} yod năm mất
 * @param {string} mod tháng mất
 * @param {string} dod ngày mất
 * @param {string} hod giờ mất, ví dụ tí, sửu, dần, mão, ...
 * @param {*} tuanCungId string | ObjectId
 * @param {array} cacTienMa
 * @param {array} cacKinhTriTung
 * @param {*} anTang array [string | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ (dùng để đánh index)
 * @param {boolean} active
 */
export function addNew(
    familyId, ndcId, xhId, personName, genderId, yob, yod, mod, dod, hod, tuanCungId,
    cacTienMa, cacKinhTriTung, anTang, anTangText, active = true
) {
    return new Promise((resolve, reject) => {
        create(
            familyId, ndcId, xhId, personName, genderId, yob, yod, mod, dod, hod,
            tuanCungId, cacTienMa, cacKinhTriTung, anTang, anTangText, active
        ).save((err, chinhtien) => {
            if (!err) {
                if (!isNil(familyId)) {
                    manipulateChinhTien(chinhtien._id, familyId, true).then(
                        hoGd => resolve(chinhtien), // eslint-disable-line
                        err => reject(err)
                    );
                    return;
                }
                resolve(chinhtien);
            } else {
                // console.log('không thể tạo mới record chính tiến', err);
                reject(err);
            }
        });
    });
}

/**
 * Tạo nhiều chính tiến một lúc, tham số `cacChinhTien` là một mảng mà mỗi phần tử tuân theo format
 * ```
 * {
 *   familyId: ..., // tham khảo hàm addNew
 *   ndcId: ...,
 *   xhId: ...,
 *   personName: ...,
 *   genderId: ...,
 *   yob: ...,
 *   yod: ...,
 *   mod: ...,
 *   dod: ...,
 *   hod: ...,
 *   tuanCungId: ...,
 *   cacTienMa: ...,
 *   cacKinhTriTung: ...,
 *   anTang: ...,
 *   anTangText: ...,
 * }
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacChinhTien 
 * @param {array} aggregationResult 
 */
export function addNewMany(cacChinhTien, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const chinhtien = cacChinhTien.shift();
        if (!chinhtien) {
            resolve(aggregationResult);
            return;
        }
        const {
            familyId, ndcId, xhId, personName, genderId, yob, yod, mod, dod, hod,
            tuanCungId, cacTienMa, cacKinhTriTung, anTang, anTangText
        } = chinhtien;
        addNew(
            familyId, ndcId, xhId, personName, genderId, yob, yod, mod, dod, hod,
            tuanCungId, cacTienMa, cacKinhTriTung, anTang, anTangText
        ).then(
            ct => {
                aggregationResult.push(ct);
                addNewMany(cacChinhTien, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Cập nhật thông tin Chính tiến, hàm trả đồng thời cập nhật tham chiếu về danh sách chính tiến ở 
 * collection KhachHang.
 * 
 * Hàm trả về một `Promise`, thành công trả về chính tiến được cập nhật.
 * 
 * @param {*} id string | ObjectId
 * @param {*} familyId string | ObjectId
 * @param {*} ndcId string | ObjectId
 * @param {*} xhId string | ObjectId
 * @param {*} personName 
 * @param {string} genderId giới tính string | ObjectId
 * @param {number} yob 
 * @param {number} yod 
 * @param {string} mod
 * @param {string} dod
 * @param {string} hod ví dụ tí, sửu, dần, mão, ...
 * @param {*} tuanCungId string | ObjectId
 * @param {*} cacTienMa 
 * @param {*} cacKinhTriTung 
 * @param {*} anTang array [string | ObjectId]
 * @param {string} anTangText địa chỉ an táng quốc ngữ (dùng để đánh index)
 * @param {boolean} active
 */
export function update(
    id, familyId = undefined, ndcId = undefined, xhId = undefined, personName = undefined, genderId = undefined,
    yob = undefined, yod = undefined, mod = undefined, dod = undefined, hod = undefined, tuanCungId = undefined,
    cacTienMa = undefined, cacKinhTriTung = undefined, anTang = undefined, anTangText = undefined, active = undefined
) {
    const nguoiDungCung = ensureObjectId(ndcId);
    const xungHo = ensureObjectId(xhId);
    const tuanCung = ensureObjectId(tuanCungId);
    const hoGiaDinh = ensureObjectId(familyId);
    const gender = ensureObjectId(genderId);

    let properName;
    if (isString(personName)) {
        const [surname, midname, lastname] = common.parseProperNoun(personName);
        properName = { surname, midname, lastname };
    } else {
        properName = personName;
    }

    // const locationIds = ensureArrObjectIds(anTang);

    const docToUpdated = pickBy({
        nguoiDungCung,
        xungHo,
        properName,
        gender,
        yearOfBirth: yob,
        yearOfDeath: yod,
        monthOfDeath: mod,
        dayOfDeath: dod,
        hourOfDeath: hod,
        tuanCung,
        cacTienMa,
        cacKinhTriTung,
        anTang, // : locationIds,
        anTangText,
        hoGiaDinh,
        active
    }, (value) => !isUndefined(value));

    return new Promise((resolve, reject) => {
        ChinhTienModel.findByIdAndUpdate(
            id, docToUpdated,
            {
                runValidators: true,
                new: false // trả về document trước khi updated
            },
            (err, chinhtien) => {
                if (!err) {
                    if (hoGiaDinh !== undefined) {
                        const newFamilyId = hoGiaDinh;
                        const oldFamilyId = chinhtien.hoGiaDinh;
                        if (!newFamilyId.equals(oldFamilyId)) {
                            const ctId = chinhtien._id;
                            Promise.all([
                                manipulateChinhTien(ctId, newFamilyId, true),
                                manipulateChinhTien(ctId, oldFamilyId, false)
                            ]).then(
                                values => resolve(chinhtien), // eslint-disable-line
                                err => reject(err)
                            );
                            return;
                        }
                    }
                    resolve(chinhtien);
                } else {
                    reject(err);
                }
            }
        );
    });
}


/**
 * Dạng short-cut của hàm #update Chính tiến, xem định nghĩa class ChinhTien để biết cấu hình các property
 * cần cập nhật.
 * 
 * Hàm đồng thời cập nhật danh sách chính tiến ở collection KhachHang.
 * 
 * Hàm trả về một `Promise`, nếu thành công trả về chính tiến được update
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties các property cần cập nhật, ví dụ _{xungHo: '87a96b76bdfa123fa90'}_
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        nguoiDungCung: undefined,
        xungHo: undefined,
        properName: undefined,
        gender: undefined,
        yearOfBirth: undefined,
        yearOfDeath: undefined,
        monthOfDeath: undefined,
        dayOfDeath: undefined,
        hourOfDeath: undefined,
        tuanCung: undefined,
        cacTienMa: undefined,
        cacKinhTriTung: undefined,
        anTang: undefined,
        anTangText: undefined,
        hoGiaDinh: undefined,
        active: undefined
    };

    const {
        nguoiDungCung, xungHo, properName, gender, yearOfBirth, yearOfDeath, monthOfDeath, dayOfDeath, hourOfDeath,
        tuanCung, cacTienMa, cacKinhTriTung, anTang, anTangText, hoGiaDinh, active
    } = { ...defaultProperties, ...properties };
    return update(
        id, hoGiaDinh, nguoiDungCung, xungHo, properName, gender, yearOfBirth,
        yearOfDeath, monthOfDeath, dayOfDeath, hourOfDeath, tuanCung, cacTienMa,
        cacKinhTriTung, anTang, anTangText, active
    );
}

/**
 * Tự động tạo mới hoặc cập nhật record ChinhTien vào db (bản thân hàm sử dụng lại hàm `addNew` và `update`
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
 * - nguoiDungCung: string | ObjectId | undefined
 * - xungHo: string | ObjectId
 * - properName: string | {surname, midname, lastname} | undefined
 * - gender: string | ObjectId | undefined
 * - yearOfBirth: number | undefined
 * - yearOfDeath: number | undefined
 * - monthOfDeath: string | undefined
 * - dayOfDeath: string | undefined
 * - hourOfDeath: string | undefined, ví dụ tí, sửu, dần, mão, ...
 * - tuanCung: string | ObjectId | undefined
 * - cacTienMa: array | undefined
 * - cacKinhTriTung: array | undefined
 * - anTang: array | undefined
 * - anTangText: string | undefined
 * - hoGiaDinh: string | ObjectId | undefined
 * - active: boolean | undefined
 * 
 * Happy coding!
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties 
 */
export function upsertChinhTien(id, properties = {}) {
    //
    const upsertTask = (_id_, _properties_) => {
        if (!isNil(_id_)) {
            return shortcutUpdate(_id_, _properties_);
        }
        const {
            nguoiDungCung, xungHo, properName, gender, yearOfBirth,
            yearOfDeath, monthOfDeath, dayOfDeath, hourOfDeath,
            tuanCung, cacTienMa, cacKinhTriTung, anTang, anTangText, hoGiaDinh
        } = _properties_;
        return addNew(
            hoGiaDinh, nguoiDungCung, xungHo, properName, gender, yearOfBirth,
            yearOfDeath, monthOfDeath, dayOfDeath, hourOfDeath,
            tuanCung, cacTienMa, cacKinhTriTung, anTang, anTangText
        );
    };

    return new Promise((resolve, reject) => {
        const { anTang } = properties;
        if (anTang && !isEmpty(anTang)) {
            // autoHandlingDiaChiChanged(anTang).then(
            //     locationIds => {
            //         const anTangText = properties.anTangText || getReadableDiaChi(anTang);
            //         const newProps = { ...properties, ...{ anTang: locationIds, anTangText } };
            //         upsertTask(id, newProps).then(
            //             chinhtien => resolve(isMongoObjectId(chinhtien) ? chinhtien : chinhtien._id),
            //             err => reject(err)
            //         );
            //     },
            //     err => reject(err)
            // );
            const anTangText = properties.anTangText || getReadableDiaChi(anTang);
            const newProps = { ...properties, ...{ anTang, anTangText } };
            upsertTask(id, newProps).then(
                chinhtien => resolve(isMongoObjectId(chinhtien) ? chinhtien : chinhtien._id),
                err => reject(err)
            );
        } else {
            upsertTask(id, properties).then(
                chinhtien => resolve(isMongoObjectId(chinhtien) ? chinhtien : chinhtien._id),
                err => reject(err)
            );
        }
    });
}


/**
 * Upsert nhiều chính tiến một lúc vào database, tham số `cacChinhTien` là một mảng mà mỗi phần tử
 * tuân theo format
 * ```
 * [
 *   '5add82e47274ce3ce4f1888c', // id chính tiến cần cập nhật => tham khảo hàm upsertChinhTien
 *   {...} // properties => tham khảo hàm upsertChinhTien
 * ]
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacChinhTien 
 * @param {array} aggregationResult 
 */
export function upsertChinhTienMany(cacChinhTien, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacChinhTien.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        upsertChinhTien(id, properties).then(
            chinhtien => {
                aggregationResult.push(chinhtien);
                upsertChinhTienMany(cacChinhTien, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}


/**
 * Liệt kê tất cả các chính tiến trong database, hàm trả về Query object
 */
export function readAll() {
    return ChinhTienModel.find({});
}


/**
 * Load thông tin Chính tiến tương ứng với `id` cung cấp, hàm trả về Query object.
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return ChinhTienModel.findById(id);
}


/**
 * Xóa Chính tiến khỏi database, hàm trả về Query object.
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return ChinhTienModel.findByIdAndRemove(id);
}


export function readCtHasPopulation(id) {
    return read(id)
        .populate({
            path: 'nguoiDungCung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'xungHo',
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
        .populate({
            path: 'gender',
            select: {
                qn: 1, nom: 1
            },
        })
        .select({
            createdAt: 0,
            __v: 0,
            active: 0
        });
}

ChinhTienModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', ChinhTienModel.collection.name, error);
    }
});

export default ChinhTienModel;
