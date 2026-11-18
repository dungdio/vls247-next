/**
 * Bảng dữ liệu tín chủ, tín chủ là thành viên của một hộ gia đình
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
import TenRieng from './TenRieng';
import NgaySinh from './Date';
import {
    addNew as addNewHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh,
    read as readHoGiaDinh
} from './KhachHang';
import common from '../utils/common';
import { ensureObjectId } from '../utils/model';
import Translator from '../translator/general';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

import { TINCHU_DONG, TINCHU_BANG } from '../constants/common';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const tinchuSchema = new Schema(
    {
        /**
         *  tín chủ này được chọn in hay không?
         */
        printable: {
            type: Boolean,
            default: true
        },

        /**
         *  tín chủ có phải chủ hộ không
         */
        hoh: {
            type: Boolean,
            required: true,
            alias: 'chuHo',
            es_indexed: true,
        },

        /**
         *  họ tên của tín chủ
         */
        properName: {
            type: TenRieng.schema,
            required: true,
            es_indexed: true,
            es_type: 'string',
            es_value: properName => (properName.fullname || common.properName2Fullname(properName)),
        },

        /**
         * Họ tên chưa được pare sang dạng object
         * feild này để phục vụ module search
         */
        nameRaw: {
            type: String,
        },

        /**
         * xưng hô
         */
        xungHo: {
            type: Schema.Types.ObjectId,
            ref: 'XungHo'
        },

        /**
         *  giới tính tín chủ
         */
        gender: {
            type: Schema.Types.ObjectId,
            ref: 'GioiTinh'
        },

        /**
         * ngày sinh của tín chủ (tính theo dương lịch)
         */
        dob: {
            type: NgaySinh.schema,
        },

        /**
         *  pháp danh của tín chủ
         */
        phapDanh: {
            type: String,
        },

        /** vai trò của tín chủ trong hộ gia đình - dùng trong sớ khoán */
        vaiTro: {
            type: String,
            enum: ['con', 'cha', 'mẹ', null],
        },

        /** tuổi (âm) chuộc của tín chủ - dùng trong sớ khoán */
        tuoiChuoc: {
            type: Number,
            min: 0,
        },

        ngachSoRieng: {
            type: Schema.Types.ObjectId,
            ref: 'NgachSo',
        },

        // /** lời cầu của tín chủ */
        // loiCau: {
        //     type: String,
        //     required: false,
        // },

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
            properName: true
        },
        useNestedStrict: true,
        timestamps: {
            updatedAt: 'latestModified'
        },
        // toObject: {
        //     getters: true,
        //     minimize: false
        // },
        toJSON: {
            getters: false,
            minimize: true
        }
    }
);

tinchuSchema.plugin(paginate);
// tinchuSchema.plugin(explain);
// tinchuSchema.plugin(NoDiacriticalMark, { fieldNames: ['properName'] });
useES(tinchuSchema, {
    indexName: 'vlsTinChu',
    typeName: 'tinchu',
    noDiacriticFields: ['properName']
});

// tinchuSchema.index({
//     hoh: -1,
//     latestModified: -1,
// });
tinchuSchema.index({
    hoh: -1,
    printable: -1,
    latestModified: -1,
    active: -1,
});
tinchuSchema.index({
    nameRaw: 1
})
// tinchuSchema.index({ latestModified: -1 });

tinchuSchema.methods.fullname = function fullname() {
    const { properName } = this;
    return properName ? toUpper(properName.fullname) : 'KHÔNG TÊN';
};


tinchuSchema.methods.translateNgachSo = async function translateNgachSo(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tc = this;
    const { ngachSoRieng } = tc;

    if (ngachSoRieng instanceof mongoose.Types.ObjectId) {
        Logger.debug(`bỏ qua không dịch ngạch sớ ${ngachSoRieng}, để fix vấn đề này bạn cần gọi hàm populate trước`);
    } else if (ngachSoRieng) {
        const { _id, nsType, nsName } = ngachSoRieng;
        const cate = `ngachso.${nsType}`;
        const ngachsoTranslationPromise = await Translator.instance.lookupWord(_id, cate, lang);
        ngachsoTranslationPromise.name = nsName;
        return ngachsoTranslationPromise;
    }
    return null;
};


/**
 * Dịch tên tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Thành công trả về tên được dịch, ngược lại trả về lỗi trong Promise.reject
 *
 * Ví dụ kết quả dịch _Phạm Văn Mách_
 * ```
 * [
 *   [ { qn: 'phạm', nom: '范', found: true, dic: 'master' } ],
 *   [ { qn: 'văn', nom: '文', found: true, dic: 'master' } ],
 *   [ { qn: 'mách', nom: '覓', found: true, dic: 'master' } ]
 * ]
 * ```
 *
 * @param {*} lang [lang=nom]
 */
tinchuSchema.methods.translateProperName = function translateProperName(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    if (tinchu.properName) {
        const { surname, midname, lastname } = tinchu.properName;
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`tín chủ này chưa được nhập tên, tạm gọi là ${tinchu.fullname()} (${tinchu._id})`));
};

