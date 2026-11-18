/**
 * Bảng Nhóm khách hàng lưu thông tin các nhóm khách hàng và các hộ gia đình tương ứng thuộc nhóm này
 * 
 * Nhóm khách hàng còn có tên gọi khác là nhóm các hộ gia đình
 */
import pickBy from 'lodash/pickBy';
import each from 'lodash/each';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import { ensureArrObjectIds, ensureObjectId } from '../utils/model';
import KhachHang from './KhachHang'; // import để fix lỗi  MissingSchemaError: Schema hasn't been registered for model "KhachHang"
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const groupSchema = new Schema(
    {
        /**
         * Tên của nhóm khách hàng
         */
        name: {
            type: String,
            required: [true, 'Nhóm khách hàng này tên là gì?'],
            es_indexed: true,
        },

        /**
         * Mô tả về nhóm khách hàng
         */
        description: {
            type: String,
            es_indexed: true,
        },

        /**
         * Trạng thái nhóm khách hàng đang active/inactive, dùng khi cần inactive một khách hàng nào đấy, 
         * khách hàng inactive một thời gian nhất định mới bị xóa hẳn khỏi database.
         * Chú ý nhóm khách hàng inactive nhưng không có nghĩa là các khách hàng thuộc nhóm đấy cũng bị 
         * inactive vì một khách hàng có thể thuộc nhiều nhóm khác nhau.
         */
        active: {
            type: Boolean,
            default: true
        },

        /**
         * Các khách hàng thuộc nhóm này
         */
        customers: [{
            type: Schema.Types.ObjectId,
            ref: 'KhachHang'
        }]
    },
    {
        collation: {
            locale: 'vi@collation=traditional',
            strength: 1, // so sánh string bỏ qua diacritics, ví dụ Tú và Tu là như nhau
            caseLevel: true, // sắp xếp string không tính đến hoa thường, ví dụ "A a B b" thay vì "a b A B" (chỉ có ý nghĩa khi strength < 3)
            normalization: true, // chuẩn hóa Unicode
            numericOrdering: true, // sắp xếp "số_10" ra sau "số_2" thay vì "số_2" đứng sau "số_10"
        },
        useNestedStrict: true,
        timestamps: {
            updatedAt: 'latestModified'
        }
    }
);

// groupSchema.plugin(explain);
groupSchema.plugin(paginate);
// groupSchema.plugin(NoDiacriticalMark, { fieldNames: ['name'] });
useES(groupSchema, {
    indexName: 'vlsNhomKhachHang',
    typeName: 'nhomkhachhang',
    noDiacriticFields: ['name']
});

groupSchema.index({
    active: -1,
    latestModified: -1,
});

const NhomKhachHangModel = mongoose.model('NhomKhachHang', groupSchema);


/**
 * Tạo mới một instance NhomKhachHang
 * 
 * @param {string} name 
 * @param {string} description 
 * @param {boolean} active 
 */
export function create(name, description, active = true) {
    return new NhomKhachHangModel({ name, description, active });
}


/**
 * Thêm mới một record NhomKhachHang vào database, hàm trả về `Promise`
 * 
 * Nếu một document có cùng tên đã tồn tại thì lấy document đấy và trả về, nói cách
 * khác tên nhóm là duy nhất cho mỗi nhóm.
 * 
 * @param {string} name tên nhóm, phân biệt cho mỗi nhóm (có phân biệt HOA thường)
 * @param {string} description mô tả tên nhóm
 * @param {boolean} active 
 */
export function addNew(name, description, active = true) {
    // hàm save của Mongoose trả về Promise
    return NhomKhachHangModel.findOne({ name }).then(doc => {
        if (isNil(doc)) return create(name, description, active).save();
        return doc;
    });
}


/**
 * Cập nhật thông tin của nhóm khách hàng, hàm trả về một Query object
 * 
 * Không cho phép cập nhật lại tên nhóm vì 2 nhóm không được phép trùng tên
 * 
 * __LƯU Ý không dùng hàm này để cập nhật danh sách khách hàng vào một nhóm__ vì có thể gây data inconsistence,
 * - `customers` bỏ qua không truyển dữ liệu cho tham số này
 * 
 * Nếu muốn gán/bỏ một khách hàng vào một nhóm thì tham khảo hàm `addToGroups`, 
 * `removeFromGroups` của class KhachHang
 * 
 * @param {*} id string | ObjectId
 * @param {string} description 
 * @param {boolean} active 
 * @param {array} customers array [string | ObjectId]
 */
export function update(id, description = undefined, active = undefined, customers = undefined) {
    const customerIds = ensureArrObjectIds(customers);
    const docToUpdated = pickBy({
        description, active, customers: customerIds
    }, (value) => !isUndefined(value));
    return NhomKhachHangModel.findByIdAndUpdate(
        id, docToUpdated,
        {
            runValidators: true,
            new: true, // trả về document sau khi updated
        }
    );
}


/**
 * Dạng short-cut của hàm #update thông tin nhóm khách hàng, xem chi tiết hàm #update
 * để tham khảo chi tiết các properties
 * 
 * Hàm trả về Query object
 * 
 * __LƯU Ý không dùng hàm này để cập nhật danh sách khách hàng vào một nhóm__ vì có thể gây data inconsistance,
 * - `customers` bỏ qua không truyển dữ liệu cho tham số này
 *
 * Nếu muốn gán một khách hàng vào một nhóm thì tham khảo hàm `addToGroups`, 
 * `removeFromGroups` của class KhachHang
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties các property cần cập nhật, ví dụ _{name: 'VIP', active: true}_
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        description: undefined,
        active: undefined,
        customers: undefined
    };

    const {
        description, active, customers
    } = { ...defaultProperties, ...properties };
    return update(id, description, active, customers);
}


/**
 * Load tất cả các nhóm khách hàng, trả về Query object
 */
