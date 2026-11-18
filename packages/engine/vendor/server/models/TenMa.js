/**
 * Cấu trúc bảng Tên mã (từ điển mapping tên mã giữa Quốc ngữ và Nôm)
 * 
 * Từ điển tên mã dùng trong tác vụ dịch Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const tenMaSchema = new Schema(
    {},
    {
        discriminatorKey: '__t'
    }
);

// tenMaSchema.plugin(explain);
tenMaSchema.plugin(paginate);
// tenMaSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(tenMaSchema, {
    indexName: 'vlsTenMa',
    type: 'tenma',
    noDiacriticFields: ['qn']
});

const TenMaModel = BaseVlsModel.discriminator('TenMa', tenMaSchema);


/**
 * Tạo mới một tên mã, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class GioiTinh
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new TenMaModel({
        qn, nom, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, origin = 'seal', active = true) {
    return create(qn, nom, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active
    }, (value) => !isUndefined(value));
    return TenMaModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ dữ liệu tên mã có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return TenMaModel.find({});
}


/**
 * Lấy dữ liệu tên mã có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return TenMaModel.findById(id);
}


/**
 * Xóa tên mã khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return TenMaModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return TenMaModel.deleteMany({ origin: 'seal' });
}

export function loadDictTenMa() {
    return readAll()
        .where({ active: true })
        .where('origin').in(['seal', 'customize'])
        .sort({
            origin: 1,
            latestModified: -1
        })
        .select({
            _id: 1,
            qn: 1,
            nom: 1,
            // origin: 1,
            latestModified: 1
        });
}

export const loadTenmaByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await TenMaModel.paginate(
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

export default TenMaModel;
