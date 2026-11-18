/**
 * Cấu trúc bảng Sao (từ điển mapping tên Sao giữa Quốc ngữ và Nôm)
 * 
 * Từ điển Sao dùng trong tác vụ dịch từ Quốc ngữ sang Nôm
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constants from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const SaoModel = BaseVlsModel.discriminator('Sao', new Schema(
    {
        /**
         * loại sao, chia thành 2 loại:
         * - xấu
         * - không xấu
         */
        saoType: {
            type: String,
            required: true,
            enum: constants.SAO_KIND,
            default: 'xấu'
        }
    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo mới một sao, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class Sao
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {string} saoType nhận 1 trong 2 giá trị `xấu` | `không xấu`
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, saoType, origin = 'seal', active = true) {
    return new SaoModel({
        qn, nom, saoType, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} saoType nhận 1 trong 2 giá trị `xấu` | `không xấu`
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, saoType, origin = 'seal', active = true) {
    return create(qn, nom, saoType, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} saoType nhận 1 trong 2 giá trị `xấu` | `không xấu`
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, saoType, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, saoType
    }, (value) => !isUndefined(value));
    return SaoModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document sau khi updated
    });
}


/**
 * Lấy toàn bộ dữ liệu sao có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return SaoModel.find({});
}


/**
 * Lấy dữ liệu sao có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return SaoModel.findById(id);
}


/**
 * Xóa sao khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return SaoModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return SaoModel.deleteMany({ origin: 'seal' });
}

export function loadDictSao() {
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
            saoType: 1,
            // origin: 1,
            latestModified: 1
        });
}


export default SaoModel;