export function readAll() {
    return NhomKhachHangModel.find({});
}


/**
 * Load thông tin nhóm khách hàng tương ứng với id cung cấp, trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return NhomKhachHangModel.findById(id);
}


/**
 * Xóa nhóm khách hàng, trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return NhomKhachHangModel.findByIdAndRemove(id);
}


export function readCustomerGroupHasPopulation(id) {
    return read(id)
        .populate({
            path: 'customers',
            select: {
                giaQuyen: 1, _id: 0,
            },
            populate: {
                path: 'giaQuyen',
                match: {
                    active: true, hoh: true,
                },
                select: {
                    properName: 1, hoh: 1, latestModified: 1,
                },
                options: {
                    latestModified: -1,
                }
            }
        })
        .where({
            active: true,
        })
        .select({
            createdAt: 0, active: 0, __v: 0,
        })
        .sort({
            latestModifed: -1,
        });
}


/**
 * **INTERNAL USE - Không dùng hàm này nếu không chắc chắn**
 * 
 * Thêm khách hàng _customerId_ vào nhóm khách hàng _groupId_, hàm này dùng để hỗ trợ cho
 * hàm _addToGroups_ (thuộc class _KhachHang_), nếu gọi riêng hàm này thì sẽ gây hiện tượng
 * data inconsistence.
 * 
 * Hàm trả về một `Promise`, nếu thành công hàm resolve(undefined), nếu có lỗi hàm reject(err)
 * kèm lỗi
 * 
 * @param {*} customerId string | ObjectId
 * @param {*} groupId string | ObjectId
 */
export async function addCustomerToGroup(customerId, groupId) {
    if (isNil(customerId) || isNil(groupId)) {
        throw new Error(`Không thể thêm khách hàng ${customerId} vào nhóm ${groupId}`);
    }
    const cId = ensureObjectId(customerId);
    const nhomKH = await read(groupId).exec();

    let { customers } = nhomKH;
    // không có dữ liệu trong trường hợp nhóm khách hàng chưa được cập nhật thông tin
    if (isNil(customers)) customers = [];

    let alreadyHad = false;
    each(customers, (item) => {
        if (item.equals(cId)) {
            alreadyHad = true;
            return false;
        }
    });

    if (alreadyHad) {
        // không cần cập nhật lại db vì khách hàng đã tồn tại trước
        return;
    }

    const customersUpdated = unionWith(customers, [cId], (o1, o2) => o1.equals(o2));
    await shortcutUpdate(groupId, { customers: customersUpdated }).exec();
}


/**
 * **INTERNAL USE - Không dùng hàm này nếu không chắc chắn**
 *
 * Loại bỏ khách hàng _customerId_ khỏi nhóm khách hàng _groupId_, hàm này dùng để hỗ trợ cho
 * hàm _removeFromGroups_ (thuộc class _KhachHang_), nếu gọi riêng hàm này thì sẽ gây hiện tượng
 * data inconsistence
 * 
 * Hàm trả về một `Promise`, nếu thành công hàm resolve(undefined), nếu có lỗi hàm reject(err)
 * kèm lỗi
 * 
 * @param {*} customerId string | ObjectId
 * @param {*} groupId string | ObjectId
 */
export async function removeCustomeOfGroup(customerId, groupId) {
    if (isNil(customerId) || isNil(groupId)) {
        throw new Error(`Không thể bỏ khách hàng ${customerId} ra khỏi nhóm ${groupId}`);
    }
    const cId = ensureObjectId(customerId);
    const nhomKH = await read(groupId).exec();

    let { customers } = nhomKH;
    // không có dữ liệu trong trường hợp nhóm khách hàng chưa được cập nhật thông tin
    if (isNil(customers)) customers = [];

    let alreadyHad = false;
    each(customers, (item) => {
        if (item.equals(cId)) {
            alreadyHad = true;
            return false;
        }
    });

    if (!alreadyHad) {
        // không cần cập nhật lại db vì hiện tại khách hàng này đã không liên kết với nhóm này
        return;
    }

    const customersUpdated = filter(customers, (value) => !value.equals(cId));
    await shortcutUpdate(groupId, { customers: customersUpdated }).exec();
}


export const loadCustomerGroupsByPage = async (page, size) => {
    const { docs, total, pages } = await NhomKhachHangModel.paginate(
        {
            active: true
        },
        {
            select: {
                createdAt: 0, active: 0, __v: 0,
            },
            sort: { latestModified: -1 },
            // hint: { latestModified: -1 },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
            populate: {
                path: 'customers',
                select: {
                    giaQuyen: 1, _id: 0,
                },
                match: { active: true }, // lọc bỏ những hộ gia đình không active
                populate: {
                    path: 'giaQuyen',
                    match: {
                        active: true, hoh: true,
                    },
                    select: {
                        properName: 1, hoh: 1, latestModified: 1,
                    },
                    options: {
                        latestModified: -1,
                    }
                }
            }
        }
    );
    return {
        docs, // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

NhomKhachHangModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', NhomKhachHangModel.collection.name, error);
    }
});

export default NhomKhachHangModel;
