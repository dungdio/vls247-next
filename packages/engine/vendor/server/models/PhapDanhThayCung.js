/**
 * Từ điển Pháp danh thầy cúng, dùng trong tác vụ dịch Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';

const mongoose = require('mongoose');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const phapDanhThayCungSchema = new Schema(
    {},
    {
        discriminatorKey: '__t'
    }
)

// phapDanhThayCungSchema.plugin(explain);
phapDanhThayCungSchema.plugin(paginate);

const PhapDanhThayCungModel = BaseVlsModel.discriminator('PhapDanhThayCung', phapDanhThayCungSchema);

/**
 * Tạo đối mới một pháp danh thầy cúng, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class PhapDanhThayCung
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new PhapDanhThayCungModel({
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
    return PhapDanhThayCungModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu pháp danh thầy cúng có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return PhapDanhThayCungModel.find({});
}


/**
 * Lấy dữ liệu pháp danh thầy cúng có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return PhapDanhThayCungModel.findById(id);
}


/**
 * Xóa pháp danh thầy cúng khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return PhapDanhThayCungModel.findByIdAndRemove(id);
}

/**
 * Xóa tất cả các document builtin
 */
export function removeAllBuiltin() {
    return PhapDanhThayCungModel.deleteMany({ origin: 'seal' });
}

export function loadDictPhapDanhThayCung() {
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


export const loadPhapDanhThayCungByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await PhapDanhThayCungModel.paginate(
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


export default PhapDanhThayCungModel;
