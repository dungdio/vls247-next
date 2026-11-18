/**
 * Cấu trúc bảng Nơi cúng (từ điển mapping nơi cúng giữa Quốc ngữ và Nôm)
 * 
 * Từ điển nơi cúng dùng trong tác vụ dịch từ Quốc ngữ sang Nôm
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


const noicungSchema = new Schema(
    {
        /**
         * Tên hiển thị ngắn gọn để hiển thị trong list choices đối với endusers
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

// noicungSchema.plugin(explain);
noicungSchema.plugin(paginate);
// noicungSchema.plugin(NoDiacriticalMark, { fieldNames: ['name'] });
useES(noicungSchema, {
    indexName: 'vlsNoiCung',
    typeName: 'noicung',
    noDiacriticFields: ['qn', 'name']
});

const NoiCungModel = BaseVlsModel.discriminator('NoiCung', noicungSchema);


/**
 * Tạo mới một nơi cúng, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class NoiCung
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} name tên hiển thị ngắn gọn để hiển thị trong list choices đối với endusers
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, name, origin = 'seal', active = true) {
    return new NoiCungModel({
        qn, nom, name, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} name tên hiển thị ngắn gọn để hiển thị trong list choices đối với endusers
 * @param {*} origin 
 * @param {*} active 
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
 * @param {*} name tên hiển thị ngắn gọn để hiển thị trong list choices đối với endusers
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, name, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, name
    }, (value) => !isUndefined(value));
    return NoiCungModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ dữ liệu nơi cúng có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return NoiCungModel.find({});
}


/**
 * Lấy dữ liệu nơi cúng có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return NoiCungModel.findById(id);
}


/**
 * Xóa nơi cúng khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return NoiCungModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NoiCungModel.deleteMany({ origin: 'seal' });
}

export function loadDictNoiCung() {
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

export const loadNoicungByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await NoiCungModel.paginate(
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

export default NoiCungModel;
