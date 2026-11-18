/**
 * Cấu trúc bảng Họ tên (từ điển mapping họ, tên giữa Quốc ngữ và Nôm)
 * 
 * Từ điển dùng để dịch họ tên từ Quốc ngữ sang Nôm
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


const hotenSchema = new Schema(
    {
        /**
         * phân loại từ dùng trong tác vụ dịch họ tên
         */
        htType: {
            type: String,
            required: true,
            enum: constants.HOTEN_KIND,
        }
    },
    {
        discriminatorKey: '__t'
    }
);

// hotenSchema.plugin(explain);
hotenSchema.plugin(paginate);
// hotenSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(hotenSchema, {
    indexName: 'vlsHoTen',
    typeName: 'hoten',
    noDiacriticFields: ['qn']
});


const HoTenModel = BaseVlsModel.discriminator('HoTen', hotenSchema);


/**
 * Tạo mới một entry họ/tên, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class HoTen
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} htType nhận 1 trong 2 giá trị *họ* hoặc *tên*
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {boolean} active 
 */
export function create(qn, nom, htType, origin = 'seal', active = true) {
    return new HoTenModel({
        qn, nom, origin, active, htType
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} htType nhận 1 trong 2 giá trị *họ* hoặc *tên*
 * @param {*} origin 
 * @param {boolean} active 
 */
export function addNew(qn, nom, htType, origin = 'seal', active = true) {
    return create(qn, nom, htType, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} htType nhận 1 trong 2 giá trị *họ* hoặc *tên*
 * @param {} origin 
 * @param {boolean} active 
 */
export function update(id, qn, nom, htType, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, htType
    }, (value) => !isUndefined(value));
    return HoTenModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ từ điển họ/tên có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return HoTenModel.find({});
}


/**
 * Lấy entry họ/tên có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return HoTenModel.findById(id);
}


/**
 * Xóa entry họ/tên khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return HoTenModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return HoTenModel.deleteMany({ origin: 'seal' });
}

/**
 * Load từ điển họ tên, hàm sử dụng Aggregation, kết quả trả về được phân thành 2 nhóm `họ` và `tên`
 * 
 * Kết quả trả về có thể được dùng như một Promise
 */
export function loadDictHoTen() {
    return HoTenModel.aggregate()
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
        .group({ // gom nhóm họ tên vào 2 nhóm 'họ' và 'tên'
            _id: '$htType',
            dictionary: {
                $push: {
                    _id: '$_id',
                    qn: '$qn',
                    nom: '$nom',
                    latestModified: '$latestModified'
                }
            }
        });
}

export const loadHotenByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await HoTenModel.paginate(
        {
            active: true, ...conditions,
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

export default HoTenModel;
