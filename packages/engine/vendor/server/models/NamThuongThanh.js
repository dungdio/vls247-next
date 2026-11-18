/**
 * Tào phán quan trong combo Hành binh - Hành khiển - Tào phán quan
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constModel from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const NamThuongThanhModel = BaseVlsModel.discriminator('NamThuongThanh', new Schema(
    {
        /**
         * các chi có thể có tương ứng với nam thượng thanh
         */
        chi: {
            type: String,
            required: true,
            enum: constModel.ALL_CHI,
        }
    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo đối mới một nam thượng thanh, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class NamThuongThanh
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} chi
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, chi, origin = 'seal', active = true) {
    return new NamThuongThanhModel({
        qn, nom, chi, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} chi
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, chi, origin = 'seal', active = true) {
    return create(qn, nom, chi, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} chi
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, chi, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, chi, origin, active
    }, (value) => !isUndefined(value));
    return NamThuongThanhModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu nam thượng thanh có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return NamThuongThanhModel.find({});
}


/**
 * Lấy dữ liệu nam thượng thanh có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return NamThuongThanhModel.findById(id);
}


/**
 * Xóa nam thượng thanh khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return NamThuongThanhModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NamThuongThanhModel.deleteMany({ origin: 'seal' });
}

export function loadDictNamThuongThanh() {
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
            chi: 1,
            // origin: 1,
            latestModified: 1
        });
}


export default NamThuongThanhModel;
