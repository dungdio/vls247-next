import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import filter from 'lodash/filter';
import isNull from 'lodash/isNull';
import isString from 'lodash/isString';

import { readFromCache, saveToCache } from '../caching/simplecached';
import constants from '../constants/models';
import {
    VLSTPL_DEFAULT_DPI,
    VLSTPL_DEFAULT_FONT_NAME,
    VLSTPL_DEFAULT_FONT_SIZE,
    TEMPLATE_DEFAULT_WIDTH,
    TEMPLATE_DEFAULT_HEIGHT,
    TEMPLATE_DEFAULT_PADDING_TOP,
    TEMPLATE_DEFAULT_PADDING_BOTTOM,
    TEMPLATE_DEFAULT_PADDING_LEFT,
    TEMPLATE_DEFAULT_PADDING_RIGHT,
    TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
    PAPER_A4,
    PAPER_A2,
    PAPER_A3,
    PAPER_A3S,
    PAPER_LONG,
    PAPER_SUPPER_LONG
} from '../vlstpl_engine/constant';
import Translator from '../translator/general';
import commonUtils from '../utils/common';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * Cấu hình in và hiển thị mặc định cho mỗi loại giấy (A3/A3s/long/super_long/A2)
 *
 * @param {string} name tên của loại giấy dùng khi in
 */
export const getPaperTypeConfig = (name) => {
    switch (name) {
        case PAPER_A3:
            return {
                height: 297,
                width: 420,
                fontSize: {
                    qn: 9,
                    nom: 23,
                    songngu: 10
                }
            };
        case PAPER_A3S:
            return {
                height: 300,
                width: 470,
                fontSize: {
                    qn: 9,
                    nom: 24,
                    songngu: 10
                }
            };
        case PAPER_LONG:
            return {
                height: 300,
                width: 550,
                fontSize: {
                    qn: 15,
                    nom: 24,
                    songngu: 10
                }
            };
        case PAPER_SUPPER_LONG:
            return {
                height: 300,
                width: 790,
                fontSize: {
                    qn: 24,
                    nom: 24,
                    songngu: 10
                }
            };
        case PAPER_A2:
            return {
                height: 420,
                width: 600,
                fontSize: {
                    qn: 35,
                    nom: 35,
                    songngu: 15
                }
            };
        case PAPER_A4:
            return {
                height: 210,
                width: 297,
                fontSize: {
                    qn: 6,
                    nom: 13,
                    songngu: 5
                }
            };
        default:
            return {
                height: 300,
                width: 470,
                fontSize: {
                    qn: 9,
                    nom: 24,
                    songngu: 10
                }
            };
    }
};

