/**
 * Tào quan - Bản Mệnh
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constModel from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const TaoQuanBanMenhModel = BaseVlsModel.discriminator('TaoQuanBanMenh', new Schema(
    {
        /**
         * các can-chi có thể có tương ứng với tào quan bản mệnh
         */
        canchi: {
            type: String,
            required: true,
            enum: constModel.THAP_LUC_HOA_GIAP,
        }
    },
    {
        discriminatorKey: '__t'
    }
));


/**
 * Tạo đối mới một tào quan bản mệnh, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class TaoQuanBanMenh
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} canchi
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, canchi, origin = 'seal', active = true) {
    return new TaoQuanBanMenhModel({
        qn, nom, canchi, origin, active
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} canchi
 * @param {*} origin 
 * @param {*} active 
 */
export function addNew(qn, nom, canchi, origin = 'seal', active = true) {
    return create(qn, nom, canchi, origin, active).save();
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} canchi
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, canchi, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, canchi, origin, active
    }, (value) => !isUndefined(value));
    return TaoQuanBanMenhModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu tào quan bản mệnh có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return TaoQuanBanMenhModel.find({});
}


/**
 * Lấy dữ liệu tào quan bản mệnh có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return TaoQuanBanMenhModel.findById(id);
}


/**
 * Xóa tào quan bản mệnh khỏi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return TaoQuanBanMenhModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return TaoQuanBanMenhModel.deleteMany({ origin: 'seal' });
}

export function loadDictTaoQuanBanMenh() {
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
            // origin: 1,
            latestModified: 1
        });
}


export default TaoQuanBanMenhModel;
