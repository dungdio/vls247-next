/**
 * Cấu trúc bảng Địa chỉ (từ điển mapping địa danh, vị trí địa lý giữa Quốc ngữ và Nôm)
 * Dữ liệu địa chỉ này dùng để dịch và tạo suggestion ở client
 */
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import has from 'lodash/has';
import isUndefined from 'lodash/isUndefined';
import concat from 'lodash/concat';
import isFunction from 'lodash/isFunction';
import join from 'lodash/join';
import isArray from 'lodash/isArray';
import each from 'lodash/each';
import entries from 'lodash/entries';
import BaseVlsModel from './BaseVlsDictionary';

import {
    addNew as addNewDvhc,
    update as updateDvhcDic,
    upsert as upsertDvhcDic,
    loadDictDVHC
} from './DonViHanhChinh';
import {
    addNew as addToSecondaryDic,
    shortcutUpdate as updateSecondaryDic
} from './NomDict';
import { understandItemsModified, ensureObjectId } from '../utils/model';
import Dictionary from '../translator/dict';
import Translator from '../translator/general';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';
import commonUtils from '../utils/common';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;

const diachiSchema = new Schema(
    {
        /**
         * loại địa chỉ (chính là đơn vị hành chính tương ứng với địa chỉ)
         */
        dcType: {
            type: Schema.Types.ObjectId,
            ref: 'DonViHanhChinh'
        }
    },
    {
        discriminatorKey: '__t'
    }
);

// diachiSchema.plugin(explain);
diachiSchema.plugin(paginate);
// diachiSchema.plugin(NoDiacriticalMark, { fieldNames: ['qn'] });
useES(diachiSchema, {
    indexName: 'vlsDiaChi',
    typeName: 'diachi',
    noDiacriticFields: ['qn']
});

const DiaChiModel = BaseVlsModel.discriminator('DiaChi', diachiSchema);


/**
 * Tạo mới một đối tượng địa chỉ, đối tượng tạo mới chưa được lưu vào database.
 * 
 * Hàm trả về một instance của class DiaChi
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} donvihanhchinhId id của đơn vị hành chính (là string hoặc ObjectId)
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function create(qn, nom, donvihanhchinhId, origin = 'seal', active = true) {
    // const dcType = isString(donvihanhchinhId) ? Schema.Types.ObjectId(donvihanhchinhId) : donvihanhchinhId;
    const dcType = ensureObjectId(donvihanhchinhId);
    return new DiaChiModel({
        qn, nom, origin, active, dcType
    });
}


/**
 * Tạo mới một record trong database, hàm này trả về một Promise.
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} donvihanhchinhId id của đơn vị hành chính (là string hoặc ObjectId)
 * @param {*} origin nhận 1 trong 3 giá trị seal | customize | null
 * @param {*} active 
 */
export function addNew(qn, nom, donvihanhchinhId, origin = 'seal', active = true) {
    return create(qn, nom, donvihanhchinhId, origin, active).save();
}


/**
 * Tạo mới record địa chỉ trong database, đơn vị hành chính đi kèm với địa chỉ cũng được tạo cùng.
 * Sau khi gọi hàm này thì địa chỉ sẽ được tạo mới trong database luôn, trong trường hợp vì lỗi không
 * tạo mới được địa chỉ và có truyền vào hàm `handleError` thì hàm này sẽ được gọi với tham số đầu
 * vào của hàm là `err` mô tả nguyên nhân lỗi.
 * 
 * @param {string} qn 
 * @param {string} nom 
 * @param {object} dvhc phải chứa 2 trường `qn` và `nom` của đơn vị hành chính, *origin* và *active* để 
 * tạo đơn vị hành chính sẽ mượn của địa chỉ.
 * @param {*} origin 
 * @param {*} active 
 * @param {*} handleError nếu là hàm thì hàm này sẽ được gọi khi không tạo mới được địa chỉ
 */
export function addNewWithDvhc(qn, nom, dvhc, origin = 'seal', active = true, handleError = undefined) {
    if (has(dvhc, 'qn') && has(dvhc, 'nom')) {
        addNewDvhc(dvhc.qn, dvhc.nom, origin, active)
            .then((donvihanhchinh) => {
                const dc = new DiaChiModel({
                    qn, nom, origin, active, dcType: donvihanhchinh._id
                });
                dc.save((err) => {
                    if (isFunction(handleError) && err) {
                        // handle lỗi tạo mới địa chỉ
                        handleError(err);
                    }
                });
            })
            .catch((err) => {
                if (isFunction(handleError) && err) {
                    // handle lỗi tạo mới đơn vị hành chính
                    handleError(err);
                }
            });
    }
}


