/**
 * Từ điển Quốc ngữ - Nôm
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


const nomDictSchema = new Schema(
    {
        /**
         * ý nghĩa của từ
         */
        meaning: {
            type: String,
            required: false
        },

        /**
         * mã unicode của từ này, dùng cho mục đích tham khảo
         */
        codepoint: {
            type: Number,
            required: false,
            min: 0
        },

        /**
         * giải thich ý nghĩa của từ bằng tiếng anh
         */
        eng: {
            type: String,
            required: false
        }
    },
    {
        discriminatorKey: '__t'
    }
);


// nomDictSchema.plugin(explain);
nomDictSchema.plugin(paginate);
// nomDictSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(nomDictSchema, {
    indexName: 'vlsNomDict',
    typeName: 'nomdict',
    noDiacriticFields: ['qn']
});

const NomDictModel = BaseVlsModel.discriminator('NomDict', nomDictSchema);


/**
 * Biến đổi codepoint của kí tự thành dạng hiển thị được, nếu lỗi trả về `null`
 */
NomDictModel.schema.methods.toUniChar = function toUniChar() {
    const entry = this;
    const cp = entry.codepoint;
    try {
        if (cp) {
            return String.fromCodePoint(cp);
        }
    } catch (error) {
        console.error(`codepoint ${cp} không hợp lệ`, error);
    }
    return null;
};


/**
 * Tạo mới một instance của NomDict, hàm không insert dữ liệu vào database
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {string} meaning 
 * @param {string} origin 
 * @param {boolean} active 
 */
export function create(qn, nom, meaning, origin = 'seal', active = true) {
    return new NomDictModel({
        qn, nom, meaning, origin, active
    });
}


export function addNew(qn, nom, meaning, origin = 'seal', active = true) {
    return create(qn, nom, meaning, origin, active).save();
}


export function update(
    id, qn = undefined, nom = undefined, meaning = undefined, codepoint = undefined,
    origin = undefined, active = undefined, eng = undefined
) {
    const docToUpdated = pickBy({
        qn, nom, meaning, codepoint, origin, active, eng
    }, (value) => !isUndefined(value));
    return NomDictModel.findByIdAndUpdate(id, docToUpdated, { runValidators: true });
}


export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        qn: undefined,
        nom: undefined,
        meaning: undefined,
        codepoint: undefined,
        origin: undefined,
        active: undefined,
        eng: undefined
    };
    const {
        qn, nom, meaning, codepoint, origin, active, eng
    } = { ...defaultProperties, ...properties };
    return update(id, qn, nom, meaning, codepoint, origin, active, eng);
}


export function readAll() {
    return NomDictModel.find({});
}


export function read(id) {
    return NomDictModel.findById(id);
}


export function remove(id) {
    return NomDictModel.findByIdAndRemove(id);
}

/**
 * Xóa các document builtin (origin = seal)
 */
export function removeAllBuiltin() {
    return NomDictModel.deleteMany({ origin: 'seal' });
}

export function loadDictNomSingleWord() {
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
            meaning: 1,
            // origin: 1,
            latestModified: 1
        });
}


export const loadNomDictByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await NomDictModel.paginate(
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


export default NomDictModel;
