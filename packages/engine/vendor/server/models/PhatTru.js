/**
 * Phật trụ
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const PhatTruModel = BaseVlsModel.discriminator('PhatTru', new Schema(
    {
        /**
         * các tháng trong năm tương ứng với phật trụ
         */
        thang: {
            type: Number,
            required: true,
            min: 1,
            max: 12
        }
    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo đối mới một Phật trụ, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class PhatTru
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {number} thang tháng 1-12
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, thang, origin = 'seal', active = true) {
    return new PhatTruModel({
        qn, nom, thang, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {number} thang tháng 1-12
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, thang, origin = 'seal', active = true) {
    return create(qn, nom, thang, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {string} qn 
 * @param {string} nom 
 * @param {number} thang tháng 1-12
 * @param {string} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, thang, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, thang, origin, active
    }, (value) => !isUndefined(value));
    return PhatTruModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu Phật trụ có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return PhatTruModel.find({});
}


/**
 * Lấy dữ liệu Phật trụ có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return PhatTruModel.findById(id);
}


/**
 * Xóa Phật trụ khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return PhatTruModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return PhatTruModel.deleteMany({ origin: 'seal' });
}

export function loadDictPhatTru() {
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
            thang: 1,
            // origin: 1,
            latestModified: 1
        });
}


export default PhatTruModel;
