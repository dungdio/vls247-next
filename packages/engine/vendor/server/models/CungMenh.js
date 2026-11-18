/**
 * Cấu trúc bảng Cung Mệnh (từ điển mapping vận hạn giữa Quốc ngữ và Nôm)
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const CungMenhModel = BaseVlsModel.discriminator('CungMenh', new Schema(
    {

    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo mới một cung mệnh, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class CungMenh
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new CungMenhModel({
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
    return CungMenhModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được cập nhật
    });
}


/**
 * Lấy toàn bộ dữ liệu cung mệnh có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return CungMenhModel.find({});
}


/**
 * Lấy dữ liệu cung mệnh có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return CungMenhModel.findById(id);
}


/**
 * Xóa cung mệnh khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return CungMenhModel.findByIdAndRemove(id);
}

/**
 * Xóa tất các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return CungMenhModel.deleteMany({ origin: 'seal' });
}

export function loadDictCungMenh() {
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


export default CungMenhModel;
