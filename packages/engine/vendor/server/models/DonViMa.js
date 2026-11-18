/**
 * Cấu trúc bảng Đơn vị mã (từ điển mapping đơn vị mã giữa Quốc ngữ và Nôm)
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;

const donViMaSchema = new Schema(
    {
    },
    {
        discriminatorKey: '__t'
    }
);

// donViMaSchema.plugin(explain);
donViMaSchema.plugin(paginate);
useES(donViMaSchema, {
    indexName: 'vlsDonViMa',
    typeName: 'donvima',
    noDiacriticFields: ['qn']
});

const DonViMaModel = BaseVlsModel.discriminator('DonViMa', donViMaSchema);


/**
 * Tạo đối mới một đối tượng đơn vị mã, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class DonViMa
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new DonViMaModel({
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
    return DonViMaModel.findByIdAndUpdate(id, docToUpdated, {
        runValidators: true,
        new: true // trả về document mới được updated
    });
}


/**
 * Lấy toàn bộ dữ liệu đơn vị mã có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return DonViMaModel.find({});
}


/**
 * Lấy dữ liệu của đơn vị mã có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return DonViMaModel.findById(id);
}


/**
 * Xóa đơn vị mã khởi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return DonViMaModel.findByIdAndRemove(id);
}

/**
 * Xóa tất cả các document builtin
 */
export function removeAllBuiltin() {
    return DonViMaModel.deleteMany({ origin: 'seal' });
}


export function loadDictDonViMa() {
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

export const loadDonvimaByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await DonViMaModel.paginate(
        {
            active: true, ...conditions,
        },
        {
            select: {
                active: 0, __v: 0, createdAt: 0
            },
            sort: {
                origin: 1,
                latestModified: -1,
            },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
        }
    );
    return {
        docs, // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

export default DonViMaModel;
