/**
 * Tào quan Kinh
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constModel from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const TaoQuanKinhModel = BaseVlsModel.discriminator('TaoQuanKinh', new Schema(
    {
        /**
         * các can-chi có thể có tương ứng với tào quan kinh
         */
        canchi: {
            type: String,
            required: true,
            enum: constModel.THAP_LUC_HOA_GIAP,
        },

        /**
         * từ Hán-Nôm
         */
        hannom: {
            type: String
        }
    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo đối mới một tào quan kinh, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class TaoQuanKinh
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} canchi
 * @param {string} hannom từ Hán Nôm
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, canchi, hannom, origin = 'seal', active = true) {
    return new TaoQuanKinhModel({
        qn, nom, canchi, hannom, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} canchi
 * @param {*} hannom từ Hán - Nôm
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, canchi, hannom, origin = 'seal', active = true) {
    return create(qn, nom, canchi, hannom, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} canchi
 * @param {string} hannom từ Hán-Nôm
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, canchi, hannom, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, canchi, hannom, origin, active
    }, (value) => !isUndefined(value));
    return TaoQuanKinhModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu tào quan kinh có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return TaoQuanKinhModel.find({});
}


/**
 * Lấy dữ liệu tào quan kinh có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return TaoQuanKinhModel.findById(id);
}


/**
 * Xóa tào quan Kinh khỏi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return TaoQuanKinhModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return TaoQuanKinhModel.deleteMany({ origin: 'seal' });
}

export function loadDictTaoQuanKinh() {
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
            canchi: 1,
            hannom: 1,
            // origin: 1,
            latestModified: 1
        });
}


export default TaoQuanKinhModel;