/**
 * Cập nhật một record trong database, trả về đối tượng Query, các giá trị cần cập nhật
 * nếu được gán là `undefined` sẽ bị bỏ qua không cập nhật vào database.
 * 
 * @param {*} id là string | number | objectid
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} donvihanhchinhId id của đơn vị hành chính (là string hoặc ObjectId)
 * @param {*} origin 
 * @param {*} active 
 */
export function update(id, qn, nom, donvihanhchinhId = undefined, origin = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, origin, active, dcType: donvihanhchinhId
    }, (value) => !isUndefined(value));
    return DiaChiModel.findByIdAndUpdate(id, docToUpdated, { runValidators: true });
}

export async function upsert(qn, nom, dvhcId = undefined, origin = undefined, active = undefined) {
    const docToUpserted = pickBy({
        qn, nom, origin, active, dcType: dvhcId
    }, v => v !== undefined);
    const diachiDoc = await DiaChiModel.findOneAndUpdate(
        {
            origin: { $ne: 'seal' }, qn
        },
        docToUpserted,
        {
            new: true, upsert: true
        }
    ).exec();
    return diachiDoc;
}

/**
 * Lấy toàn bộ dữ liệu địa chỉ có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return DiaChiModel.find({});
}


/**
 * Lấy dữ liệu của địa chỉ có id tương ứng
 * 
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return DiaChiModel.findById(id);
}


/**
 * Xóa địa chỉ khỏi database, hàm trả về đối tượng Query
 * 
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return DiaChiModel.findByIdAndRemove(id);
}

/**
 * Xóa tất cả các document nguyên bản (origin = seal)
 */
export function removeAllBuiltin() {
    return DiaChiModel.deleteMany({ origin: 'seal' });
}

/**
 * Load tất cả từ điển địa chỉ kèm đơn vị hành chính tương ứng của địa chỉ. Hàm trả về Query object
 * 
 * Sử dụng cẩn thận vì hàm dùng populate nên ảnh hưởng đến perf của hệ thống.
 */
export function readAllWithDVHC() {
    return readAll().populate({
        path: 'dcType',
        select: {
            qn: 1,
            nom: 1,
            active: 1,
            latestModified: 1,
            _id: 0,
            __t: 0
        }
    });
}


/**
 * Load thông tin của địa chỉ kèm thông tin đơn vị hành chính gắn kèm với địa chỉ này
 * Hàm trả về Query object.
 * 
 * Sử dụng cẩn thận thì hàm dùng populate gây ảnh hưởng perf của hệ thống.
 * 
 * @param {*} id string | Object của địa chỉ
 */
export function readWidthDVHC(id) {
    return read(id).populate({
        path: 'dcType',
        select: '-origin'
    });
}


/**
 * @deprecated chuyến sang sử dụng hàm `loadDictDiaChiAggregation`, chú ý hàm này và `loadDictDiaChiAggregation`
 * trả về kết quả không cùng format.
 */
function loadDictDiaChiNoAggregation() { // eslint-disable-line
    return readAll()
        .where({ active: true })
        .where('origin').in(['seal', 'customize'])
        .sort({
            origin: 1,
            latestModified: -1
        })
        .select({
            qn: 1,
            nom: 1,
            dcType: 1,
            origin: 1,
            latestModified: 1
        })
        .populate({
            path: 'dcType',
            select: {
                qn: 1
            }
        });
}


/**
 * Trả về các danh sách địa chỉ được gom nhóm theo đơn vị hành chính
 * 
 * Kết quả hàm này trả về sau đấy có thể chaining bằng hàm `.exec` hoặc sử dụng như một Promise
 */
