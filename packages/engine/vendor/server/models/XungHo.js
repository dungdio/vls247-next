/**
 * Từ điển Xưng hô dùng trong tác vụ dịch từ Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constants from '../constants/models';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const paginate = require('../plugins/db/paginate');


const { Schema } = mongoose;


const xunghoSchema = new Schema(
    {
        /**
         *  phân loại xưng hô dùng với tín chủ hay dùng với gia tiên
         */
        xhType: {
            type: String,
            required: true,
            enum: constants.XUNG_HO_KIND,
        }
    },
    {
        discriminatorKey: '__t'
    }
);

xunghoSchema.plugin(paginate);
// xunghoSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(xunghoSchema, {
    indexName: 'vlsXungHo',
    typeName: 'xungho',
    noDiacriticFields: ['qn']
});

const XungHoModel = BaseVlsModel.discriminator('XungHo', xunghoSchema);


/**
 * Tạo mới một entry xưng hô, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class XungHo
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} xhType nhận 1 trong 2 giá trị *tín chủ* | *gia tiên*
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {boolean} active 
 */
export function create(qn, nom, xhType, origin = 'seal', active = true) {
    return new XungHoModel({
        qn, nom, origin, active, xhType
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} xhType nhận 1 trong 2 giá trị *tín chủ* | *gia tiên*
 * @param {*} origin 
 * @param {boolean} active 
 */
export function addNew(qn, nom, xhType, origin = 'seal', active = true) {
    return create(qn, nom, xhType, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} xhType nhận 1 trong 2 giá trị *tín chủ* | *gia tiên*
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, xhType = undefined, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, xhType
    }, (value) => !isUndefined(value));
    return XungHoModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ dữ liệu xưng hô có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return XungHoModel.find({});
}


/**
 * Lấy dữ liệu xưng hô có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return XungHoModel.findById(id);
}


/**
 * Xóa entry xưng hô khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return XungHoModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return XungHoModel.deleteMany({ origin: 'seal' });
}

/**
 * Load danh sách xưng hô, hàm trả về danh sách xưng hô được phân thành 2 nhóm `tín chủ` và `gia tiên`
 * 
 * Kết quả hàm trả về được dùng như một Promise.
 */
export function loadDictXungHo() {
    return XungHoModel.aggregate()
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
            _id: '$xhType',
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

export const loadXungHoByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await XungHoModel.paginate(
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

export default XungHoModel;
