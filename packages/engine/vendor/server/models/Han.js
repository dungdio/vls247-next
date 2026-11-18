/**
 * Cấu trúc bảng Vận Hạn (từ điển mapping vận hạn giữa Quốc ngữ và Nôm)
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const VanHanModel = BaseVlsModel.discriminator('VanHan', new Schema(
    {},
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo mới một vận hạn, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class VanHan
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new VanHanModel({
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
    return VanHanModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được cập nhật
    });
}


/**
 * Lấy toàn bộ dữ liệu vận hạn có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return VanHanModel.find({});
}


/**
 * Lấy dữ liệu vận hạn có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return VanHanModel.findById(id);
}


/**
 * Xóa vận hạn khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return VanHanModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return VanHanModel.deleteMany({ origin: 'seal' });
}

export function loadDictVanHan() {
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


export default VanHanModel;