function loadDictDiaChiAggregation() {
    return DiaChiModel.aggregate([
        {
            $project:
            {
                __v: 0,
                createdAt: 0
            }
        },
        // lọc địa chỉ
        {
            $match:
            {
                __t: 'DiaChi',
                active: true
            }
        },
        // ưu tiên hiển thị các kết quả của người dùng mới sửa gần đây nhất
        {
            $sort:
            {
                origin: 1,
                latestModified: -1
            }
        },
        // join đơn vị hành chính tương ứng
        {
            $lookup:
            {
                from: 'BaseDict',
                foreignField: '_id',
                localField: 'dcType',
                as: 'dcType'
            }
        },
        // kết quả join một địa chỉ có thể có nhiều đơn vị hành chính, tuy nhiên chúng ta chỉ 
        // cần các đơn vị hành chính active
        {
            $unwind:
            {
                path: '$dcType',
                preserveNullAndEmptyArrays: true, // một số record không có trường dcType thì vẫn giữ
            }
        },
        // lọc bỏ các đơn vị hành chính inactive của kết quả join
        {
            $match:
            {
                $or:
                    [
                        {
                            dcType:
                            {
                                $exists: false
                            }
                        },
                        {
                            'dcType.active': true
                        }
                    ]
            }
        },
        // gom nhóm địa chỉ theo đơn vị hành chính (nếu RAM vượt quá 100MB sẽ có exception
        // => phải điều chỉnh options của aggregate)
        {
            $group:
            {
                _id: { $ifNull: [{ $toLower: '$dcType.qn' }, 'uncategorized'] },
                dictionary:
                {
                    $push:
                    {
                        _id: '$_id',
                        origin: '$origin',
                        qn: '$qn',
                        nom: '$nom',
                        latestModified: '$latestModified'
                    }
                }
            }
        }
    ]);
}


/**
 * Xem hàm `loadDictDiaChiAggregation`
 * 
 * Hàm trả về một Aggregate, chạy hàm `exec` để lấy về Promise
 */
export function loadDictDiaChi() {
    Logger.debug('load từ điển địa chỉ aggregation');
    return loadDictDiaChiAggregation();
}


const validateDiaChiItems = (diachiItems) => {
    if (!isArray(diachiItems)) return false;
    let ok = true;
    each(diachiItems, item => {
        const { areaUnit, location } = item;
        // cả đơn vị hành chính và địa danh cũng phải là mảng
        ok = isArray(location); /* && isArray(areaUnit) */
        if (areaUnit) {
            ok = ok && isArray(areaUnit);
        }
        if (!ok) return false;
    });
    return ok;
};


const handlingOperationOnSecondaryDict = (secondaryDictAu, secondaryDictLoc) => {
    // bổ sung các element của AREAUNIT và LOCATION vào từ điển Quốc ngữ - Nôm
    const operationsSecondaryDicTodo = [];
    each(concat(secondaryDictAu, secondaryDictLoc), item => {
        const {
            qn, nom, oid, action
        } = item;
        if (action === 'insert') {
            const promiseInsert = addToSecondaryDic(qn, nom, null, 'customize');
            operationsSecondaryDicTodo.push(promiseInsert);
        } else if (action === 'update') {
            const promiseUpdate = updateSecondaryDic(oid, { qn, nom, origin: 'customize' }).exec();
            operationsSecondaryDicTodo.push(promiseUpdate);
        }
    });
    return Promise.all(operationsSecondaryDicTodo)
        .then((secondaryDicTodoResult) => {
            if (!isEmpty(secondaryDicTodoResult)) {
                // Translator.instance.noticeSubDictChanged({ qnnomDic: true });
                commonUtils.notifyDicsChanged({ qnnomDic: true });
            }
        });
};


const handlingOperationOnDvhcDict = (masterDictAu) => {
    // bổ sung từ điển Đơn vị hành chính
    const operationsDvhcDicTodo = [];
    each(entries(masterDictAu), pair => {
        // idx là index của phần tử trong mảng của tham số diachiItems
        const [idx, item] = pair; // eslint-disable-line
        const {
            qn, nom, oid, action
        } = item;
        if (action === 'upsert') {
            const promiseUpsert = upsertDvhcDic(qn, nom, 'customize', true);
            operationsDvhcDicTodo.push(promiseUpsert);
        } else if (action === 'update') {
            const promiseUpdate = updateDvhcDic(oid, qn, nom, 'customize');
            operationsDvhcDicTodo.push(promiseUpdate);
        }
    });

    return new Promise((resolve, reject) => {
        Promise.all(operationsDvhcDicTodo)
            .then((dvhcDicTodoResult) => {
                // thông báo cho translator biết từ điển Đon vị hành chính vừa được bổ sung dữ liệu
                if (!isEmpty(dvhcDicTodoResult)) {
                    // Translator.instance.noticeSubDictChanged({ dvhc: true });
                    commonUtils.notifyDicsChanged({ dvhc: true });
                }
                loadDictDVHC().lean().exec((err, res) => {
                    if (err) {
                        reject(err);
                        return;
                    }
                    // build từ điển đơn vị hành chính và từ điển này dùng để truy vấn nhanh objectId của dvhc
                    const dvhcDictionary = new Dictionary(res);
                    resolve(dvhcDictionary);
                });
            })
            .catch(err => {
                reject(err);
            });
    });
};