const SettingsSoSchema = new Schema(
    {
        /**
         * @deprecated
         * có in tất cả thành viên vào 1 sớ không
         */
        isPrintAllInOne: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện bản mệnh sinh không
         */
        isHienBanMenhSinh: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện hành canh không
         */
        isHienHanhCanh: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện sao không
         */
        isHienTinhQuan: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện bát quoái không
         */
        isHienBatQuai: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện vận hạn không
         */
        isHienVanHan: {
            type: Boolean,
            default: true
        },
        isHienNgachSoRieng: {
            type: Boolean,
            default: true
        },
        isTranslateNumber: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có ngắt dòng tín chủ không
         * tức là tín chủ tràn 1 cột có đẩy sang cột mới không
         */
        isNgatDongTinChu: {
            type: Boolean,
            default: true
        },

        /**
         * @deprecated
         */
        isNgatDongGiaTien: {
            type: Boolean,
            default: true,
        },

        /**
         * @deprecated
         * hiện thông tin tín chủ dạng rút gọn
         */
        isTinChuShortForm: {
            type: Boolean,
            default: false
        },
        /**
         * @deprecated
         * có ngắt dòng địa chỉ, mỗi địa chỉ sẽ chiếm riêng một cột
         */
        isNgatDongDiaChi: {
            type: Boolean,
            default: true
        },
        /**
         * có in sớ trống không
         */
        isInSoTrong: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có in ngạch sớ riêng không
         */
        isInDauNghachSoRieng: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện xưng hô không
         */
        isHienXungHo: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện địa chỉ nước ngoài không
         * tức là có ẩn dòng chữ việt nam quốc ở đầu địa chỉ hay không
         */
        isDiaChiNuocNgoai: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện tên gia chủ không
         */
        isHienTenGiaChu: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện tên sớ không
         */
        isHienTenSo: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có in năm cúng không
         */
        isInNamCung: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có in tháng cúng không
         */
        isInThangCung: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có in ngày cúng không
         */
        isInNgayCung: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có rút gọn địa chỉ không
         * tức là có bỏ in đơn vị hành chính không
         */
        isRutGonDiaChi: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện sao tuổi không
         * tức là có hiện sao và tuổi không
         */
        isRutGonSaoTuoi: {
            type: Boolean,
            default: true
        },
        /**
         * @deprecated
         * có hiện tên rút gọn không
         * tức là chỉ hiển thị tên là năm sinh
         */
        isHienTenRutGon: {
            type: Boolean,
            default: true
        },
        /**
         * có hiện hướng dẫn sử dụng không
         */
        isHienHuongDanSuDung: {
            type: Boolean,
            default: true
        },
        /**
         * có giữ nguyên từ chưa dịch
         * tức là từ chưa dịch sẽ được giữ nguyên hiển thị
         */
        isGiuNguyenTuChuaDich: {
            type: Boolean,
            default: true
        },
        /**
         * thông tin về thầy cúng
         * là thiền lưu hay đạo lưu
         */
        loaiThayCung: {
            // type: String,
            // enum: constants.LOAI_THAY_CUNG,
            type: Schema.Types.ObjectId,
            ref: 'PhapDanhThayCung'
        },
        /**
         * tên của thầy cúng
         */
        tenThayCung: {
            type: String,
        },
        /**
         * ngày cúng mặc định
         * khi có giá trị thì khi tạo mới sẽ điền sẵn ngày cúng này
         */
        ngayCungMacDinh: {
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
         * giờ cúng mặc định
         * khi có giá trị thì khi tạo mới sẽ điền sẵn giờ cúng này
         */
        gioCungMacDinh: {
            type: String,
            enum: constants.LUNAR_HOURS
        },
        /**
         * nơi cúng mặc định
         * khi có giá trị thì khi tạo mới sẽ điền sẵn nơi cúng này
         */
        noiCungMacDinh: {
            type: Schema.Types.ObjectId,
            ref: 'NoiCung'
        },
        /**
         * cấu hình in
         * khổ giấy
         * kích thước
         * cách lề
         * đơn vị (mm)
         */
        cauHinhIn: {
            type: {},
            default: {
                paper: PAPER_A3,
                width: commonUtils.pixel2mm(TEMPLATE_DEFAULT_WIDTH, VLSTPL_DEFAULT_DPI),
                height: commonUtils.pixel2mm(TEMPLATE_DEFAULT_HEIGHT, VLSTPL_DEFAULT_DPI),
                top: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_TOP, VLSTPL_DEFAULT_DPI),
                bottom: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_BOTTOM, VLSTPL_DEFAULT_DPI),
                left: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_LEFT, VLSTPL_DEFAULT_DPI),
                right: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_RIGHT, VLSTPL_DEFAULT_DPI),
                cpc: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN, // cellsPerColumns
                cpcsn: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
                cpcqn: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
                globalPadding: false, // nếu true sẽ áp toàn bộ padding global thay thế cho local padding của mỗi lá sớ
                /*
                 * flexDirection chỉ có hiệu quả khi lòng sớ hiển thị là song ngữ, nếu giá trị này là
                 * undefined thì direction của các tiny cell thuộc lòng sớ song ngữ sẽ lấy theo CSS class
                 * cellmultilang.
                 */
                flexDirection: 'column', // lấy theo giá trị quy ước của thuộc tính flex-direction trong CSS3
                /**
                 * cột sẽ hiển thị dạng flex hay block (tự động giãn chữ)
                 */
                columnDisplay: 'flex',
                /**
                 * Khi in nhiều lòng sớ với nhiều hộ gia đình thì in theo ưu tiên nào
                 */
                printingPriority: 'customer', // nhận 1 trong 2 giá trị 'customer' hoặc 'worship'

                capitalize: 'capitalizeAll', // nhận 1 trong 2 giá trị 'capitalizeAll' hoặc 'capitalizeFirst'
            }
        },
        /**
         * font chữ mặc định
         * tên font chữ
         * kích thước chữ
         */
        fontChuMacDinh: {
            type: {},
            default: { fontFamily: VLSTPL_DEFAULT_FONT_NAME, fontSize: VLSTPL_DEFAULT_FONT_SIZE }
        },
        /**
         * Độ phân giải của máy in
         * (dot per inch)
         */
        dpi: {
            type: Number,
            min: 0,
            required: true,
        },
        /**
         * Máy in mặc định
         */
        defaultPrinter: {
            type: String,
        },

        // /**
        //  * Khi in nhiều lòng sớ với nhiều hộ gia đình thì in theo ưu tiên nào
        //  */
        // printingPriority: {
        //     type: String,
        //     enum: constants.PRINTING_ORDER,
        // },

        // capitalize: {
        //     type: String,
        //     enum: constants.WORSHIP_WORD_CAPITALIZE
        // }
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
        },
    }
);

SettingsSoSchema.post('findOneAndUpdate', function (doc) {
    saveToCache('settings', doc);
    // Logger.error(doc);
});

