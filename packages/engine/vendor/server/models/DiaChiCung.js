/**
 * Bảng dữ liệu địa chỉ cúng (dùng trong lòng sớ), mỗi một địa chỉ cúng này liên kết với một khách hàng/hộ gia đình
 */
import pickBy from 'lodash/pickBy';
import compact from 'lodash/compact';
import isNaN from 'lodash/isNaN';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import {
    read as readHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh
} from './KhachHang';
import {
    // addNew as addToDiachiDic,
    // update as updateDiachiDic,
    autoHandlingDiaChiChanged,
    getReadableDiaChi,
} from './DiaChi';
// import {
//     addNew as addToDvhcDic,
//     update as updateDvhcDic,
//     loadDictDVHC
// } from './DonViHanhChinh';
// import {
//     addNew as addToSecondaryDic,
//     shortcutUpdate as updateSecondaryDic
// } from './NomDict';
import {
    ensureObjectId,
    ensureArrObjectIds,
    // understandItemsModified 
} from '../utils/model';
// import Dictionary from '../translator/dict';
import Translator from '../translator/general';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';
import DCItem from './DCItem';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');

const { Schema } = mongoose;

const diachiCungSchema = new Schema(
    {
        /**
         * địa chỉ trong lòng sớ, do yếu tố lịch sử tên tên DiaChiModel không phản ảnh chính xác ý nghĩa
         * thực ra DiaChiModel nên được hiểu như LocationModel trong đó location gồm 2 thành phần chính
         * - đơn vị hành chính
         * - tên địa danh
         */
        diachi: [{
            type: DCItem.schema,
            required: true,
            es_indexed: true,
            es_type: 'string',
            es_value: diaChi => (diaChi.dc),
        }],

        /**
         * hộ gia đình
         */
        hoGiaDinh: {
            type: Schema.Types.ObjectId,
            ref: 'KhachHang'
        },
        /**
         * Y nghệ
         */
        yNghe: {
            required: false,
            // type: Schema.Types.ObjectId,
            // ref: 'YNghe',
            type: String,
        },
        /**
         * địa chỉ này hiện tại có được active không, nếu không active trong một khoảng thời gian
         * thì địa chỉ sẽ bị xóa.
         */
        active: {
            type: Boolean,
            default: true
        }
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


// diachiCungSchema.plugin(explain);
// diachiCungSchema.plugin(NoDiacriticalMark, { fieldNames: ['diachiText'] });
useES(diachiCungSchema, {
    indexName: 'vlsDiaChiCung',
    typeName: 'diachicung',
    // noDiacriticFields: ['diachiText']
});

diachiCungSchema.index({
    latestModified: -1,
    active: -1,
});

diachiCungSchema.methods.buildDC = function buildDC() {
    return compact(this.diaChi).map((_diaChi) => _diaChi.dc).join(' ');
};

diachiCungSchema.methods.getFlip = function getFlip() {
    return compact(this.diaChi).map((_diaChi) => _diaChi.flipFlags);
};

/**
 * Dịch địa chỉ cúng từ Quốc ngữ sang Nôm, hàm trả về một `Promise`
 * 
 * @param {*} lang mặc định là `nom`
 */
diachiCungSchema.methods.translateAddress = async function translateAddress(lang = 'nom', isTranslateNumber = true) {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const dcc = this;
    const address = compact(dcc.diachi);

    // if (some(address, item => item instanceof mongoose.Types.ObjectId)) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy các thông tin địa chỉ cúng'));
    // }

    // chuyển sang mảng [[areaUnit, location], ...]
    // const translateDirectFromDB = []; // debug

    // const addressPairs = map(address, item => {
    //     const { qn, nom, dcType } = item; // tên địa danh
    //     const dvhcQn = dcType ? (dcType.qn || null) : null;
    //     const dvhcNom = dcType ? (dcType.nom || null) : null;
    //     translateDirectFromDB.push([dvhcNom, nom]);
    //     return [dvhcQn, qn];
    // });

    const addressPairs = address.map((item) => {
        const { dvhc, diaChi } = item;
        return [dvhc, diaChi];
    });

    // console.log('kết quả địa chỉ dịch trực tiếp từ DB', translateDirectFromDB);
    // console.log('addressPairs', addressPairs);

    // nếu hoạt động chính xác thì kết quả dịch bằng translator và dịch trực tiếp từ db phải giống nhau
    // tuy nhiên chúng ta sử dụng translator để đảm bảo cấu trúc dữ liệu trả về có chung format.
    const addressTranslate = await Translator.instance.translateAddress(addressPairs, lang);
    const result = addressTranslate.map((addressItem) => { //eslint-disable-line
        return {
            ...addressItem,
            location: addressItem.location.map((location) => {
                if (
                    isTranslateNumber && location && location.qn === location.nom &&
                    !isNaN(parseInt(location.qn, 10)) && // số nguyên
                    (location.qn || '').search(/[/\\.-]/) < 0 // không chứa các kí tự punctuation
                ) {
                    const locationTranslate = Translator.instance.translateDecimal(parseInt(location.qn, 10));
                    return {
                        qn: location.qn,
                        nom: locationTranslate.nom,
                        found: true,
                        dic: 'master',
                    };
                }
                return location;
            }),
        };
    });
    return result;
};

diachiCungSchema.methods.translateYNghe = function translateYNghe(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const dcc = this;
    const obj = dcc.yNghe && dcc.yNghe.toLowerCase();
    // if (obj instanceof mongoose.Types.ObjectId) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin y nghệ'));
    // } else if (obj) {
    //     return Promise.resolve(obj);
    // }
    // return Promise.reject(new Error(`không tìm thấy thông tin y nghệ của địa chỉ cúng ${dcc._id}`));
    return Translator.instance.translateWord(obj, 'ynghe', false);
};

const DiaChiCungModel = mongoose.model('DiaChiCung', diachiCungSchema);


/**
 * Thêm hoặc xóa địa chỉ cúng trong danh sách hộ gia đình
 * 
 * @param {*} dccId string | ObjectId của địa chỉ cúng
 * @param {*} familyId string | ObjectId
 * @param {boolean} add phân biệt 2 hành động _add_ hay _remove_ *dccId*
 */
const manipulateDiaChiCung = (dccId, familyId, add = true) => {
    const diachicungId = ensureObjectId(dccId);
    const hogiadinhId = ensureObjectId(familyId);
    return new Promise((resolve, reject) => {
        readHoGiaDinh(hogiadinhId).exec((err, family) => {
            if (!err) {
                if (!family) {
                    // FIXED: trường hợp tín chủ được tạo nhưng không thuộc về một hộ gia đình nào
                    // case này chỉ xẩy ra khi test/dev thực tế không thể xẩy ra trường hợp này
                    resolve();
                    return;
                }
                let diachicungIds = family.cacDiaChiCung;
                if (isNil(diachicungIds)) diachicungIds = [];
                let candidateDiachicungIds;
                if (add) {
                    // thêm địa chỉ cúng
                    candidateDiachicungIds = unionWith(diachicungIds, [diachicungId], (o1, o2) => o1.equals(o2));
                } else {
                    // xóa địa chỉ cúng
                    candidateDiachicungIds = filter(diachicungIds, (item) => !item.equals(diachicungId));
                }
                updateHoGiaDinh(hogiadinhId, { cacDiaChiCung: candidateDiachicungIds }).then(
                    hoGd => resolve(hoGd),
                    err => reject(err),
                );
            } else {
                reject(err);
            }
        });
    });
};


/**
 * Tạo mới một instance của DiaChiCung, hàm này không tạo mới record trong database
 * 
 * @param {array} diaChiIds array [string | ObjectId]
 * @param {array} flipFlags [boolean]
 * @param {*} yNgheId string | ObjectId
 * @param {*} familyId string | ObjectId
 * @param {string} diachiText địa chỉ cúng quốc ngữ (dùng để đánh index)
 * @param {boolean} active 
 */
export function create(diaChis, yNghe, familyId, active = true) {
    // const diachi = ensureArrObjectIds(diaChiIds);
    const hoGiaDinh = ensureObjectId(familyId);
    // const yNghe = ensureObjectId(yNgheId);
    return new DiaChiCungModel({
        diachi: diaChis, hoGiaDinh, yNghe, active
    });
}


/**
 * Tạo mới một record trong database DiaChiCung, hàm trả đồng thời cập nhật tham chiếu địa chỉ cúng
 * trong collection của KhachHang.
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {array} diaChiIds array [string | ObjectId]
 * @param {array} flipFlags [boolean]
 * @param {*} yNgheId string | ObjectId
 * @param {*} familyId string | ObjectId
 * @param {string} diachiText địa chỉ cúng quốc ngữ (dùng để đánh index)
 * @param {boolean} active
 */
export function addNew(diaChiIds, yNghe, familyId, active = true) {
    return new Promise((resolve, reject) => {
        create(diaChiIds, yNghe, familyId, active).save((err, diachicung) => {
            if (!err) {
                if (!isNil(familyId)) {
                    manipulateDiaChiCung(diachicung._id, familyId, true).then(
                        (hoGd) => resolve(diachicung), // eslint-disable-line
                        (err) => reject(err)
                    );
                    return;
                }
                resolve(diachicung);
            } else {
                // console.log('không thể tạo mới record địa chỉ cúng', err);
                reject(err);
            }
        });
    });
}

/**
 * Thêm nhiều địa chỉ cúng vào database, tham số `cacDiaChiCung` là một mảng mà mỗi phần tử 
 * có cấu trúc như sau
 * ```
 * {
 *   diaChiIds: [5add83d0de7e3f32e0f3e9f4, 5add83d0de7e3f32e0f3e9f5, ...], // mảng string hoặc mảng ObjectId
 *   flipFlags: [true, false, ...],
 *   yNgheId: '5add83d0de7e3f32e0f3e9fe', // string hoặc ObjectId
 *   familyId: '5add83d0de7e3f32e0f3e9f3', // string hoặc ObjectId
 *   diachiText: 'huyện Gia Lâm, thành phố Hà Nội',
 * }
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacDiaChiCung các địa chỉ cúng cần thêm vào database
 * @param {array} aggregationResult lưu kết quả các địa chỉ cúng được thêm
 */
export function addNewMany(cacDiaChiCung, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const dcc = cacDiaChiCung.shift();
        if (!dcc) {
            resolve(aggregationResult);
            return;
        }
        const {
            diaChiIds, familyId, yNgheId
        } = dcc;
        addNew(diaChiIds, yNgheId, familyId).then(
            diachicung => {
                aggregationResult.push(diachicung);
                addNewMany(cacDiaChiCung, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Cập nhật thông tin DiaChiCung, hàm này đồng thời cập nhật tham chiếu về địa chỉ cúng của collection KhachHang
 * 
 * Hảm trả về một `Promise`
 * 
 * @param {*} id 
 * @param {array} diaChiIds array [string | ObjectId]
 * @param {array} flipFlags [boolean]
 * @param {*} yNgheId string | ObjectId
 * @param {*} familyId string | ObjectId
 * @param {string} diachiText địa chỉ cúng quốc ngữ (dùng để đánh index)
 * @param {boolean} active
 */
export function update(
    id,
    diaChis = undefined,
    yNghe = undefined, familyId = undefined,
    active = undefined
) {
    // const diachi = ensureArrObjectIds(diaChiIds);
    const hoGiaDinh = ensureObjectId(familyId);
    // const yNghe = ensureObjectId(yNgheId);
    const docToUpdated = pickBy({
        diachi: diaChis, hoGiaDinh, yNghe, active
    }, (value) => !isUndefined(value));
    return new Promise((resolve, reject) => {
        DiaChiCungModel.findByIdAndUpdate(
            id, docToUpdated,
            {
                runValidators: true,
                new: false // trả về địa chỉ trước khi update
            },
            (err, diachicung) => {
                if (!err) {
                    if (hoGiaDinh !== undefined) {
                        const newFamilyId = hoGiaDinh;
                        const oldFamilyId = diachicung.hoGiaDinh;
                        const dccId = diachicung._id;
                        if (!newFamilyId.equals(oldFamilyId)) {
                            Promise.all([
                                manipulateDiaChiCung(dccId, newFamilyId, true),
                                manipulateDiaChiCung(dccId, oldFamilyId, false)
                            ]).then(
                                (values) => resolve(diachicung._id), // eslint-disable-line
                                (err) => reject(err)
                            );
                            return;
                        }
                    }
                    resolve(diachicung._id);
                } else {
                    reject(err);
                }
            }
        );
    });
}

/**
 * Thêm mới hoặc cập nhật địa chỉ có sẵn, hàm này nên được dùng để thay thế cho các hàm còn lại trong script
 * này.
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
 *     flip: false, // nếu true thì khi render lòng sớ theo thứ tự areaUnit rồi đến location
 *   },
 * ]
 * ```
 * 
 * Hàm trả về một `Promise` nếu thành công hàm resolve trả về ObjectId của document vừa được insert/update
 * 
 * @param {*} id string | ObjectId nếu muốn update, ngược lại truyền vào null | undefined để insert
 * @param {array} diachiItems cấu trúc dữ liệu như mô tả phía trên
 * @param {*} yNgheId string | ObjectId
 * @param {*} familyId string | ObjectId
 * @param {string} diachiText địa chỉ cúng quốc ngữ (dùng để đánh index)
 * @param {boolean} active 
 */
export function upsertDiaChi(
    id = undefined,
    diachiItems, yNghe = undefined, familyId = undefined, active = undefined
) {
    return new Promise((resolve, reject) => {
        // const addressText = diachiText || getReadableDiaChi(diachiItems);
        // const flipFlags = diachiItems.map(item => !!item.flip);
        if (isNil(id)) {
            // insert mới record địa chỉ cúng
            addNew(diachiItems, yNghe, familyId, active).then(
                dcc => resolve(dcc._id),
                err => reject(err)
            );
        } else {
            // update record địa chỉ cúng
            update(id, diachiItems, yNghe, familyId, active).then(
                dccId => resolve(dccId),
                err => reject(err)
            );
        }
        // autoHandlingDiaChiChanged(diachiItems).then(diachiOids => {
        // }).catch(err => reject(err));
    });
}

/**
 * Upsert nhiều địa chỉ cúng một lúc, tham số `cacDiaChiCung` truyền vào là một mảng mà mỗi phần tử
 * tuân theo format như sau
 * ```
 * {
 *   id: ..., // xem chi tiết hàm upsertDiaChi 
 *   diaChiItems: ..., // xem chi tiết hàm upsertDiaChi
 *   yNgheId: ...., // xem chi tiết hàm upsertDiaChi
 *   familyId: ..., // xem chi tiết hàm upsertDiaChi
 *   diachiText: ..., // địa chỉ cúng quốc ngữ (dùng để đánh index)
 *   active: ... // xem chi tiết hàm upsertDiaChi
 * }
 * ```
 * Hàm trả về một `Promise`
 * 
 * @param {array} cacDiaChiCung các địa chỉ cúng cần upsert
 * @param {array} aggregationResult lưu kết quả các địa chỉ cúng được upsert
 */
export function upsertDiaChiMany(cacDiaChiCung, aggregationResult = []) {
    return new Promise((resolve, reject) => {
        const dccData = cacDiaChiCung.shift();
        if (!dccData) {
            resolve(aggregationResult);
            return;
        }
        const {
            id, diaChiItems, yNgheId, familyId, active
        } = dccData;
        upsertDiaChi(id, diaChiItems, yNgheId, familyId, active).then(
            dccId => {
                aggregationResult.push(dccId);
                upsertDiaChiMany(cacDiaChiCung, aggregationResult).then(
                    aggregationResult => resolve(aggregationResult),
                    err => reject(err),
                );
            },
            err => reject(err),
        );
    });
}

/**
 * Trả về tất cả DiaChiCung trong database
 */
export function readAll() {
    return DiaChiCungModel.find({});
}


/**
 * Lấy thông tin DiaChiCung, trả về Query object
 * 
 * @param {*} id string | ObjectId
 */
export function read(id) {
    return DiaChiCungModel.findById(id);
}


/**
 * Xóa DiaChiCung khỏi database, trả về Query object
 * 
 * @param {*} id string | Object
 */
export function remove(id) {
    return DiaChiCungModel.findByIdAndRemove(id);
}

/**
 * Đọc thông tin của địa chỉ cúng, hàm sử dụng tính năng populate nên kết quả trả về sẽ như ví dụ sau
 * ```
 * { 
 *   diachi:
 *     [ 
 *       { 
 *         _id: 5acb707bd7b5064284d2af12,
 *         qn: 'thạch kiệt',
 *         nom: '石杰',
 *         dcType:
 *           { 
 *             _id: 5acb7022d7b5064284d29ade,
 *             qn: 'phường',
 *             nom: '坊' 
 *            } 
 *        },
 *        { 
 *          _id: 5acb7022d7b5064284d29ae2,
 *          qn: '1',
 *          nom: '一',
 *          dcType:
 *            {
 *              _id: 5acb7022d7b5064284d29adb,
 *              qn: 'quận',
 *              nom: '郡' 
 *            } 
 *         },
 *         { 
 *           _id: 5acb7071d7b5064284d2ac9c,
 *           qn: 'sóc trăng',
 *           nom: '朔斏',
 *           dcType:
 *             { 
 *               _id: 5acb7022d7b5064284d29ada,
 *               qn: 'thành phố',
 *               nom: '城鋪' 
 *             } 
 *          },
 *          { 
 *            _id: 5acb70a3d7b5064284d2b85b,
 *            qn: 'đắk lắk',
 *            nom: '多乐',
 *            dcType:
 *              { 
 *                _id: 5acb7021d7b5064284d29ad9,
 *                qn: 'tỉnh',
 *                nom: '省' 
 *              } 
 *           } 
 *        ],
 *   _id: 5ad77c8919aece35f0016c4c,
 *   hoGiaDinh: null,
 *   latestModified: 2018-04-18T17:39:27.613Z
 * }
 * ```
 * @param {*} id string | ObjectId
 */
export function readDccHasPopulation(id) {
    return read(id)
        // .populate({
        //     path: 'diachi',
        //     select: {
        //         __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
        //     },
        //     populate: {
        //         path: 'dcType',
        //         select: {
        //             __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
        //         }
        //     }
        // })
        // .populate({
        //     path: 'yNghe',
        //     select: {
        //         qn: 1, nom: 1, _id: 1,
        //     }
        // })
        .select({
            createdAt: 0,
            __v: 0,
            active: 0
        });
}

export function getTopRecentAddress(n) {
    let top = 100;
    try {
        top = Number.parseInt(n, 10);
    } catch (error) { }
    if (top < 1) top = 100;
    return DiaChiCungModel.find({ active: true }).sort({ latestModified: -1 }).select({ diachi: 1 }).limit(top);
}

DiaChiCungModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', DiaChiCungModel.collection.name, error);
    }
});

export default DiaChiCungModel;