const handlingOperationOnDiaChiDict = (diachiItems, masterDictLoc, dvhcDictionary) => {
    // mảng các ObjectId của location sẽ được dùng update vào Mongo
    const finalLocationIds = [];
    const operationsDiaChiDicTodo = [];
    // build danh sách ObjectId từ mảng các địa chỉ của tham số đầu vào `diachiItems`
    each(diachiItems, (item, idx) => {
        const loc = masterDictLoc[idx];
        if (loc === undefined) {
            // item địa chỉ này không nằm trong từ điển LOCATION đánh dấu sửa đổi
            finalLocationIds.push(item.location[0].oid);
        } else {
            const {
                qn, nom, oid, action
            } = loc;
            const dvhcName = join(map(item.areaUnit, value => value.qn), ' ');
            const dvhc = dvhcDictionary.lookupByQn(dvhcName)[0];
            let dvhcId;
            if (dvhc) {
                dvhcId = dvhc._id || undefined;
            }
            if (action === 'update') {
                const promiseUpdate = update(oid, qn, nom, dvhcId, 'customize').exec();
                operationsDiaChiDicTodo.push(promiseUpdate);
                finalLocationIds.push(oid);
            } else if (action === 'upsert') {
                const promiseUpsert = upsert(qn, nom, dvhcId, 'customize', true);
                operationsDiaChiDicTodo.push(promiseUpsert);
                finalLocationIds.push(null);
            }
        }
    });
    return new Promise((resolve, reject) => {
        Promise.all(operationsDiaChiDicTodo)
            .then(locItems => {
                if (!isEmpty(locItems)) {
                    // Translator.instance.noticeSubDictChanged({ diachi: true });
                    commonUtils.notifyDicsChanged({ diachi: true });
                }
                /*
                 * mảng các objectId tương ứng với số LOCATION được insert/update vào db,
                 * mảng này được dùng để update ngược lại cho các item đang bị null trong
                 * mảng finalLocationIds
                 */
                const locIds = map(locItems, item => item._id);

                // cập nhật lại giá trị ObjectId cho những phần tử đang bị null trong finalLocationIds
                let counter = 0;
                each(finalLocationIds, (loc, idx) => {
                    if (loc === null) {
                        finalLocationIds[idx] = locIds[counter];
                        counter += 1;
                    }
                });
                resolve(finalLocationIds);
            })
            .catch(err => reject(err));
    });
};


/**
 * Tự động insert/update db địa chỉ nếu dữ liệu có thay đổi, hàm này dùng với các trường hợp địa chỉ cúng, 
 * an táng của chính tiến và gia tiên.
 * 
 * Cấu trúc của `diachiItems` phải tương đồng với cấu trúc dữ liệu trả về của hàm `translateAndress`, thực tế
 * cách mà hệ thống ghi nhận và dịch địa chỉ sẽ tuân theo các bước sau:
 * 1. client -> gửi plain text -> server
 * 2. server -> gọi hàm translateAddress -> gửi kết quả dịch cho client
 * 3. client hiển thị và để enduser review, chỉnh sửa kết quả (nếu cần) nhưng vẫn giữ nguyên cấu trúc dữ liệu -> gửi lại server
 * 4. server insert/update dữ liệu địa chỉ vào db -> thông báo kết quả cho client (nếu client muốn)
 *
 * Cấu trúc của dữ liệu client gửi lên cho server cần tối thiểu các thuộc tính như ví dụ sau:
 * ```
 * [
 *   {
 *     areaUnit: [
 *       { // trường hợp này user không chỉnh sửa
 *         qn: 'ngách',
 *         nom: '𬤴',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'secondary',
 *         modified: false
 *       },
 *       ...
 *     ],
 *     location: [
 *       { // trường hợp này kết quả dịch bị sai và user có sửa lại kết quả => update
 *         qn: '13',
 *         nom: '十三',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'master',
 *         modified: true // cờ đánh webclient đánh dấu để biết dữ liệu này đã bị enduser modified
 *       },
 *       { // trường hợp này không dịch được và sau khi review thì user có chỉnh sửa kết quả => insert
 *         qn: 'toa',
 *         nom: '莎',
 *         oid: null,
 *         modified: true
 *       },
 *       ...
 *     ],
 *   },
 * ]
 * ```
 * 
 * Hàm trả về một `Promise`, nếu thành công thì hàm `resolve` của Promise forward toàn bộ mảng __[ ObjectId ]__
 * tương ứng với mỗi phần tử của mảng tham số đầu vào `diachiItems`.
 * 
 * @param {*} diachiItems xem mô tả cấu trúc dữ liệu ở trên
 */
