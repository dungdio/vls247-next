/**
 * Nam Tào trong combo Nam Tào - Bắc Đẩu
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constModel from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const NamTaoModel = BaseVlsModel.discriminator('NamTao', new Schema(
    {
        /**
         * các chi có thể có tương ứng với Nam Tào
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
 * Tạo đối mới một Nam Tào, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class NamTao
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} chi
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, chi, origin = 'seal', active = true) {
    return new NamTaoModel({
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
    return NamTaoModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu Nam Tào có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return NamTaoModel.find({});
}


/**
 * Lấy dữ liệu Nam Tào có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return NamTaoModel.findById(id);
}


/**
 * Xóa Nam Tào khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return NamTaoModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NamTaoModel.deleteMany({ origin: 'seal' });
}

export function loadDictNamTao() {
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


export default NamTaoModel;
