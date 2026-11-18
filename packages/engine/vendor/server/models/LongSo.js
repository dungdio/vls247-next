/**
 * Bảng Lòng sớ chứa thông tin của mỗi lòng sớ cùng với nhóm Bộ sớ mà lòng sớ này thuộc về
 */
import pickBy from 'lodash/pickBy';
import isPlainObject from 'lodash/isPlainObject';
import isEmpty from 'lodash/isEmpty';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import isArray from 'lodash/isArray';
import intersectionBy from 'lodash/intersectionBy';
import each from 'lodash/each';
import unionWith from 'lodash/unionWith';
import keys from 'lodash/keys';
import differenceWith from 'lodash/differenceWith';
import intersectionWith from 'lodash/intersectionWith';
import constants from '../constants/models';
import { addLongSoToBoSo, removeLongSoOfBoSo } from './BoSo';
import { ensureArrObjectIds } from '../utils/model';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const longsoSchema = new Schema(
    {
        // Bản build thật khai báo _id kiểu Number (kiểm chứng trong main.prod.js:
        // `new Schema({_id:{type:Number},lang:...})`), source map bị mất dòng này.
        _id: { type: Number },

        /**
         * ngôn ngữ dùng trong lòng sớ
         */
        lang: {
            type: String,
            enum: constants.LONG_SO_LANGUAGE,
            default: 'qn',
            es_indexed: true,
        },

        /**
         * tên của sớ
         */
        name: {
            type: String,
            required: [true, 'Lòng sớ tên là gì?'],
            es_indexed: true,
        },

        shortUID: {
            type: String,
            // unique: true, // không nên là duy nhất vì mỗi ông thầy có thể dùng các lòng sớ trùng nhau
            require: [true, 'Mã định danh lòng sớ dựa vào nội dung template'],
            es_indexed: true,
        },

        /**
         * Mô tả lòng sớ
         */
        description: {
            type: String,
        },

        /**
         *  template lòng sớ, template này kết hợp với dữ liệu nhập liệu dùng để render ra sớ
         */
        template: {
            type: {},
            required: [true, 'Thiếu template lòng sớ!'],
            validate: {
                validator: (template) => {
                    try {
                        // JSON.parse(template);
                        // return true;
                        return isPlainObject(template);
                    } catch (error) {
                        console.log('validate template lòng sớ', error);
                        return !template;
                    }
                },
                message: 'Template sớ không phải là JSONObject, {VALUE}'
            }
        },

        kind: {
            type: String,
            enum: constants.WORSHIP_KIND,
            require: true,
        },

        /**
         * các placeholder dùng trong template, placeholder là dấu hiệu nhận biết loại thông tin gì
         * cần điền vào template khi render sớ.
         */
        placeholders: {
            type: [],
            required: [true, 'Thiếu các placeholders của lòng sớ, nếu không có truyền vào "[]"'],
            validate: {
                validator: (anchors) => {
                    try {
                        // các placeholder lưu dạng JSONArray
                        // const placeholders = JSON.parse(anchors);
                        if (isArray(anchors)) {
                            const placeholders = anchors;
                            const intersectResult = intersectionBy(placeholders, constants.LONG_SO_PLACEHOLDERS, (value) => value.toLowerCase().trim());
                            // bộ placeholder dùng trong lòng sớ phải là tập con của bộ placeholder mẫu
                            return intersectResult.length === placeholders.length;
                        }
                        return false;
                    } catch (error) {
                        console.log('validate lòng sớ placeholder lỗi', error);
                        // vẫn validate true cho trường hợp lòng sớ không có template, với trường hợp đấy thì placeholders nên là các giá trị falsy
                        return !anchors;
                    }
                },
                message: 'Danh sách lưu có placeholder không hợp lệ, danh sách lưu {VALUE}'
            }
        },
        /**
         *  template này có đang active hay không
         */
        active: {
            type: Boolean,
            default: true
        },

        /**
         * Lòng sớ đã được verified chưa?
         */
        verified: {
            type: Boolean,
            default: false,
            es_indexed: true,
        },

        /**
         * các bộ sớ chứa lòng sớ này
         */
        cacBoSo: [{
            type: Schema.Types.ObjectId,
            ref: 'BoSo'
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

// longsoSchema.plugin(explain);
longsoSchema.plugin(paginate);
// longsoSchema.plugin(NoDiacriticalMark, { fieldNames: ['name'] });
useES(longsoSchema, {
    indexName: 'vlsLongSo',
    typeName: 'longso',
    noDiacriticFields: ['name'],
});

longsoSchema.index({
    active: -1,
    latestModified: -1
});
longsoSchema.index({
    active: -1,
    name: 1,
    lang: 1,
}, { background: true });
longsoSchema.index({
    shortUID: 1,
});
longsoSchema.index({
    active: -1,
    name: 1,
    latestModified: -1,
});

const LongSoModel = mongoose.model('LongSo', longsoSchema);

/**
 * Tạo mới đối tượng LongSo, hàm này không lưu dữ liệu vào DB
 * 
 * Nếu `placeholders` chứa các tag trùng nhau (phân biệt hoa thường) thì các phần tử lặp sẽ bị loại bỏ
 * 
 * @param {string} name tên lòng sớ
 * @param {string} shortUID mã lòng sớ cố định
 * @param {string} description mô tả lòng sớ
 * @param {*} template mẫu lòng sớ, mẫu này phải là JSONObject
 * @param {array} placeholders các placeholder dùng trong template, các placeholder lưu dạng JSONArray
 * @param {string} lang ngôn ngữ của lòng sớ _qn_ | _nom_ | _songngu_
 * @param {string} kind loại hình lòng sớ (tradition | modern)
 * @param {boolean} active 
 */
export function create(name, shortUID, description, template, placeholders, lang, kind = 'tradition', active = true) {
    // trường hợp placeholder chứa nhiều phần tử trùng nhau thì tự động loại bỏ các phần tử trùng và chỉ giữ lại một
    const uniquePlaceholders = {};
    let placeholdersDedicated = [];
    if (placeholders) {
        each(placeholders, ph => { uniquePlaceholders[ph] = true; });
        placeholdersDedicated = keys(uniquePlaceholders);
    }
    return new LongSoModel({
        name,
        shortUID,
        description,
        template,
        placeholders: placeholdersDedicated,
        lang,
        kind,
        active
    });
}


/**
 * Tạo mới một record trong bảng LongSo, hàm trả về `Promise`
 * 
 * @param {string} name tên lòng sớ
 * @param {string} shortUID mã lòng sớ cố định
 * @param {string} description mô tả lòng sớ
 * @param {*} template mẫu lòng sớ, mẫu này phải là JSONObject
 * @param {array} placeholders các placeholder dùng trong template, các placeholder lưu dạng JSONArray
 * @param {string} lang ngôn ngữ của lòng sớ _qn_ | _nom_ | _songngu_
 * @param {string} kind loại hình lòng sớ (tradition | modern)
 * @param {boolean} active
 */
export function addNew(name, shortUID, description, template, placeholders, lang, kind = 'tradition', active = true) {
    return create(name, shortUID, description, template, placeholders, lang, kind, active).save();
}


/**
 * Cập nhật thông tin lòng sớ, hàm trả về Query object.
 * 
 * Các tham số có giá trị là _undefined_ sẽ bị bỏ qua không cập nhật.
 * 
 * Nếu `placeholders` chứa các tag trùng nhau (phân biệt hoa thường) thì các phần tử lặp sẽ bị loại bỏ
 * 
 * @param {*} id string | ObjectId
 * @param {string} name tên lòng sớ
 * @param {string} shortUID mã lòng sớ cố định
 * @param {string} description mô tả lòng sớ
 * @param {*} template mẫu lòng sớ, mẫu này phải là JSONObject
 * @param {array} placeholders các placeholder dùng trong template, các placeholder lưu dạng JSONArray
 * @param {string} lang ngôn ngữ của lòng sớ _qn_ | _nom_ | _songngu_
 * @param {string} kind loại hình lòng sớ (tradition | modern)
 * @param {boolean} active
 * @param {boolean} verified
 */
export function update(
    id, name = undefined, shortUID = undefined, description = undefined, template = undefined,
    placeholders = undefined, lang = undefined, kind = undefined, active = undefined, verified = undefined
) {
    // trường hợp placeholder chứa nhiều phần tử trùng nhau thì tự động loại bỏ các phần tử trùng và chỉ giữ lại một
    const uniquePlaceholders = {};
    let placeholdersDedicated; // mặc định là undefined nghĩa là hàm sẽ bỏ qua không cập nhật placeholders
    if (placeholders) {
        each(placeholders, ph => { uniquePlaceholders[ph] = true; });
        placeholdersDedicated = keys(uniquePlaceholders);
    }
    const docToUpdated = pickBy({
        name,
        shortUID,
        description,
        template,
        placeholders: placeholdersDedicated,
        lang,
        kind,
        active,
        verified,
    }, (value) => !isUndefined(value));
    return LongSoModel.findByIdAndUpdate(
        id,
        docToUpdated,
        {
            runValidators: true,
            new: true // trả về document mới sau khi update
        }
    );
}


/**
 * Dạng short-cut của hàm #update lòng sớ, thuận tiện cho việc truyền vào các property cần cập nhật
 * 
 * Hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 * @param {*} properties 
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        name: undefined,
        shortUID: undefined,
        description: undefined,
        template: undefined,
        placeholders: undefined,
        lang: undefined,
        kind: undefined,
        active: undefined,
        verified: undefined,
    };
    const {
        name, description, template, placeholders, lang, kind, active, verified, shortUID
    } = { ...defaultProperties, ...properties };
    return update(id, name, shortUID, description, template, placeholders, lang, kind, active, verified);
}

/**
 * Cập nhật mẫu lòng sớ tương ứng với loại giấy tương ứng
 * 
 * Cấu trúc của tham số `template` như sau:
 * `
 * {
 *     paddingTop: 80,
 *     paddingBottom: 20,
 *     paddingLeft: 15,
 *     paddingRight: 20,
 *     width: 1500,
 *     height: 1250,
 *     cellsPerColumn: 50,
 *     cells: [...]
 * }
 * `
 * @param {*} id string | ObjectId
 * @param {*} template template tương ứng với paper cần update
 * @param {string} paper 
 */
export function updateSpecificTemplate(id, template, paper) {
    const templatePaper = `template.${paper}`;
    return LongSoModel.findByIdAndUpdate(
        id,
        {
            $set: {
                [templatePaper]: template
            }
        },
        {
            new: true,
            runValidators: false,
        }
    );
}

/**
 * Đọc tất cả các lòng sớ có trong DB, hàm trả về Query object
 */
export function readAll() {
    return LongSoModel.find({});
}


/**
 * Load lòng sớ có `id` tương ứng, hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return LongSoModel.findById(id);
}


/**
 * Xóa lòng sớ khỏi DB, hàm trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function remove(id) {
    return LongSoModel.findByIdAndRemove(id);
}


export function readLsHasPopulation(id) {
    return read(id)
        .populate({
            path: 'cacBoSo',
            match: {
                active: true,
            },
            select: {
                name: 1, _id: 1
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
 * Thêm lòng sớ vào các bộ sớ, hàm đồng thời edit các tham chiếu ở bảng _BoSo_ để đảm bảo data consistency.
 * Sớ lượng query sẽ được tự động tối ưu trong quá trình cập nhật.
 * 
 * Hàm trả về một `Promise`, nếu thành công hàm resolve([bosoId]) mảng các bosoId của bộ sớ thực sự được 
 * thêm lòng sớ, ngược lại hàm reject(err) chứa nguyên nhân lỗi.
 * 
 * @param {*} longsoId string | ObjectId
 * @param {array} cacBoSoIds array [string | ObjectId]
 */
export async function addToCacBoSo(longsoId, ...cacBoSoIds) {
    const bosoIds = ensureArrObjectIds(cacBoSoIds);

    if (!isNil(longsoId) && bosoIds && !isEmpty(bosoIds)) {
        const longso = await read(longsoId).exec();

        let { cacBoSo } = longso; // các bộ sớ đang chứa lòng sớ
        if (isNil(cacBoSo)) cacBoSo = [];

        // thực sự có những bộ sớ nào cần được thêm
        const bosoAdds = differenceWith(bosoIds, cacBoSo, (o1, o2) => o1.equals(o2));

        if (isEmpty(bosoAdds)) {
            // thực sự chẳng có bộ sớ nào cần thêm
            return bosoAdds;
        }

        // thêm các bộ sớ mới vào danh sách các bộ sớ chứa lòng sớ này
        const mergeGroups = unionWith(cacBoSo, bosoIds, (o1, o2) => o1.equals(o2));

        // cập nhật vào database LongSo các bộ sớ mới tương ứng của lòng sớ
        await LongSoModel.findByIdAndUpdate(longsoId, { cacBoSo: mergeGroups }).exec();

        const promises = [];
        each(bosoAdds, bsId => promises.push(addLongSoToBoSo(longsoId, bsId)));

        await Promise.all(promises);

        return bosoAdds;
    } else {
        throw new Error(`không thể thêm lòng sớ ${longsoId} vào các bộ sớ ${cacBoSoIds}`);
    }
}


/**
 * Loại lòng sớ khỏi các bộ sớ, hàm đồng thời edit các tham chiếu ở bảng _BoSo_ để đảm bảo data consistency.
 * Sớ lượng query sẽ được tự động tối ưu trong quá trình cập nhật.
 * 
 * Hàm trả về một `Promise`, nếu thành công hàm resolve([bosoId]) mảng các bosoId của bộ sớ thực sự có 
 * lòng sớ bị xóa, ngược lại hàm reject(err) chứa nguyên nhân lỗi.
 * 
 * @param {*} longsoId string | ObjectId
 * @param {array} cacBoSoIds array [string | ObjectId]
 */
export async function removeFromCacBoSo(longsoId, ...cacBoSoIds) {
    const bosoIds = ensureArrObjectIds(cacBoSoIds);

    if (!isNil(longsoId) && bosoIds && !isEmpty(bosoIds)) {
        const longso = await read(longsoId).exec();

        let { cacBoSo } = longso; // các bộ sớ đang chứa lòng sớ
        if (isNil(cacBoSo)) cacBoSo = [];

        // thực sự có những bộ sớ nào cần được xóa
        const bosoDels = intersectionWith(bosoIds, cacBoSo, (o1, o2) => o1.equals(o2));

        if (isEmpty(bosoDels)) {
            // thực sự chẳng có bộ sớ nào cần xóa
            return bosoDels;
        }

        // xóa các bộ sớ theo yêu cầu
        const mergeGroups = differenceWith(cacBoSo, bosoDels, (o1, o2) => o1.equals(o2));

        // cập nhật vào database LongSo các bộ sớ tương ứng với lòng sớ
        await LongSoModel.findByIdAndUpdate(longsoId, { cacBoSo: mergeGroups }).exec();

        const promises = [];
        each(bosoDels, bsId => promises.push(removeLongSoOfBoSo(longsoId, bsId)));

        await Promise.all(promises)

        return bosoDels;
    } else {
        throw new Error(`không thể bỏ lòng sớ ${longsoId} ra khỏi các bộ sớ ${cacBoSoIds}`);
    }
}

export const loadLongsoByPage = async (page, size, active = true, conditions = {}) => {
    const { docs, total, pages } = await LongSoModel.paginate(
        {
            active, ...conditions
        },
        {
            select: {
                placeholders: 0, template: 0, active: 0, __v: 0, createdAt: 0
            },
            sort: { name: 1, lang: 1 },
            // hint: { name: 1, lang: 1 },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
            // populate: {
            //     path: 'cacBoSo',
            //     match: {
            //         active: true,
            //     },
            //     select: {
            //         name: 1, _id: 1
            //     }
            // }
        }
    );
    return {
        docs, // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

LongSoModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', LongSoModel.collection.name, error);
    }
});

export default LongSoModel;
