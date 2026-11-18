/**
 * Tào quan - Bắc Đẩu Chư Mệnh Tinh Quân
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import constModel from '../constants/models';

const mongoose = require('mongoose');


const { Schema } = mongoose;


const TaoQuanBacDauChuMenhTinhQuanModel = BaseVlsModel.discriminator('TaoQuanBacDauChuMenhTinhQuan', new Schema(
    {
        /**
         * các can-chi có thể có tương ứng với tào quan bắc đẩu chư mệnh tinh quân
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
 * Tạo đối mới một tào quan bắc đẩu chư mệnh tinh quân, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class TaoQuanBacDauChuMenhTinhQuan
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} canchi
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, canchi, origin = 'seal', active = true) {
    return new TaoQuanBacDauChuMenhTinhQuanModel({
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
    return TaoQuanBacDauChuMenhTinhQuanModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document vừa được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu tào quan bắc đẩu chư mệnh tinh quân có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return TaoQuanBacDauChuMenhTinhQuanModel.find({});
}


/**
 * Lấy dữ liệu tào quan bắc đẩu chư mệnh tinh quân có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return TaoQuanBacDauChuMenhTinhQuanModel.findById(id);
}


/**
 * Xóa tào quan bắc đẩu chư mệnh tinh quân khỏi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return TaoQuanBacDauChuMenhTinhQuanModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return TaoQuanBacDauChuMenhTinhQuanModel.deleteMany({ origin: 'seal' });
}

export function loadDictTaoQuanBacDauChuMenhTinhQuan() {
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


export default TaoQuanBacDauChuMenhTinhQuanModel;