export function autoHandlingDiaChiChanged(diachiItems) {
    return new Promise((resolve, reject) => {
        if (!validateDiaChiItems(diachiItems)) {
            reject(new Error('yêu cầu dữ liệu input là một mảng và mỗi phần tử phải có mảng con "location", mảng con "areaUnit" có thể vắng mặt'));
        }

        /*
         * masterDictAu: từ điển lưu vết các item (thuộc danh sách diachiItems) cần bổ sung (insert/update)
         *               areaUnit vào từ điển DVHC
         * secondaryDictAu: mảng các element của areaUnit cần bổ sung (insert/update) vào từ điển Quốc ngữ - Nôm
         *                  1 âm tiết (ví dụ areaUnit "thành phố" sẽ có 2 element là "thành" và "phố")
         */
        const { masterDict: masterDictAu, secondaryDict: secondaryDictAu } = understandItemsModified(diachiItems, 'areaUnit');
        Logger.debug('>>> yêu cầu cập nhật từ điển đơn vị hành chính <<<');
        Logger.debug('AreaUnit masterDict', masterDictAu);
        Logger.debug('AreaUnit secondaryDict', secondaryDictAu);
        /**
         * Cùng khái niệm như trên nhưng áp dụng cho LOCATION (tên địa danh)
         */
        const { masterDict: masterDictLoc, secondaryDict: secondaryDictLoc } = understandItemsModified(diachiItems, 'location');
        Logger.debug('>>> yêu cầu cập nhật từ điển địa điểm <<<');
        Logger.debug('Location masterDict', masterDictLoc);
        Logger.debug('Location secondaryDict', secondaryDictLoc);

        handlingOperationOnSecondaryDict(secondaryDictAu, secondaryDictLoc);

        handlingOperationOnDvhcDict(masterDictAu).then(
            dvhcDictionary => {
                handlingOperationOnDiaChiDict(diachiItems, masterDictLoc, dvhcDictionary).then(
                    finalLocationIds => resolve(finalLocationIds),
                    err => reject(err)
                );
            },
            err => reject(err)
        );
    });
}


/**
 * Biến cấu trúc dữ liệu thành dạng có thể đọc hiểu (chỉ lấy thành phần quốc ngữ)
 * Ví dụ cấu trúc dữ liệu:
 * ```
 * [
 *   {
 *     areaUnit: [
 *       { // trường hợp này user không chỉnh sửa
 *         qn: 'ngách',
 *         nom: '𬤴',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'secondary',
 *         modified: false
 *       },
 *       ...
 *     ],
 *     location: [
 *       { // trường hợp này kết quả dịch bị sai và user có sửa lại kết quả => update
 *         qn: '13',
 *         nom: '十三',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'master',
 *         modified: true // cờ đánh webclient đánh dấu để biết dữ liệu này đã bị enduser modified
 *       },
 *       { // trường hợp này không dịch được và sau khi review thì user có chỉnh sửa kết quả => insert
 *         qn: 'toa',
 *         nom: '莎',
 *         oid: null,
 *         modified: true
 *       },
 *       ...
 *     ],
 *   },
 * ]
 * ```
 * 
 * Kết quả trả về sẽ làm một chuỗi string, ví dụ: "xã Gia Lâm, thành phố Hà nội"
 * 
 * @param {array} diachiItems 
 */
export function getReadableDiaChi(diachiItems) {
    // const text = [];
    // (diachiItems || []).forEach(element => {
    //     const { areaUnit, location } = element;
    //     const auText = (areaUnit || []).reduce((prefix, word) => `${prefix} ${word.qn || ''}`, '').trim();
    //     const locText = (location || []).reduce((prefix, word) => `${prefix} ${word.qn || ''}`, '').trim();
    //     text.push(` ${auText} ${locText}`);
    // });
    // return text.join(',').trimLeft();
    (diachiItems || []).map(({ dvhc, diaChi }) => `${dvhc || ''} ${diaChi || ''}`.trim()).join(',');
}

export const loadDiadiemByPage = async (page, size, conditions = {}) => {
    const { docs, total, pages } = await DiaChiModel.paginate(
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

export const loadDiadiemPopulateByPage = async (page, size) => {
    const { docs, total, pages } = await DiaChiModel.paginate(
        {
            active: true,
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
            populate: {
                path: 'dcType',
                select: {
                    qn: 1,
                    nom: 1,
                    latestModified: 1,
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

export default DiaChiModel;
