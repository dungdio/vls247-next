/**
 * Từ điển Giới tính, dùng trong tác vụ dịch Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const GioiTinhModel = BaseVlsModel.discriminator('GioiTinh', new Schema(
    {},
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo đối mới một giới tính, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class GioiTinh
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new GioiTinhModel({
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
    return GioiTinhModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu giới tính có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return GioiTinhModel.find({});
}


/**
 * Lấy dữ liệu giới tính có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return GioiTinhModel.findById(id);
}


/**
 * Xóa giới tính khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return GioiTinhModel.findByIdAndRemove(id);
}

/**
 * Xóa tất cả các document builtin
 */
export function removeAllBuiltin() {
    return GioiTinhModel.deleteMany({ origin: 'seal' });
}

export function loadDictGioiTinh() {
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


export default GioiTinhModel;
