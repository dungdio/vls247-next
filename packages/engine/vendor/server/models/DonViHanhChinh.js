/**
 * Cấu trúc bảng Đơn vị hành chính (từ điển mapping tên đơn vị hành chính giữa Quốc ngữ và Nôm),
 * *nghĩa trang* cũng là một kiểu đơn vị hành chính nên được đưa vào bảng này
 */
import pickBy from 'lodash/pickBy';
import isUndefined from 'lodash/isUndefined';
import BaseVlsModel from './BaseVlsDictionary';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const dvhcSchema = new Schema(
    {},
    {
        discriminatorKey: '__t'
    }
);

// dvhcSchema.plugin(explain);
dvhcSchema.plugin(paginate);
// dvhcSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(dvhcSchema, {
    indexName: 'vlsDVHC',
    typeName: 'dvhc',
    noDiacriticFields: ['qn']
});

const DonViHanhChinhModel = BaseVlsModel.discriminator('DonViHanhChinh', dvhcSchema);

/**
 * Tạo đối mới một đối tượng DVHC, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class DonViHanhChinh
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, origin = 'seal', active = true) {
    return new DonViHanhChinhModel({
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
 * Lấy toàn bộ dữ liệu đơn vị hành chính có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return DonViHanhChinhModel.find({});
}


/**
 * Lấy dữ liệu của đơn vị hành chính có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return DonViHanhChinhModel.findById(id);
}


/**
 * Cập nhật một record trong database, các giá trị cần cập nhật
 * nếu được gán là undefined sẽ bị bỏ qua không cập nhật vào database
 * 
 * Hàm không cho cập nhật chữ quốc ngữ của các đơn vị hành chính nguyên thủy, hàm trả về một `Promise`
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, origin = undefined, active = undefined) {
    return new Promise((resolve, reject) => {
        read(id).exec((err, doc) => {
            if (err) {
                reject(err);
            } else {
                const { origin: candidateOrigin, qn: candidateQn } = doc;
                if (candidateQn !== qn.toLowerCase() && candidateOrigin === 'seal') {
                    reject(new Error(`Không cho phép cập nhật chữ quốc ngữ của đơn vị hành chính nguyên thủy (${candidateQn} -> ${qn})`));
                } else {
                    const docToUpdated = pickBy({
                        qn, nom, origin, active
                    }, (value) => !isUndefined(value));
                    DonViHanhChinhModel.findByIdAndUpdate(id, docToUpdated, { runValidators: true }).exec((err, res) => {
                        if (err) {
                            reject(err);
                        } else {
                            resolve(res);
                        }
                    });
                }
            }
        });
    });
}

export async function upsert(qn, nom, origin = undefined, active = undefined) {
    const docToUpserted = pickBy({
        qn, nom, origin, active
    }, v => v !== undefined);
    const dvhcDoc = await DonViHanhChinhModel.findOneAndUpdate(
        {
            origin: { $ne: 'seal' }, qn
        },
        docToUpserted,
        {
            new: true, upsert: true
        }
    ).exec();
    return dvhcDoc;
}

/**
 * Xóa đơn vị hành chính khởi database, hàm trả về một `Promise`
 * 
 * Nếu xóa đơn vị hành chính nguyên thủy, hàm sẽ báo lỗi.
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return new Promise((resolve, reject) => {
        read(id).exec((err, doc) => {
            if (err) {
                reject(err);
            } else {
                const { origin } = doc;
                if (origin === 'seal') {
                    reject(new Error('Không cho phép xóa đơn vị hành chính nguyên thủy'));
                } else {
                    DonViHanhChinhModel.findByIdAndRemove(id).exec((err, res) => {
                        if (err) {
                            reject(err);
                        } else {
                            resolve(res);
                        }
                    });
                }
            }
        });
    });
}

/**
 * Xóa tất cả các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return DonViHanhChinhModel.deleteMany({ origin: 'seal' });
}

export function loadDictDVHC() {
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

export const loadDVHCByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await DonViHanhChinhModel.paginate(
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

export default DonViHanhChinhModel;