/**
 * Dịch thông tin thầy cúng sang chữ Nôm, hàm trả về `Promise`, nếu đủ thông tin loại thầy cúng và tên thầy cúng,
 * hàm resolve cấu trúc
 * ```
 * {
 *   tenThayCung:
 *     [ [ { qn: 'trần',
 *        nom: '陳',
 *        found: true,
 *        dic: 'master',
 *        oid: 5adcd907fc497f1900454449 } ],
 *     [ { qn: 'văn',
 *        nom: '文',
 *        found: true,
 *        dic: 'master',
 *        oid: 5adcd928fc497f1900454d0b } ],
 *     [ { qn: 'a',
 *        nom: '阿',
 *        found: true,
 *        dic: 'master',
 *        oid: 5adcd911fc497f190045470e } ] ],
 *   loaiThayCung: {
 *     qn: 'thiền lưu', nom: '禪流'
 *   }
 * }
 * ```
 * nếu không có một trong hai thông tin loại thầy cúng hoặc tên thầy cúng hoặc cả hai thì hàm resolve cấu trúc
 * ```
 * {
 *   tenThayCung: [], // không có thông tin tên thầy cúng
 *   loaiThayCung: { qn: undefined, nom: undefined } // không có thông tin loại thầy cúng
 * }
 * ```
 * @param {stirng} lang
 */
SettingsSoSchema.methods.translateThayCung = function translateThayCung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const settingSo = this;
    const { loaiThayCung = {} } = settingSo;
    const tenTC = settingSo.tenThayCung;
    // const loaiTCNom = constants.LOOKUP_TABLE_THAY_CUNG[loaiTC];
    return new Promise((resolve, reject) => {
        Translator.instance.translateProperName(tenTC).catch(() => null).then(
            value => {
                resolve({
                    tenThayCung: value || [],
                    loaiThayCung
                });
            },
            err => reject(err)
        );
    });
};

const SettingsSoModel = mongoose.model('SettingsSo', SettingsSoSchema);

/**
 * Tạo mới record config trong database
 *
 * @param {*} settings
 */
export function addNew(settings) {
    const { cauHinhIn, fontChuMacDinh } = settings;
    settings.cauHinhIn = {
        ...{
            paper: PAPER_A3S,
            width: commonUtils.pixel2mm(TEMPLATE_DEFAULT_WIDTH, VLSTPL_DEFAULT_DPI),
            height: commonUtils.pixel2mm(TEMPLATE_DEFAULT_HEIGHT, VLSTPL_DEFAULT_DPI),
            top: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_TOP, VLSTPL_DEFAULT_DPI),
            bottom: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_BOTTOM, VLSTPL_DEFAULT_DPI),
            left: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_LEFT, VLSTPL_DEFAULT_DPI),
            right: commonUtils.pixel2mm(TEMPLATE_DEFAULT_PADDING_RIGHT, VLSTPL_DEFAULT_DPI),
            globalPadding: false,
            cpc: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
            cpcsn: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
            cpcqn: TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN,
        },
        ...pickBy(cauHinhIn, value => value !== undefined)
    };
    settings.fontChuMacDinh = {
        ...{
            fontFamily: VLSTPL_DEFAULT_FONT_NAME,
            fontSize: VLSTPL_DEFAULT_FONT_SIZE
        },
        ...pickBy(fontChuMacDinh, value => value !== undefined)
    };
    const newSettingsModel = new SettingsSoModel(settings);
    return newSettingsModel.save();
}

/**
 * Luôn đọc record đầu tiên, các record thêm vào sau không có tác dụng, hàm trả về `Promise`
 */
export function read() {
    return SettingsSoModel.findOne()
        .populate({
            path: 'loaiThayCung',
            select: { _id: 1, nom: 1, qn: 1 }
        })
        .exec();
}

/**
 * Luôn update record đầu tiên, hàm trả về `Promise`
 *
 * @param {*} docToUpdate
 */
export function update(docToUpdate) {
    const realDocToUpdate = pickBy(docToUpdate, (value) => (!isUndefined(value)));
    const {
        cauHinhIn, fontChuMacDinh, ...newSettings
    } = realDocToUpdate;
    return read().then(settings => {
        // đảm bảo update không làm hỏng cấu trúc dữ liệu
        newSettings.cauHinhIn = { ...settings.cauHinhIn, ...cauHinhIn };
        newSettings.fontChuMacDinh = { ...settings.fontChuMacDinh, ...fontChuMacDinh };
        return SettingsSoModel.findOneAndUpdate({}, newSettings, {
            runValidators: true,
            new: true // trả về document sau khi updated
        }).exec();
    });
}

export const getThayCung = async () => {
    const settings = await SettingsSoModel.findOne()
        .select({ tenThayCung: 1, loaiThayCung: 1 })
        .populate({
            path: 'loaiThayCung',
            select: { _id: 1, nom: 1, qn: 1 }
        })
        .exec();
    return settings.translateThayCung();
};

const initSettings = async () => {
    const settings = await SettingsSoModel.findOne().lean();
    const success = saveToCache('settings', settings);
    return success;
};

/**
 * Nếu trả về undefined thì cached miss => có v/đ với cache
 */
export const loadSettings = async () => {
    let settings = readFromCache('settings');
    if (settings === undefined) {
        Logger.warn('Read setttings => cache missed! Reinitialize cache now!');
        const ok = await initSettings();
        if (ok) {
            settings = readFromCache('settings');
        }
    }
    return settings || {};
};

export default SettingsSoModel;
