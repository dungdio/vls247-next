/**
 * Cấu trúc bảng Người Đứng Cúng (từ điển mapping người đúng cúng giữa Quốc ngữ và Nôm)
 * 
 * Từ điển người đứng cúng dùng trong tác vụ dịch Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const paginate = require('../plugins/db/paginate');


const { Schema } = mongoose;


const nguoidungcungSchema = new Schema(
    {
        /**
         * tên ngắn gọn dùng để hiển thị ở list choices cho enduser chọn
         */
        name: {
            type: String,
            trim: true,
            default: null,
        }
    },
    {
        discriminatorKey: '__t'
    }
);

nguoidungcungSchema.plugin(paginate);
// nguoidungcungSchema.plugin(NoDiacriticalMark, { fieldNames: ['name'] });
useES(nguoidungcungSchema, {
    indexName: 'vlsNguoiDungCung',
    typeName: 'nguoidungcung',
    noDiacriticFields: ['name'],
});


const NguoiDungCungModel = BaseVlsModel.discriminator('NguoiDungCung', nguoidungcungSchema);


/**
 * Tạo mới tên gọi người đứng cúng, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class NguoiDungCung
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} name
 * @param {string} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {boolean} active 
 */
export function create(qn, nom, name, origin = 'seal', active = true) {
    return new NguoiDungCungModel({
        qn, nom, name, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} name
 * @param {string} origin 
 * @param {string} active 
 */
export function addNew(qn, nom, name, origin = 'seal', active = true) {
    return create(qn, nom, name, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} name
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, name = undefined, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, name
    }, (value) => !isUndefined(value));
    return NguoiDungCungModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ dữ liệu người đứng cúng có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return NguoiDungCungModel.find({});
}


/**
 * Lấy dữ liệu người đứng cúng có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return NguoiDungCungModel.findById(id);
}


/**
 * Xóa người đứng cúng khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return NguoiDungCungModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NguoiDungCungModel.deleteMany({ origin: 'seal' });
}

export function loadDictNguoiDungCung() {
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
            name: 1,
            // origin: 1,
            latestModified: 1
        });
}

export const loadNguoiDungCungByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await NguoiDungCungModel.paginate(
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

export default NguoiDungCungModel;