/**
 * Dịch xưng hô của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Thành công trả về cấu trúc dữ liệu như ví dụ dưới, ngược lại trả thông tin lỗi trong Promise.reject
 * ```
 * { __t: 'XungHo', qn: 'ai đệ', nom: '哀第', xhType: 'gia tiên' }
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translateXungHo = function translateXungHo(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const obj = tinchu.xungHo;

    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin xưng hô trả về null

    if (obj instanceof mongoose.Types.ObjectId) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin xưng hô của tín chủ'));
    } else if (obj) {
        return Promise.resolve(obj);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin xưng hô của tín chủ ${tinchu.fullname()} (${tinchu._id})`));
};

/**
 * Dịch giới tính của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Thành công trả về cấu trúc dữ liệu như ví dụ dưới, ngược lại trả thông tin lỗi trong Promise.reject
 *
 * ```
 * { __t: 'GioiTinh', qn: 'nam', nom: '男' }
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translateGender = function translateGender(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const obj = tinchu.gender;

    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính

    if (obj instanceof mongoose.Types.ObjectId) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        return Promise.resolve(obj);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin giới tính của tín chủ ${tinchu.fullname()} (${tinchu._id})`));
};

/**
 * Dịch pháp danh của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Thành công trả về dữ liệu như mô trả phía dưới, ngược lại lỗi trả về trong hàm Promise.reject
 * ```
 * [
 *   [ 'pháp', '𦝎', true ],
 *   [ 'danh', '爭', true ]
 * ]
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translatePhapDanh = function translatePhapDanh(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const { phapDanh } = tinchu;

    if (!phapDanh) return Promise.resolve(null); // không có thông tin pháp danh trả về null

    if (phapDanh) {
        const [surname, midname, lastname] = common.parseProperNoun(phapDanh);
        // return Translator.instance.translateText(phapDanh);
        return Translator.instance.translateProperName([surname, midname, lastname]);
    }
    return Promise.reject(new Error(`không tìm thấy thông tin pháp danh của tín chủ ${tinchu.fullname()} (${tinchu._id})`));
};

// /**
//  * Dịch lời cầu của tín chủ sang chữ Nôm, hàm trả về `Promise`
//  *
//  * Thành công trả về dữ liệu như mô trả phía dưới, ngược lại lỗi trả về trong hàm Promise.reject
//  * ```
//  * [
//  *   [ 'lời', '𦝎', true ],
//  *   [ 'cầu', '爭', true ]
//  * ]
//  * ```
//  *
//  * @param {*} lang
//  */
// tinchuSchema.methods.translateLoiCau = function translateLoiCau(lang = 'nom') {
//     if (lang !== 'nom') {
//         throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
//     }
//     const tinchu = this;
//     if (tinchu.loiCau) {
//         return Translator.instance.translateText(tinchu.loiCau);
//     }
//     return Promise.reject(new Error(`không tìm thấy lời cầu của tín chủ ${tinchu._id}`));
// };

/**
 * Dịch sao của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Nếu thành công trả về dữ liệu như mô tả ở dưới, ngược lại lỗi trả về trong hàm Promise.reject
 * ```
 * {
 *   saoType: 'không xấu',
 *   __t: 'Sao',
 *   _id: 5acdd48b80b5f12d6c88796f,
 *   qn: 'la hầu',
 *   nom: '羅侯',
 *   latestModified: 2018-04-11T09:25:31.846Z
 * }
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translateSao = function translateSao(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    return new Promise((resolve, reject) => {
        tinchu.sao().then(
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
};

/**
 * Dịch vận hạn của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Nếu thành công trả về dữ liệu như mô tả ở dưới, ngược lại lỗi trả về trong hàm Promise.reject
 * ```
 * {
 *   __t: 'VanHan',
 *   _id: 5ad48f69ec482603242ef78e,
 *   qn: 'tam kheo',
 *   nom: '慚𩨼',
 *   latestModified: 2018-04-16T11:56:25.599Z
 * }
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translateVanHan = function translateVanHan(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    return new Promise((resolve, reject) => {
        tinchu.vanHan().then(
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
};

/**
 * Dịch cung mệnh của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Nếu thành công trả về dữ liệu như mô tả ở dưới, ngược lại lỗi trả về trong hàm Promise.reject
 * ```
 * {
 *   __t: 'CungMenh',
 *   _id: 5ad495465a25a9382ca8540d,
 *   qn: 'ly',
 *   nom: '離',
 *   latestModified: 2018-04-16T12:21:26.372Z
 * }
 * ```
 *
 * @param {*} lang
 */
