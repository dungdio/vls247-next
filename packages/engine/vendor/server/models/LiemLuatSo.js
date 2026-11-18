/**
 * Cấu hình liêm luật sớ cho các placeholder <danh sách tín chủ>, <danh sách chính tiến>, <danh sách gia tiên>
 */
import isPlainObject from 'lodash/isPlainObject';
import pickBy from 'lodash/pickBy';
import { ensureObjectId } from '../utils/model';
import {
    RENDER_CONFIG_CHINH_TIEN,
    RENDER_CONFIG_GIA_TIEN,
    RENDER_CONFIG_CUNG,
    RENDER_CONFIG_LONG_SO,
    RENDER_CONFIG_DIA_CHI,
    RENDER_CONFIG_TIN_CHU,
    RENDER_CONFIG_LONG_SO_PROPERTY_CHU_HO,
    RENDER_CONFIG_LONG_SO_PROPERTY_TEN_SO,
    RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_TIN_CHU_PROPERTY_CUNG_MENH,
    RENDER_CONFIG_TIN_CHU_PROPERTY_DONG_BANG_LAM,
    RENDER_CONFIG_TIN_CHU_PROPERTY_HO_TEN,
    RENDER_CONFIG_TIN_CHU_PROPERTY_NAM_SINH,
    RENDER_CONFIG_TIN_CHU_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_TIN_CHU_PROPERTY_RUT_GON,
    RENDER_CONFIG_TIN_CHU_PROPERTY_SAO,
    RENDER_CONFIG_TIN_CHU_PROPERTY_SO_TUOI,
    RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO,
    RENDER_CONFIG_CUNG_PROPERTY_NAM_CUNG,
    RENDER_CONFIG_CUNG_PROPERTY_NGAY_CUNG,
    RENDER_CONFIG_CUNG_PROPERTY_THANG_CUNG,
    RENDER_CONFIG_DIA_CHI_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_DIA_CHI_PROPERTY_QUOC_GIA,
    RENDER_CONFIG_DIA_CHI_PROPERTY_RUT_GON,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_HO_TEN,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_RUT_GON,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_AN_TANG,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_HO_TEN,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NAM_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAY_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_RUT_GON,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_THANG_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_XUNG_HO,
} from '../constants/render';
import constants from '../constants/models';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;

