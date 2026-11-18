/**
 * Bảng Bộ sớ lưu thông tin các Bộ sớ và các Lòng sớ thuộc mỗi Bộ sớ tương ứng
 */
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import differenceWith from 'lodash/differenceWith';
import each from 'lodash/each';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import { ensureObjectId, ensureArrObjectIds } from '../utils/model';
import {
    addToCacBoSo,
    removeFromCacBoSo
} from './LongSo';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;

const bosoSchema = new Schema(
    {
        /**
         * Tên của bộ sớ
         */
        name: {
            type: String,
            required: [true, 'Bộ sớ này tên là gì?'],
            es_indexed: true,
        },

        /**
         * Mô tả của bộ sớ
         */
        description: {
            type: String
        },

        /**
         * Trạng thái bộ sớ đang active/inactive, dùng khi cần inactive một bộ sớ nào đấy, bộ sớ inactive
         * một thời gian nhất định mới bị xóa hẳn khỏi database.
         * Chú ý bộ sớ inactive nhưng không có nghĩa là các sớ thuộc bộ sớ đấy cũng bị inactive vì
         * một lòng sớ có thể thuộc nhiều bộ sớ khác nhau.
         */
        active: {
            type: Boolean,
            default: true
        },

        /**
         * Các lòng sớ thuộc bộ sớ này
         */
        cacLongSo: [{
            type: Schema.Types.ObjectId,
            ref: 'LongSo'
        }]
    },
    {
        es_extend: {
            cacLongSo: {
                es_type: 'integer',
                es_value: (document) => document.cacLongSo.length
            }
        },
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

// bosoSchema.plugin(explain);
bosoSchema.plugin(paginate);
// bosoSchema.plugin(NoDiacriticalMark, { fieldNames: ['name'] });
useES(bosoSchema, {
    indexName: 'vlsboso',
    typeName: 'boso',
    noDiacriticFields: ['name']
});

bosoSchema.index({
    active: -1,
    latestModified: -1,
});
bosoSchema.index({
    active: -1,
    name: 1,
    latestModified: -1,
});

const BoSoModel = mongoose.model('BoSo', bosoSchema);

/**
 * Tạo mới BoSo instance, hàm không lưu dữ liệu vào DB
 * 
 * @param {string} name tên bộ sớ
 * @param {string} description mô tả bộ sớ
 * @param {boolean} active 
 */
export function create(name, description, active = true) {
    return new BoSoModel({
        name, description, active
    });
}


/**
 * Tạo mới một record Bộ Sớ trong bảng BoSo, hàm trả về `Promise`
 * 
 * @param {string} name tên bộ sớ
 * @param {string} description mô tả bộ sớ
 * @param {boolean} active
 */
export function addNew(name, description, active = true) {
    return create(name, description, active).save();
}


/**
 * Cập nhật thông tin bộ sớ, hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 * @param {string} name tên bộ sớ
 * @param {string} description mô tả bộ sớ
 * @param {boolean} active
 */
export function update(id, name = undefined, description = undefined, active = undefined) {
    const docToUpdated = pickBy({
        name,
        description,
        active
    }, (value) => !isUndefined(value));
    return BoSoModel.findByIdAndUpdate(
        id,
        docToUpdated,
        {
            runValidators: true,
            new: true, // trả về document mới sau khi updated
        }
    );
}


/**
 * Dạng short-cut của hàm #update bộ sớ, thuận tiện cho việc truyền các property cần cập nhật
 * 
 * Hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties 
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        name: undefined,
        description: undefined,
        active: undefined
    };
    const {
        name, description, active
    } = { ...defaultProperties, ...properties };
    return update(id, name, description, active);
}


/**
 * Load toàn bộ thông tin bộ sớ từ database, hàm trả về Query object
 */
export function readAll() {
    return BoSoModel.find({});
}


/**
 * Load bộ sớ có `id` tương ứng
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return BoSoModel.findById(id);
}


/**
 * Xóa bộ sớ khỏi database
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return BoSoModel.findByIdAndRemove(id);
}


export function readBsHasPopulation(id) {
    return read(id)
        .populate({
            path: 'cacLongSo',
            match: {
                active: true,
            },
            select: {
                name: 1, lang: 1, _id: 1, latestModified: 1, shortUID: 1
            },
            options: {
                sort: {
                    name: 1,
                    latestModified: -1,
                }
            }
        })
        .select({
            createdAt: 0, __v: 0, active: 0,
        })
        .where({
            active: true,
        })
        .sort({
            latestModified: -1,
        });
}

/**
 * Upsert các bộ sớ, tham số `properties` có cấu trúc
 * ```
 * {
 *   name: 'Tên bộ sớ', // bắt buộc nếu tác vụ là insert
 *   description: 'mô tả bộ sớ',
 *   active: true/false, // boolean
 *   cacLongSo: ['5adcd6de2b536a3fb4faa56b', ...] // mảng các lòng sớ cần update
 * }
 * ```
 * Hàm trả về `Promise`, thành công resolve(bosoId), ngược lại reject(err) tương ứng
 * 
 * @param {*} id string | ObjectId | undefined, id của bộ sớ
 * @param {*} properties cấu trúc mô tả như trên
 */
export async function upsertBoSo(id, properties) {
    const {
        name, description, active, cacLongSo
    } = properties;
    const newCacLongsoIds = ensureArrObjectIds(cacLongSo || []);
    if (isNil(id)) {
        // insert
        const boso = await addNew(name, description, active);
        if (!isEmpty(newCacLongsoIds)) {
            // tăng performance bằng cách cập nhật trước dữ liệu cacLongSo của BoSo, để những lần gọi sau
            // của các hàm addToCacBoSo/removeFromCacBoSo chỉ là thủ tục của việc cập nhật lại bộ sớ của lòng sớ
            // còn tác vụ cập nhật các lòng sớ của bộ sớ sẽ được bỏ qua
            await BoSoModel.findByIdAndUpdate(boso._id, { cacLongSo: newCacLongsoIds }).exec();
            // cập nhật lại các lòng sớ
            await Promise.all(map(newCacLongsoIds, longsoId => addToCacBoSo(longsoId, boso._id)));
        }
        return boso._id;
    }
    // update
    const boso = await update(id, name, description, active).exec();
    const oldCacLongsoIds = boso.cacLongSo || [];
    const cacLsDeleted = differenceWith(oldCacLongsoIds, newCacLongsoIds, (o1, o2) => o1.equals(o2));
    const cacLsAdded = differenceWith(newCacLongsoIds, oldCacLongsoIds, (o1, o2) => o1.equals(o2));
    // tăng performance bằng cách cập nhật trước dữ liệu cacLongSo của BoSo, để những lần gọi sau
    // của các hàm addToCacBoSo/removeFromCacBoSo chỉ là thủ tục của việc cập nhật lại bộ sớ của lòng sớ
    // còn tác vụ cập nhật các lòng sớ của bộ sớ sẽ được bỏ qua
    await BoSoModel.findByIdAndUpdate(boso._id, { cacLongSo: newCacLongsoIds }).exec();
    // cập nhật lại lòng sớ
    await Promise.all(map(cacLsDeleted, lsId => removeFromCacBoSo(lsId, boso._id)));
    await Promise.all(map(cacLsAdded, lsId => addToCacBoSo(lsId, boso._id)));
    return boso._id;
}


/**
 * **INTERNAL USAGE - Không dùng hàm này để thêm lòng sớ vào bộ sớ** vì sẽ gây lỗi data inconsistence
 * 
 * Nếu muốn thêm lòng sớ vào bộ sớ hãy dùng hàm `addToCacBoSo` ở class LongSo
 * 
 * Hàm trả về một `Promise`, nếu thành công hàm resolve(undefined), ngược lại hàm reject(err) kèm nguyên
 * nhân lỗi.
 * 
 * @param {*} longsoId string | ObjectId
 * @param {*} bosoId string | ObjectId
 */
export async function addLongSoToBoSo(longsoId, bosoId) {
    if (isNil(longsoId) || isNil(bosoId)) {
        throw new Error(`không thể thêm lòng sớ ${longsoId} vào bộ sớ ${bosoId}`);
    }
    const longso = ensureObjectId(longsoId);
    const boso = await read(bosoId).exec();

    let { cacLongSo } = boso;
    // không có dữ liệu trong trường hợp các bộ sớ chưa được cập nhật thông tin
    if (isNil(cacLongSo)) cacLongSo = [];

    let alreadyHad = false;
    each(cacLongSo, (item) => {
        if (item.equals(longso)) {
            alreadyHad = true;
            return false;
        }
    });

    if (alreadyHad) {
        // không cần cập nhật lại db vì lòng sớ đã tồn tại trước
        return;
    }

    const cacLongSoUpdated = unionWith(cacLongSo, [longso], (o1, o2) => o1.equals(o2));
    await BoSoModel.findByIdAndUpdate(bosoId, { cacLongSo: cacLongSoUpdated }).exec();
}


/**
 * **INTERNAL USAGE - Không dùng hàm này để loại lòng sớ khỏi bộ sớ** vì sẽ gây lỗi data inconsistence
 *
 * Nếu muốn loại lòng sớ khỏi bộ sớ hãy dùng hàm `removeFromCacBoSo` ở class LongSo
 * 
 * Hàm trả về một `Promise`, nếu thành công thì resolve(undefined) ngược lại reject(err) với nguyên
 * nhân lỗi tương ứng.
 * 
 * @param {*} longsoId string | ObjectId
 * @param {*} bosoId string | ObjectId
 */
export async function removeLongSoOfBoSo(longsoId, bosoId) {
    if (isNil(longsoId) || isNil(bosoId)) {
        throw new Error(`không thể bỏ lòng sớ ${longsoId} ra khỏi bộ sớ ${bosoId}`);
    }
    const longso = ensureObjectId(longsoId);
    const boso = await read(bosoId).exec();

    let { cacLongSo } = boso;
    // không có dữ liệu trong trường hợp các bộ sớ chưa được cập nhật thông tin
    if (isNil(cacLongSo)) cacLongSo = [];

    let alreadyHad = false;
    each(cacLongSo, (item) => {
        if (item.equals(longso)) {
            alreadyHad = true;
            return false;
        }
    });

    if (!alreadyHad) {
        // không cần cập nhật lại db vì hiện tại lòng sớ này đã không liên kết với bộ sớ này
        return;
    }

    const cacLongSoUpdated = filter(cacLongSo, (value) => !value.equals(longso));
    await BoSoModel.findByIdAndUpdate(bosoId, { cacLongSo: cacLongSoUpdated }).exec();
}

/**
 * Xóa trống các lòng sớ trong bộ sớ
 * @param {*} boSoId String hoặc Object Id
 */
export function clearBoSo(boSoId) {
    return BoSoModel.findByIdAndUpdate(
        boSoId,
        { cacLongSo: [] },
    );
}

export const loadBosoByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await BoSoModel.paginate(
        {
            active: true, ...conditions
        },
        {
            select: {
                createdAt: 0, __v: 0, active: 0,
            },
            sort: { name: 1, latestModified: -1 },
            // hint: { name: 1, lang: 1 },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
            populate: {
                path: 'cacLongSo',
                match: {
                    active: true,
                },
                select: {
                    name: 1, lang: 1, _id: 1, latestModified: 1, shortUID: 1
                },
                // options: {
                //     sort: {
                //         name: 1,
                //         lang: 1,
                //         // latestModified: -1,
                //     }
                // }
            }
        }
    );
    return {
        docs, // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

BoSoModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', BoSoModel.collection.name, error);
    }
});

export default BoSoModel;
