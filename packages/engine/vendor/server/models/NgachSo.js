/**
 * Cấu trúc bảng Ngạch sớ (từ điển mapping ngạch sớ giữa Quốc ngữ và Nôm)
 * 
 * Từ điển dùng để dịch Ngạch sớ
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constants from '../constants/models';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const ngachsoSchema = new Schema(
    {
        /**
         * loại ngạch sớ, hiện tại chia làm 4 loại:
         * - chính
         * - riêng
         * - đầu sớ
         * - cố định
         */
        nsType: {
            type: String,
            required: true,
            enum: constants.NGACH_SO_KIND,
            // es_indexed: true,
        },

        /**
         *  tên của ngạch sớ dùng để hiển thị trong danh sách suggestion phía client, tên này phải ngắn gọn
         */
        nsName: {
            type: String,
            trim: true,
            default: null,
            unique: true,
            index: true
            // es_indexed: true,
        },

        /**
         *  mô tả về ngạch sớ, trường này chứa thông tin mô tả ngạch sớ, có thể dài nhưng ko nên dài quá
         */
        nsDescription: {
            type: String,
            trim: true,
            default: null
        }
    },
    {
        discriminatorKey: '__t'
    }
);

// ngachsoSchema.plugin(explain);
ngachsoSchema.plugin(paginate);
// ngachsoSchema.plugin(NoDiacriticalMark, { fieldNames: ['nsName'] });
useES(ngachsoSchema, {
    indexName: 'vlsNgachSo',
    typeName: 'ngachso',
    noDiacriticFields: ['nsName', 'qn'],
});

const NgachSoModel = BaseVlsModel.discriminator('NgachSo', ngachsoSchema);

/**
 * Tạo mới một ngạch sớ, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class NgachSo
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} nsType loại ngạch sớ, nhận 1 trong 4 giá trị *chính* | *riêng* | *đầu sớ* | *cố định*
 * @param {string} nsName tên ngạch sớ
 * @param {string} nsDescription mô tả ngạch sớ
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {boolean} active 
 */
export function create(qn, nom, nsType, nsName = null, nsDescription = null, origin = 'seal', active = true) {
    return new NgachSoModel({
        qn, nom, origin, active, nsType, nsName, nsDescription
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {string} qn
 * @param {string} nom
 * @param {string} nsType loại ngạch sớ, nhận 1 trong 4 giá trị *chính* | *riêng* | *đầu sớ* | *cố định*
 * @param {string} nsName tên ngạch sớ
 * @param {string} nsDescription mô tả ngạch sớ
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {boolean} active
 */
export async function addNew(qn, nom, nsType, nsName = null, nsDescription = null, origin = 'seal', active = true) {
    const ns = await NgachSoModel.findOne({ nsName }).exec();
    if (!ns) {
        return create(qn, nom, nsType, nsName, nsDescription, origin, active).save();
    }
    throw new Error(`Tên ngạch sớ "${nsName}" đã tồn tại`);
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là `undefined` sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} nsType loại ngạch sớ, nhận 1 trong 4 giá trị *chính* | *riêng* | *đầu sớ* | *cố định*
 * @param {*} nsName tên ngạch sớ
 * @param {*} nsDescription mô tả ngạch sớ
 * @param {*} origin 
 * @param {*} active 
 */
export async function update(id, qn, nom, nsType = undefined, nsName = undefined, nsDescription = undefined, origin = undefined, active = undefined) {
    const ns = await NgachSoModel.findOne({ nsName }).exec();
    if (!ns) {
        const docToUpdated = pickBy({
            qn, nom, origin, active, nsType, nsName, nsDescription
        }, (value) => !isUndefined(value));
        return NgachSoModel.findByIdAndUpdate(id, docToUpdated, {
            runValidators: true,
            new: true // trả về document sau khi updated
        }).exec();
    }
    throw new Error(`Tên ngạch sớ "${nsName}" đã tồn tại`);
}


/**
 * Lấy toàn bộ dữ liệu ngạch sớ có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return NgachSoModel.find({});
}


/**
 * Lấy dữ liệu ngạch sớ có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return NgachSoModel.findById(id);
}


/**
 * Xóa ngạch sơ khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return NgachSoModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NgachSoModel.deleteMany({ origin: 'seal' });
}

/**
 * Load ngạch sớ, hàm trả các ngạch sớ được phân loại thành 4 nhóm `chính`, `riêng`, `cố định` và `đầu sớ`
 * 
 * Kết quả trả về có thể dùng như một Promise
 */
export function loadDictNgachSo() {
    return NgachSoModel.aggregate()
        .match({ // chỉ lọc những record nào active và là dữ liệu nguyên bản hoặc do user thêm/sửa
            active: true,
            origin: {
                $in: ['seal', 'customize']
            }
        })
        .sort({ // sắp xếp danh sách trả về theo tiêu chí ưu tiên những record do user thêm/sửa gần đây nhất lên đầu tiên
            origin: 1,
            latestModified: -1
        })
        .group({ // gom nhóm kết quả
            _id: '$nsType',
            dictionary: {
                $push: {
                    _id: '$_id',
                    qn: '$qn',
                    nom: '$nom',
                    name: '$nsName',
                    description: '$nsDescription',
                    latestModified: '$latestModified'
                }
            }
        });
}

export const loadNgachsoByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await NgachSoModel.paginate(
        {
            active: true, ...conditions
        },
        {
            select: {
                active: 0, __v: 0, createdAt: 0
            },
            sort: {
                origin: 1,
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

export default NgachSoModel;