const liemluatSoSchema = new Schema(
    {
        /**
         * ngôn ngữ dùng trong lòng sớ có liên kết với liêm luật sớ (dùng cho mục đích sắp xếp)
         */
        lang: {
            type: String,
            enum: constants.LONG_SO_LANGUAGE,
        },

        /**
         * tên của lòng sớ có liên kết với liêm luật sớ (dùng cho mục đích sắp xếp)
         */
        name: {
            type: String,
        },

        /**
         * mã của lòng sớ, mã này đặc trưng bởi nội dung của mẫu lòng sớ, 
         * mã này không thay đổi nếu nội dung mẫu lòng sớ không đổi
         */
        shortUID: {
            type: String,
            index: true,
            // unique: true, // không nên là duy nhất vì cùng một sớ nhưng mỗi thầy có thể muốn cấu hình liêm khác nhau
            sparse: true,
            require: [true, 'Mã định danh lòng sớ dựa vào nội dung template'],
        },

        longso: {
            type: Schema.Types.ObjectId,
            ref: 'LongSo',
        },

        config: {
            type: {},
            required: [true, 'cấu hình liêm luật sớ phải có, nếu muốn xóa truyền vào {}'],
            validate: {
                validator: value => isPlainObject(value),
                message: 'Cấu hình liêm luật sớ phải là một Object, giá trị nhận được hiện tại {VALUE}'
            }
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

// liemluatSoSchema.plugin(explain);
liemluatSoSchema.plugin(paginate);

liemluatSoSchema.index({ shortUID: -1, latestModified: -1 });
liemluatSoSchema.index({ longso: -1 });
liemluatSoSchema.index({ name: 1, lang: 1 });

const LiemLuatSoModel = mongoose.model('LiemLuatSo', liemluatSoSchema);

/**
 * Cấu hình mặc định Liêm luật áp cho toàn bộ các lòng sớ Việt Lạc
 * verified ngày 14/1/2019 bởi Thoan
 */
export function makeDefaultConfig() {
    return {
        [RENDER_CONFIG_LONG_SO]: {
            [RENDER_CONFIG_LONG_SO_PROPERTY_CHU_HO]: true,
            [RENDER_CONFIG_LONG_SO_PROPERTY_TEN_SO]: true,
        },
        [RENDER_CONFIG_DIA_CHI]: {
            [RENDER_CONFIG_DIA_CHI_PROPERTY_NGAT_DONG]: false,
            [RENDER_CONFIG_DIA_CHI_PROPERTY_QUOC_GIA]: true,
            [RENDER_CONFIG_DIA_CHI_PROPERTY_RUT_GON]: true,
        },
        [RENDER_CONFIG_TIN_CHU]: {
            [RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE]: true, // cấu hình này xác định khi nào thì in mỗi lá sớ cho mỗi thành viên
            [RENDER_CONFIG_TIN_CHU_PROPERTY_CUNG_MENH]: false,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_DONG_BANG_LAM]: false,
            // [RENDER_CONFIG_TIN_CHU_PROPERTY_HO_TEN]: true,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_NAM_SINH]: true,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_NGAT_DONG]: false,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_RUT_GON]: true,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_SAO]: false,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_SO_TUOI]: true,
            [RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO]: true,
        },
        [RENDER_CONFIG_CUNG]: {
            // [RENDER_CONFIG_CUNG_PROPERTY_NAM_CUNG]: true,
            // [RENDER_CONFIG_CUNG_PROPERTY_NGAY_CUNG]: true,
            // [RENDER_CONFIG_CUNG_PROPERTY_THANG_CUNG]: true,
        },
        [RENDER_CONFIG_CHINH_TIEN]: {
            // [RENDER_CONFIG_CHINH_TIEN_PROPERTY_ALL_IN_ONE]: false,
            // [RENDER_CONFIG_CHINH_TIEN_PROPERTY_HO_TEN]: true,
            // [RENDER_CONFIG_CHINH_TIEN_PROPERTY_NGAT_DONG]: false,
            // [RENDER_CONFIG_CHINH_TIEN_PROPERTY_RUT_GON]: false,
        },
        [RENDER_CONFIG_GIA_TIEN]: {
            // [RENDER_CONFIG_GIA_TIEN_PROPERTY_ALL_IN_ONE]: true,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_AN_TANG]: true,
            // [RENDER_CONFIG_GIA_TIEN_PROPERTY_HO_TEN]: true,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_NAM_MAT]: true,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAT_DONG]: false,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAY_MAT]: false,
            // [RENDER_CONFIG_GIA_TIEN_PROPERTY_RUT_GON]: false,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_THANG_MAT]: false,
            [RENDER_CONFIG_GIA_TIEN_PROPERTY_XUNG_HO]: true,
        }
    };
}

/**
 * Tạo mới instance `LiemLuatSo`, hàm này không lưu dữ liệu vào db
 * 
 * @param {*} longsoId string | ObjectID
 * @param {string} shortUID 
 * @param {*} config 
 */
export function create(longsoId, shortUID, config = undefined, name = undefined, lang = undefined) {
    const longso = ensureObjectId(longsoId);
    const liemluatSoConfig = config || makeDefaultConfig();
    return new LiemLuatSoModel({
        longso, shortUID, config: liemluatSoConfig, name, lang
    });
}

/**
 * Tạo mới cấu hình liêm luật sớ trong DB, nếu không truyền vào tham số `config` thì cấu hình
 * liêm luật sớ mặc định sẽ được sinh tự động.
 * 
 * @param {*} longsoId string | ObjectID
 * @param {string} shortUID 
 * @param {*} config 
 */
export function addNew(longsoId, shortUID, config, name = undefined, lang = undefined) {
    return create(longsoId, shortUID, config, name, lang).save();
}

/**
 * Cập nhật cấu hình liêm luật sớ
 * 
 * @param {*} id string | ObjectID của record liêm luật sớ
 * @param {*} config 
 */
export function update(id, config, name = undefined, lang = undefined) {
    const llsId = ensureObjectId(id);
    const data = pickBy({ config, name, lang }, value => value !== undefined);
    return LiemLuatSoModel.findByIdAndUpdate(llsId, data, { new: true }).lean().exec();
}

/**
 * Xóa cấu hình liêm luật sớ khỏi DB
 * 
 * @param {*} id string | ObjectId của record liêm luật sớ
 */
export function remove(id) {
    const llsId = ensureObjectId(id);
    return LiemLuatSoModel.findByIdAndRemove(llsId).exec();
}

/**
 * Đọc thông tin liêm luật sớ tương ứng với sớ có `shortUID`, nếu có nhiều `shortUID`
 * thì trả về liêm luật sớ mới nhất.
 * 
 * Nếu không tìm thấy liêm luật sớ hàm trả về null/undefined
 * 
 * @param {string} shortUID 
 */
export function readByShortUID(shortUID) {
    return LiemLuatSoModel.findOne({ shortUID }).sort({ latestModified: -1 }).lean().exec();
}

/**
 * Đọc thông tin liêm luật sớ tương ứng với sớ có Id `longsoId`
 * 
 * Nếu không có liêm luật sớ hàm trả về null/undefined
 * 
 * @param {*} longsoId string | ObjectID
 */
export function readByLongsoID(longsoId) {
    return LiemLuatSoModel.findOne({ longso: ensureObjectId(longsoId) })
        .select({ config: 1, longso: 1 })
        .sort({ longso: -1 })
        .populate({
            path: 'longso',
            select: {
                lang: 1, name: 1, kind: 1
            }
        })
        .lean()
        .exec();
}

export function readAll() {
    return LiemLuatSoModel.find({}, { shortUID: 1, config: 1, longso: 1 }).lean().exec();
}

/**
 * Load cấu hình các liêm luật sớ theo trang
 * 
 * @param {number} page 
 * @param {number} size 
 */
export const loadLiemluatSoByPage = async (page, size) => {
    // Logger.debug('page, size', page, size);
    const { docs, total, pages } = await LiemLuatSoModel.paginate(
        {},
        {
            select: {
                shortUID: 1, longso: 1, config: 1, latestModified: 1
            },
            sort: { name: 1, lang: 1 },
            lean: true,
            page: page + 1,
            limit: size,
            populate: {
                path: 'longso',
                select: {
                    lang: 1, name: 1, kind: 1
                },
                // options: {
                //     sort: { name: 1, lang: 1 }
                // }
            }
        }
    );
    // Logger.debug('docs liêm luật sớ', docs);
    docs.forEach(item => { item.longso.id = item.longso._id; });
    return {
        docs,
        total,
        pages
    };
};

export default LiemLuatSoModel;