tinchuSchema.methods.translateCungMenh = function translateCungMenh(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    return new Promise((resolve, reject) => {
        tinchu.cungMenh().then(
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
};


/**
 * tính can chi của năm sinh tín chủ, hàm này synchronize trả về luôn kết quả
 */
tinchuSchema.methods.canChiYearOfBirth = function canChiYearOfBirth() {
    const tinchu = this;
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
};

/**
 * Translate can chi năm sinh của tín chủ, hàm trả về `Promise`
 *
 * @param {string} lang
 */
tinchuSchema.methods.translateYoB = function translateYoB(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    try {
        const canchiQn = tinchu.canChiYearOfBirth();
        if (!canchiQn) return Promise.resolve(null); // tín chủ không nhập ngày tháng năm sinh
        const canchiNom = Translator.instance.translateCanChi(canchiQn);
        return Promise.resolve({
            qn: canchiQn, nom: canchiNom
        });
    } catch (error) {
        return Promise.reject(new Error(`không thể dịch can chi năm sinh của tín chủ ${tinchu.fullname()} (${tinchu._id}) do không có năm sinh`));
    }
};

tinchuSchema.methods.translateMoB = function transalteMoB(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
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
    return Promise.reject(new Error(`không thể dịch tháng sinh của tín chủ ${tinchu.fullname()} (${tinchu._id})`));
};

tinchuSchema.methods.translateDoB = function translateDoB(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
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
    return Promise.reject(new Error(`không thể dịch ngày sinh của tín chủ ${tinchu.fullname()} (${tinchu._id})`));
};

/**
 * Translate bàng động của tín chủ sang chữ Nôm, hàm luôn trả về `Promise` resolve,
 * nếu thành công hàm resolve **{qn, nom}** của bàng động, nếu tín chủ chưa đủ tuổi
 * tính bàng động hàm resolve `undefined`.
 *
 * @param {string} lang
 */
tinchuSchema.methods.translateBangDong = function translateBangDong(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const bd = tinchu.bangDong();
    return Promise.resolve(bd ? Translator.instance.translateBangDong(bd) : undefined);
};

/**
 * Dịch tuổi chuộc sang chữ Nôm, hàm trả về `Promise` và luôn là resolve
 * Nếu thành công trả về cấu trúc
 * ```
 * {
 *   hanviet: 'ngữ thập nhất',
 *   nom: '五十一',
 *   name: 51
 * }
 * ```
 * ngược lại resolve(undefined)
 *
 * @param {string} lang
 */
tinchuSchema.methods.translateTuoiChuoc = function translateTuoiChuoc(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const { tuoiChuoc } = tinchu;
    let tuoiChuocTC;
    if (tuoiChuoc) {
        tuoiChuocTC = Translator.instance.translateDecimal(tuoiChuoc);
        if (tuoiChuocTC) tuoiChuocTC.name = tuoiChuoc;
    }
    return Promise.resolve(tuoiChuocTC || undefined);
};

/**
 * Dịch năm chuộc sang chữ Nôm, hàm trả về `Promise` và luôn là resolve
 * Nếu thành công trả về cấu trúc
 * ```
 * {
 *   qn: 'mậu tuất',
 *   nom: '戊戌',
 *   name: 2018,
 * }
 * ```
 * ngược lại resolve(undefined)
 *
 * @param {string} lang
 */
tinchuSchema.methods.translateNamChuoc = function translateNamChuoc(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const tinchu = this;
    const namChuoc = tinchu.namChuoc();
    if (namChuoc) {
        const canchi = common.canChiOfYear(namChuoc);
        const canchiNom = Translator.instance.translateCanChi(canchi);
        return Promise.resolve({
            qn: canchi, nom: canchiNom, name: namChuoc,
        });
    }
    return Promise.resolve(undefined);
};

/**
 * tính tuổi của tín chủ (theo âm lịch hoặc dương lịch), hàm này synchronize trả về luôn kết quả
 *
 * @param {booelean} amLich tính tuổi theo dương lịch hay âm lịch, mặc định là `true`
 */
tinchuSchema.methods.age = function age(amLich = true) {
    const tinchu = this;
    const { dob } = tinchu;
    if (!dob || (dob && !dob.year)) return null; // tín chủ không có ngày tháng năm sinh
    // if (!(tinchu.dob instanceof Date)) {
    //     throw new Error(`không thể tính tuổi cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không rõ năm sinh`);
    // }
    const currentAge = common.currentYear() - dob.year; // tinchu.dob.getFullYear();
    return amLich ? currentAge + 1 : currentAge;
};

/**
 * Năm mà tín chủ được chuộc (dùng cho sớ khoán), ví dụ hàm trả về 2018 nếu thành công
 * hoặc trả về `undefined` nếu có lỗi xẩy ra hoặc tín chủ không cung cấp đủ thông tin
 * để tính năm chuộc.
 */
tinchuSchema.methods.namChuoc = function namChuoc() {
    const tinchu = this;
    if (!isNil(tinchu.tuoiChuoc)) {
        try {
            const tuoiAmHienTai = tinchu.age();
            if (tuoiAmHienTai) {
                return common.currentYear() + ((tinchu.tuoiChuoc || 1) - tuoiAmHienTai);
            }
        } catch (error) {
            Logger.error(`không thể tính năm chuộc của tín chủ ${tinchu.fullname()} (${tinchu._id}) do`, error);
        }
    }
    return undefined;
};

/**
 * FIXME: tạm thời dùng giải pháp này để xác định giới tính của tín chủ nhược điểm của giải pháp
 * FIXME: này là không update được điều kiện khi bảng GioiTinh cập nhật lại dữ liệu.
 *
 * @param {string} gender
 */
const isMale = (gender) => (gender === 'nam' || gender === 'tăng');


/**
 * Tính sao của tín chủ, hàm trả về `Promise`
 *
 * Thành công hàm trả về string - tên của sao, có lỗi trả về trong Promise.reject
 */
tinchuSchema.methods.sao = function sao() {
    const tinchu = this;
    const obj = tinchu.gender;
    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính nên không tính sao
    if (obj instanceof mongoose.Types.ObjectId) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        try {
            const { qn } = obj;
            const age = tinchu.age(true); // tuổi mụ
            if (!age) return Promise.resolve(null); // tín chủ không có thông tin ngày tháng năm sinh
            const gt = qn.toLowerCase();
            const sao = common.tinhSao(age, isMale(gt));
            return Promise.resolve(sao);
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return Promise.reject(new Error(`không thể tính sao cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không có thông tin giới tính`));
};


/**
 * Tính vận hạn của tín chủ, hàm trả về `Promise`
 *
 * Thành công hàm trả về string - tên của vận hạn, có lỗi trả về trong Promise.reject
 */
tinchuSchema.methods.vanHan = function vanHan() {
    const tinchu = this;
    const obj = tinchu.gender;
    if (!obj) return Promise.resolve(null); // tín chủ không có thông tin giới tính
    if (obj instanceof mongoose.Types.ObjectId) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj) {
        try {
            const { qn } = obj;
            const age = tinchu.age(true); // tuổi mụ
            if (!age) return Promise.resolve(null); // tín chủ không có thông tin ngày tháng năm sinh
            const gt = qn.toLowerCase();
            const han = common.tinhVanHan(age, isMale(gt));
            return Promise.resolve(han);
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return Promise.reject(new Error(`không thể tính hạn cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không có thông tin giới tính`));
};


/**
 * Tính cung mệnh của tín chủ, hàm trả về `Promise`
 *
 * Thành công hàm trả về string - tên của cung mệnh, có lỗi trả về trong Promise.reject
 */
tinchuSchema.methods.cungMenh = function cungMenh() {
    const tinchu = this;
    const obj = tinchu.gender;

    if (!(obj && tinchu.dob)) return Promise.resolve(null); // thiếu một trong 2 điều kiện giới tính và ngày tháng năm sinh thì không tính cung mệnh

    // if (!(tinchu.dob instanceof Date)) {
    //     return Promise.reject(new Error(`không thể tính cung mệnh cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không rõ năm sinh`));
    // }

    if (obj instanceof mongoose.Types.ObjectId) {
        return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin giới tính của tín chủ'));
    } else if (obj && tinchu.dob.year) {
        const { qn } = obj;
        const gt = qn.toLowerCase();
        const cungmenh = common.tinhCungMenh(tinchu.dob.year, isMale(gt));
        return Promise.resolve(cungmenh);
    }
    return Promise.reject(new Error(`không thể tính cung mệnh cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không có thông tin giới tính`));
};

/**
 * Tính `bàng` và `động` cho tín chủ theo tuổi âm lịch hiện tại
 */
tinchuSchema.methods.bangDong = function bangDong() {
    const tinchu = this;
    if (tinchu.dob) {
        // if (!(tinchu.dob instanceof Date)) {
        //     return Promise.reject(new Error(`không thể tính bàng động cho tín chủ ${tinchu.fullname()} (${tinchu._id}) do không rõ năm sinh`));
        // }
        const ageAL = this.age(true);
        if (ageAL) {
            let bd = TINCHU_DONG;
            if (ageAL % 2 === 0) bd = TINCHU_BANG; // tuỗi chẵn là bàng, tuổi lẻ là động
            if (ageAL > 10 && ageAL < 121) return bd;
        }
    }
    return null;
};

/**
 * Vai trò của tín chủ, hoặc là cha, mẹ, con hoặc null nếu không xác định được vai trò của tín chủ trong hộ gia đình
 */
tinchuSchema.methods.familyRole = function familyRole() {
    const tinchu = this;
    return Promise.resolve(tinchu.vaiTro || null);
};


const TinChuModel = mongoose.model('TinChu', tinchuSchema);


/**
 * Thêm hoặc xóa tín chủ trong danh sách hộ gia đình thuộc bảng _KhachHang_, hàm này sinh ra với mục đích
 * hỗ trợ đồng bộ dữ liệu khi thêm/sửa/xóa dữ liệu tín chủ ở bảng _TinChu
 *
 * @param {*} tcId string | ObjectId của tín chủ
 * @param {*} familyId string | ObjectId
 * @param {boolean} add
 */
const manipulateHoGiaDinh = (tcId, familyId, add = true) => new Promise((resolve, reject) => {
    const tinchuId = ensureObjectId(tcId);
    const hogiadinhId = ensureObjectId(familyId);
    readHoGiaDinh(hogiadinhId).exec((err, family) => {
        if (!err) {
            if (!family) {
                // FIXED: trường hợp tín chủ được tạo nhưng không thuộc về một hộ gia đình nào
                // case này chỉ xẩy ra khi test/dev thực tế không thể xẩy ra trường hợp này
                resolve();
                return;
            }
            let cacTinChuIds = family.giaQuyen;
            if (isNil(cacTinChuIds)) cacTinChuIds = [];
            // console.log('-- danh sách các tín chủ nguyên thủy', cacTinChuIds);
            let candidateTinchuIds;
            if (add) {
                // thêm tín chủ
                candidateTinchuIds = unionWith(cacTinChuIds, [tinchuId], (o1, o2) => o1.equals(o2));
                // console.log('-- sau khi thêm tín chủ', candidateTinchuIds);
            } else {
                // xóa tín chủ
                candidateTinchuIds = filter(cacTinChuIds, (item) => !item.equals(tinchuId));
                // console.log('-- sau khi xóa tín chủ', candidateTinchuIds);
            }
            updateHoGiaDinh(hogiadinhId, { giaQuyen: candidateTinchuIds }).then(
                hoGd => resolve(hoGd),
                err => reject(err)
            );
        } else {
            // console.log('không load được thông tin hộ gia đình', hogiadinhId, err);
            reject(err);
        }
    });
});


/**
 * Tạo một instance của Tín chủ, hàm này không tạo mới record Tín chủ trong database.
 *
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {*} xungHoId string | ObjectId
 * @param {*} genderId string | ObjectId
 * @param {*} birthday string | Date nhập thoe định dạng dd/mm/yyyy và không được lớn hơn thời gian hiện tại
 * @param {boolean} hoh
 * @param {*} familyId string | ObjectId
 * @param {*} active
 */
export function create(personName, xungHoId, genderId, birthday, hoh, familyId, ngachSoRiengId, active = true) {
    let properName;
    if (isString(personName)) {
        const [surname, midname, lastname] = common.parseProperNoun(personName);
        properName = { surname, midname, lastname };
    } else {
        properName = personName;
    }
    const hoGiaDinh = ensureObjectId(familyId);
    const gender = ensureObjectId(genderId);
    const dob = isString(birthday) ? common.parseVlsDate(birthday) : birthday;
    const xungHo = ensureObjectId(xungHoId);
    const ngachSoRieng = ensureObjectId(ngachSoRiengId);

    return new TinChuModel({
        hoh,
        gender,
        dob,
        hoGiaDinh,
        properName,
        nameRaw: properName ? common.properName2Fullname(properName) : undefined,
        xungHo,
        ngachSoRieng,
        active
    });
}


/**
 * Tạo mới một record trong database, hàm đồng thời cập nhật tham chiếu tín chủ của collection KhachHang
 *
 * Dùng hàm này trong trường hợp đã biết tín chủ này thuộc hộ gia đình nào (nghĩa là trước đấy record hộ gia
 * đình/khách hàng đã được tạo)
 *
 * Hàm trả về một `Promise`
 *
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {*} xungHoId string | ObjectId
 * @param {*} genderId string | ObjectId
 * @param {*} birthday string | Date nhập thoe định dạng dd/mm/yyyy và không được lớn hơn thời gian hiện tại
 * @param {boolean} hoh có phải là chủ hộ không
 * @param {*} familyId string | ObjectId
 * @param {boolean} printable
 * @param {string} phapDanh
 * @param {string} vaiTro vai trò của tín chủ (cha, mẹ, con) - dùng trong sớ khoán
 * @param {number} tuoiChuoc tuổi (âm) của tín chủ (con) khi chuộc - dùng trong sớ khoán
 * @param {boolean} active
 */
export function addNew(
    personName, xungHoId, genderId, birthday, hoh, familyId,
    printable = true, phapDanh = null, active = true,
    vaiTro = null, tuoiChuoc = null, ngachSoRiengId = null
) {
    return new Promise((resolve, reject) => {
        const tinChu = create(personName, xungHoId, genderId, birthday, hoh, familyId, ngachSoRiengId, active);
        tinChu.set({
            printable, phapDanh, vaiTro, tuoiChuoc
        });
        tinChu.save((err, tinchu) => {
            if (!err) {
                if (!isNil(familyId)) {
                    manipulateHoGiaDinh(tinchu._id, familyId, true).then(
                        (hoGd) => resolve(tinchu), // eslint-disable-line
                        err => reject(err)
                    );
                    return;
                }
                resolve(tinchu);
            } else {
                // console.log('không thể tạo mới new record tín chủ', err);
                reject(err);
            }
        });
    });
}

/**
 * Tạo mới nhiều tín chủ một lúc, hàm nhận vào tham số `cacTinChu` là một mảng mà mỗi phần tử có cấu trúc
 * như ví dụ sau
 * ```
 * {
 *   personName: 'Nguyễn Văn A',
 *   xungHoId: '5afd52d4a9f4423c3c18a52d', // hoặc ObjectId
 *   genderId: '5afd52d4a9f4423c3c18a52e', // hoặc ObjectId
 *   birthday: '12/1/2017', // hoặc Date()
 *   hoh: true,
 *   familyId: '5afd52d4a9f4423c3c18a52f', // hoặc ObjectId
 *   printable: true,
 *   phapDanh: 'không',
 *   vaiTro: null,
 *   tuoiChuoc: null,
 *   ngachSoRieng
 * }
 * ```
 * Hàm trả về một `Promise`, nếu thành công resolve([tinchu]) mảng các tín chủ được tạo, ngược lại
 * resolve(err) tương ứng.
 *
 * @param {array} cacTinChu các thông tin cần thiết để tạo các tín chủ
 * @param {array} aggregationResult lưu các tín chủ được thêm mới
 */
export function addNewMany(cacTinChu, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const tinchu = cacTinChu.shift();
        if (!tinchu) {
            resolve(aggregationResult);
            return;
        }
        const {
            personName, xungHoId, genderId, birthday, hoh, familyId, printable, phapDanh, vaiTro, tuoiChuoc, ngachSoRieng
        } = tinchu;
        addNew(
            personName, xungHoId, genderId, birthday, hoh, familyId, !!printable,
            phapDanh || null, true, vaiTro || null, tuoiChuoc || null, ngachSoRieng
        ).then(
            tc => {
                aggregationResult.push(tc);
                addNewMany(cacTinChu, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

// /**
//  * Tạo mới một record Tín chủ trong database, hộ gia đình mà tín chủ này thuộc về cũng sẽ tự động được tạo
//  * theo.
//  *
//  * Hàm này dùng trong trường hợp khi user cần tạo mới một hộ gia đình và cung cấp kèm theo thông tin của tín
//  * chủ là chủ hộ của hộ gia đình này.
//  *
//  * @param {*} personName string | object {surname, midname, lastname}
//  * @param {*} xungHoId string | ObjectId
//  * @param {*} genderId string | ObjectId
//  * @param {*} birthday string | Date nhập thoe định dạng dd/mm/yyyy và không được lớn hơn thời gian hiện tại
//  * @param {*} hoh thông tin này không có ý nghĩa, tín chủ được tạo bởi hàm này luôn là chủ hộ
//  * @param {boolean} printable
//  * @param {string} phapDanh
//  * @param {string} vaiTro 1 trong 3 giá trị 'cha', 'mẹ', 'con'
//  * @param {number} tuoiChuoc
//  * @param {string} cellphone
//  * @param {string} address địa chỉ giao dịch (dùng trong hộ gia đình)
//  * @param {*} notes ghi chú
//  * @param {callback} handleError hàm này nhận tham số là object `err` mô tả lỗi
//  * @param {callback} handleSuccess hàm này nhận tham số là object `tinchu` mô tả document TinChu vừa được added.
//  */
// export function addNewWithFamily(
//     personName, xungHoId, genderId, birthday, hoh = true, printable = true, phapDanh = null,
//     vaiTro = null, tuoiChuoc = null, cellphone = null, address = null, notes = null,
//     handleError = undefined, handleSuccess = undefined
// ) {
//     addNewHoGiaDinh(cellphone, address, notes)
//         .then(
//             (family) => {
//                 // tín chủ
//                 const tc = create(personName, xungHoId, genderId, birthday, true, family._id);
//                 tc.set({
//                     printable, phapDanh, vaiTro, tuoiChuoc
//                 });
//                 tc.save((err, tinChu) => {
//                     if (err) {
//                         // lỗi không tạo mới được tín chủ
//                         if (isFunction(handleError)) handleError(err);
//                     } else {
//                         // đã tạo thành công, giờ update lại thông tin giaQuyen và chuHo của hộ gia đình
//                         updateHoGiaDinh(family._id, {
//                             giaQuyen: [tinChu._id],
//                             chuHo: tinChu._id
//                         }).then(
//                             tinChu => {
//                                 if (isFunction(handleSuccess)) handleSuccess(tinChu);
//                             },
//                             err => {
//                                 if (isFunction(handleError)) handleError(err);
//                             }
//                         );
//                     }
//                 });
//             },
//             (err) => {
//                 if (isFunction(handleError) && err) {
//                     // lỗi không tạo mới được hộ gia đình
//                     handleError(err);
//                 }
//             }
//         )
//         .catch((err) => {
//             if (isFunction(handleError) && err) {
//                 // lỗi không tạo mới được hộ gia đình
//                 handleError(err);
//             }
//         });
// }

/**
 * Cập nhật lại thông tin của tín chủ
 * Hàm này đồng thời cập nhật lại các tham chiếu về tín chủ trong bảng _KhachHang_
 *
 * Hàm trả về một `Promise`
 *
 * @param {*} id string | ObjectId
 * @param {boolean} printable
 * @param {boolean} hoh
 * @param {*} personName string | object {surname, midname, lastname}
 * @param {*} gender string | ObjectId
 * @param {*} birthday string | Date nhập thoe định dạng dd/mm/yyyy và không được lớn hơn thời gian hiện tại
 * @param {string} phapDanh
 * @param {*} hoGiaDinh string | ObjectId
 * @param {*} xungHoId string | ObjectId
 * @param {boolean} active
 * @param {string} vaiTro
 * @param {number} tuoiChuoc
 */
export function update(
    id, printable = undefined, hoh = undefined, personName = undefined, gender = undefined,
    birthday = undefined, phapDanh = undefined, hoGiaDinh = undefined, xungHoId = undefined,
    active = undefined, vaiTro = undefined, tuoiChuoc = undefined, ngachSoRiengId = undefined
) {
    return new Promise((resolve, reject) => {
        const genderId = ensureObjectId(gender);
        const familyId = ensureObjectId(hoGiaDinh);
        const dob = isString(birthday) ? common.parseVlsDate(birthday) : birthday;
        const xungHo = ensureObjectId(xungHoId);
        const ngachSoRieng = ensureObjectId(ngachSoRiengId);
        let properName;
        if (isString(personName)) {
            const [surname, midname, lastname] = common.parseProperNoun(personName);
            properName = { surname, midname, lastname };
        } else {
            properName = personName;
        }
        const docToUpdated = pickBy({
            printable,
            hoh,
            properName,
            nameRaw: properName ? common.properName2Fullname(properName) : undefined,
            gender: genderId,
            dob,
            phapDanh,
            hoGiaDinh: familyId,
            xungHo,
            active,
            vaiTro,
            tuoiChuoc,
            ngachSoRieng
        }, (value) => !isUndefined(value));

        // cập nhật thông tin tín chủ
        TinChuModel.findByIdAndUpdate(
            id, docToUpdated,
            {
                runValidators: true,
                new: false // trả về document trước khi update hay sau khi update
            },
            (err, tinchuDoc) => {
                // cập nhật ngược lại KhachHang collection
                if (err) {
                    reject(err);
                } else {
                    if (familyId !== undefined) {
                        const oldFamilyId = tinchuDoc.hoGiaDinh;
                        const newFamilyId = familyId;
                        const tinchuId = tinchuDoc._id;
                        // console.log('oldfamily vs newfamily', oldFamilyId, newFamilyId);
                        if (!newFamilyId.equals(oldFamilyId)) {
                            Promise.all([
                                manipulateHoGiaDinh(tinchuId, newFamilyId, true),
                                manipulateHoGiaDinh(tinchuId, oldFamilyId, false)
                            ])
                                .then(values => { // eslint-disable-line
                                    // values là mảng gồm 2 document thuộc bảng _KhachHang_ được thêm và xóa tín chủ tương ứng
                                    resolve(tinchuDoc._id);
                                })
                                .catch(err => {
                                    // console.error('đồng bộ dữ liệu sau khi cập nhật tín chủ bị lỗi', err);
                                    reject(err);
                                });
                            return;
                        }
                    }
                    resolve(tinchuDoc._id);
                }
            }
        );
    });
}


/**
 * Dạng short-cut của hàm #update tín chủ, xem hàm #update để rõ thêm các property
 *
 * @param {*} id string | ObjectId
 * @param {*} properties chứa các property cần cập nhật, ví dụ _{printable: true, properName: 'Phan Em'}_
 */
export function shortcutUpdate(id, properties) {
    const defaultProperties = {
        printable: undefined,
        hoh: undefined,
        properName: undefined,
        gender: undefined,
        dob: undefined,
        phapDanh: undefined,
        hoGiaDinh: undefined,
        xungHo: undefined,
        active: undefined,
        vaiTro: undefined,
        tuoiChuoc: undefined,
        ngachSoRieng: undefined,
    };
    const {
        printable, hoh, properName, gender, dob, phapDanh, hoGiaDinh, xungHo, active, vaiTro, tuoiChuoc, ngachSoRieng
    } = { ...defaultProperties, ...properties };
    return update(
        id, printable, hoh, properName, gender, dob, phapDanh,
        hoGiaDinh, xungHo, active, vaiTro, tuoiChuoc, ngachSoRieng
    );
}

/**
 * Hàm hỗ trợ câp nhật thông tin nhiều tín chủ một lúc, tham số `cacTinChu` là một mảng chứa thông
 * tin các tín chủ cần cập nhật, mỗi phần tử của mảng này tuân theo format như ví dụ sau
 * ```
 * [
 *   '5afd52d4a9f4423c3c18a52d', // id của tín chủ cần cập nhật
 *   {
 *   ... // properties cần cập nhật, tham khảo chi tiết ở hàm update hoặc shortcutUpdate
 *   }
 * ]
 * ```
 *
 * @param {array} cacTinChu các thông tin cần thiết để cập nhật tín chủ
 * @param {array} aggregationResult mảng lưu các tinchuId được cập nhật
 */
export function updateMany(cacTinChu, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacTinChu.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        shortcutUpdate(id, properties).then(
            tcId => {
                aggregationResult.push(tcId);
                updateMany(cacTinChu, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Insert hoặc update tín chủ, tham số `properties` là một object có các thuộc tính sau
 * ```
 * {
 *   printable: true | false | undefined,
 *   hoh: true | false | undefined,
 *   properName: string | object {surname, midname, lastname} | undefined
 *   gender: string | ObjectId | undefined
 *   dob: string | Date | undefined, nhập thoe định dạng dd/mm/yyyy và không được lớn hơn thời gian hiện tại
 *   phapDanh: string | undefined
 *   hoGiaDinh: string | ObjectId | undefined
 *   xungHo: string | ObjectId | undefined
 *   active: true | false | undefined
 *   vaiTro: string | undefined
 *   tuoiChuoc: number | undefined
 * }
 * ```
 * Hàm trả về một `Promise`
 *
 * @param {*} id string | ObjectId
 * @param {*} properties các thuộc tính như mô tả bên trên
 */
export function upsertTinChu(id, properties) {
    if (isNil(id)) {
        // insert
        const {
            printable, hoh, properName, gender, dob,
            phapDanh, hoGiaDinh, xungHo, vaiTro, tuoiChuoc, ngachSoRieng
        } = properties;
        return addNew(
            properName, xungHo, gender, dob, hoh, hoGiaDinh, printable,
            phapDanh, true, vaiTro, tuoiChuoc, ngachSoRieng
        ).then(tinchu => tinchu._id); // trả về ObjectId của Tín chủ để đồng bộ với kết quả của hàm shortcutUpdate
    }
    // update
    return shortcutUpdate(id, properties);
}

/**
 * Upsert nhiều tín chủ vào database cùng một lúc, tham số `cacTinChu` là một mảng mà mỗi phần tử
 * tuân theo format
 * ```
 * [
 *   '5afd52d4a9f4423c3c18a52d', // string | ObjectId của tín chủ => tham khảo chi tiết hàm upsertTinChu
 *   {...} // properties => tham khảo chi tiết hàm upsertTinChu
 * ]
 * ```
 *
 * Hàm trả về một `Promise`
 *
 * @param {array} cacTinChu các tín chủ cần upsert
 * @param {array} aggregationResult
 */
export function upsertTinChuMany(cacTinChu, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const pair = cacTinChu.shift();
        if (!pair) {
            resolve(aggregationResult);
            return;
        }
        const [id, properties] = pair;
        upsertTinChu(id, properties).then(
            tinchu => {
                aggregationResult.push(tinchu);
                upsertTinChuMany(cacTinChu, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Lấy toàn bộ dữ liệu tín chủ có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return TinChuModel.find({});
}


/**
 * Lấy dữ liệu của tín chủ có id tương ứng, hàm trả về Query object
 *
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return TinChuModel.findById(id);
}


/**
 * Xóa tín chủ khỏi database, hàm trả về đối tượng Query
 *
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return TinChuModel.findByIdAndRemove(id);
}


/**
 * Giống hàm `readAll` tuy nhiên 2 trường thông tin `xưng hô` và `giới tính` sẽ được _populate_
 * trong kết quả trả về.
 */
export function readAllWithXHGT() {
    return readAll()
        .populate({
            path: 'xungHo',
            select: {
                qn: 1, nom: 1, xhType: 1, _id: 0, __t: 0
            }
        })
        .populate({
            path: 'ngachSoRieng',
            select: {
                qn: 1, nom: 1, nsType: 1, _id: 1, nsName: 1
            }
        })
        .populate({
            path: 'gender',
            select: {
                qn: 1, nom: 1, _id: 0, __t: 0
            }
        });
}


/**
 * Giống hàm `read` tuy nhiên 2 trường thông tin `xưng hô` và `giới tính` sẽ được _populate_
 * trong kết quả trả về.
 *
 * @param {*} id string | ObjectId
 */
export function readWithXHGT(id) {
    return read(id)
        .populate({
            path: 'xungHo',
            select: {
                qn: 1, nom: 1, xhType: 1, _id: 1,
            }
        })
        .populate({
            path: 'ngachSoRieng',
            select: {
                qn: 1, nom: 1, nsType: 1, _id: 1, nsName: 1
            }
        })
        .populate({
            path: 'gender',
            select: {
                qn: 1, nom: 1, _id: 1,
            }
        });
}

export const loadTinChuByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await TinChuModel.paginate(
        {
            active: true, ...conditions,
        },
        {
            select: {
                active: 0, __v: 0
            },
            sort: {
                latestModified: -1,
            },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
        }
    );
    return {
        docs, // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

TinChuModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', TinChuModel.collection.name, error);
    }
});

export default TinChuModel;
