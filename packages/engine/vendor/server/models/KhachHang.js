/**
 * Bảng dữ liệu khách hàng
 */
// import _ from 'lodash';
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import isNumber from 'lodash/isNumber';
import each from 'lodash/each';
import differenceWith from 'lodash/differenceWith';
import unionWith from 'lodash/unionWith';
import intersectionWith from 'lodash/intersectionWith';
import { isValidNumber } from 'libphonenumber-js';
import TienMa from './TienMa';
import BoKinh from './BoKinh';
import TinChu, { readWithXHGT as readTinchuWithXHGT } from './TinChu';
import { addCustomerToGroup, removeCustomeOfGroup } from './NhomKhachHang';
import { ensureArrObjectIds, ensureObjectId } from '../utils/model';
import Translator from '../translator/general';
// import NoDiacriticalMark from '../plugins/db/khong_dau';
import useES from '../plugins/es/vlses';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');
const explain = require('mongoose-explain');
const paginate = require('../plugins/db/paginate');

const { Schema } = mongoose;


const customerSchema = new Schema(
    {
        /**
         * số điện thoại liên hệ của khách hàng
         */
        cellphone: {
            type: String,
            validate: {
                validator: (phoneNumber) => isValidNumber(phoneNumber, 'VN'),
                message: '{VALUE} không phải là số điện thoại hợp lệ'
            },
            es_indexed: true,
        },

        /**
         * địa chỉ giao dịch, phục vụ cho CSKH sau này
         */
        address: {
            type: String,
            es_indexed: true,
        },

        /**
         * họ cúng, một số sớ cần thông tin họ cúng
         */
        hoCung: {
            type: String
        },

        /**
         * số tiền lễ
         */
        soTienLe: {
            type: {},
            default: { total: 0, unit: 'VND' },
            validate: {
                validator: (tienLe) => {
                    const { total } = tienLe;
                    return isNumber(total) && total >= 0;
                },
                message: 'Số tiền lễ không đúng quy cách, mẫu chuẩn {total: 10000, unit: "VND"}, thực tế nhận {VALUE}'
            }
        },

        /**
         * ghi chú
         */
        notes: {
            type: String,
            es_indexed: true,
        },

        /**
         * ngày đăng kí cúng (ÂL), có thể nhập free style
         * ví dụ: 11:30 10/3/2018AL nghĩa là 11:30 sáng ngày 10/3/2018 âm lịch
         * hoặc cũng có thể chỉ nhập ngày
         * ví dụ: 10/3
         */
        ngayDangKiCung: {
            type: String,
            es_indexed: true,
        },

        /**
         * tiến mã chung
         */
        tienMaChung: [TienMa.schema],

        /**
         * kinh chung
         */
        kinhChung: [BoKinh.schema],

        /** lời cầu của gia đình */
        loiCau: {
            type: String,
        },

        /**
         * các nhóm của khách hàng, nếu khách hàng không thuộc nhóm nào thì giá trị này phải là falsy
         */
        groups: [{
            type: Schema.Types.ObjectId,
            ref: 'NhomKhachHang'
        }],

        /**
         * gia quyến
         */
        giaQuyen: [{
            type: Schema.Types.ObjectId,
            ref: 'TinChu'
        }],

        /**
         * các địa chỉ cúng (dùng trong lòng sớ) của hộ gia đình này
         */
        cacDiaChiCung: [{
            type: Schema.Types.ObjectId,
            ref: 'DiaChiCung'
        }],

        /**
         * Các thông tin về Cúng của hộ gia đình này
         */
        cacThongtinCung: [{
            type: Schema.Types.ObjectId,
            ref: 'ThongtinCung'
        }],

        /**
         * Các chính tiến của hộ gia đình này
         */
        cacChinhTien: [{
            type: Schema.Types.ObjectId,
            ref: 'ChinhTien'
        }],

        /**
         * Các gia tiên của hộ gia đình này
         */
        cacGiaTien: [{
            type: Schema.Types.ObjectId,
            ref: 'GiaTien'
        }],

        /**
         * hộ gia đình/khách hàng này hiện có active không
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

// customerSchema.plugin(explain);
customerSchema.plugin(paginate);
// customerSchema.plugin(NoDiacriticalMark, { fieldNames: ['address'] });
useES(customerSchema, {
    indexName: 'vlsKhachHang',
    typeName: 'khachhang',
    noDiacriticFields: ['address']
});

customerSchema.index({
    active: -1,
    latestModified: -1,
});

/**
 * Xác định chủ hộ trong danh sách các tín chủ của hộ gia đình.
 * Hàm trả về một `Promise`
 */
customerSchema.methods.headOfHouse = function headOfHouse() {
    return this.populate({
        path: 'giaQuyen',
        match: {
            active: true,
            hoh: true,
        },
        select: {
            _id: 1, properName: 1, dob: 1
        },
        options: {
            sort: {
                latestModified: -1,
            }
        }
    }).execPopulate().then(customer => customer.giaQuyen[0]);
};


/**
 * Dịch họ cúng (nếu có) sang chữ Nôm, nếu không có họ cúng thì trả về undefined
 *
 * Hàm trả về một `Promise`
 *
 * @param {string} lang
 */
customerSchema.methods.translateHoCung = function translateHoCung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const customer = this;
    const { hoCung } = customer;
    if (hoCung) {
        return Translator.instance.translateWord(hoCung.toLowerCase(), 'hoten.họ', false, lang);
    }
    return Promise.resolve(null); // không có thông tin họ cúng
};


/**
 * Dịch các tiến mã sang Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 * [
 *   {
 *     amount: { hanviet: 'tam bách bát thập lục', nom: '三百八十六', name: 386 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121b8, qn: 'quần', nom: '裙' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' }
 *   },
 *   {
 *     amount: { hanviet: 'tam bách bát thập ngũ', nom: '三百八十五', name: 385 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121ad, qn: 'hương lão', nom: '鄉老' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' }
 *   },
 *   {
 *     amount: { hanviet: 'ngũ thập tứ', nom: '五十四', name: 54 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121d5, qn: 'airblade', nom: '㓠逾' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b5b, qn: 'đầu', nom: '頭' }
 *   },
 *   {
 *     amount: { hanviet: 'bát bách lục thập nhị', nom: '八百六十二', name: 862 },
 *     tenMa: { _id: 5adcdbb76df5be22b4e121c9, qn: 'xóm', nom: '店' },
 *     donviMa: { _id: 5adcd8d58b49331570cc5b58, qn: 'khẩu', nom: '口' }
 *   }
 * ]
 * ```
 * @param {string} lang
 */
customerSchema.methods.translateTienMaChung = function translateTienMaChung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const customer = this;
    const { tienMaChung } = customer;

    if (tienMaChung) {
        const amountPromises = map(tienMaChung, item => {
            const { amount } = item;
            const decimalObj = Translator.instance.translateDecimal(amount); // object hoặc null
            if (decimalObj) decimalObj.name = amount; // lưu vết của amount vào kết quả dịch để dùng cho tiện
            return Promise.resolve(decimalObj);
        });
        return new Promise((resolve, reject) => {
            Promise.all(amountPromises).then(
                amountsTranslation => {
                    const tienMaChungTranslation = map(tienMaChung, (item, idx) => {
                        let amountObj = amountsTranslation[idx];
                        if (isNil(amountObj)) {
                            const { amount } = item;
                            amountObj = {
                                name: amount,
                            };
                        }
                        const tienMaObject = item.toObject();
                        tienMaObject.amount = amountObj;
                        return tienMaObject;
                    });
                    resolve(tienMaChungTranslation);
                },
                err => reject(err)
            );
        });
    }
    // return Promise.reject(new Error('không thể dịch tiến mã chung do không có dữ liệu'));
    return Promise.resolve(null); // không có thông tin tiến mã
};

/**
 * Dịch kinh trì tụng sang chữ Nôm, hàm trả về `Promise`, thành công dữ liệu trả về có dạng
 * ```
 * [
 *   {
 *     amount: { hanviet: 'tam bách cửu', nom: '三百九', name: 309 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6471, qn: 'lương hoàng', nom: '梁黃經' }
 *   },
 *   {
 *     amount: { hanviet: 'cửu bách lục thập tứ', nom: '九百六十四', name: 964 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' }
 *   },
 *   {
 *     amount: { hanviet: 'nhất bách tứ thập bát', nom: '一百四十八', name: 148 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' }
 *   },
 *   {
 *     amount: { hanviet: 'tứ thập bát', nom: '四十八', name: 48 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6470, qn: 'thủy sám', nom: '水懺經' }
 *   },
 *   {
 *     amount: { hanviet: 'lục bách cửu thập cửu', nom: '六百九十九', name: 699 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6474, qn: 'báo ân', nom: '報恩經' }
 *   },
 *   {
 *     amount: { hanviet: 'nhất bách bát thập thất', nom: '一百八十七', name: 187 },
 *     kinhTriTung: { _id: 5adcd9862de07837a08e6471, qn: 'lương hoàng', nom: '梁黃經' }
 *   }
 * ]
 * ```
 * @param {string} lang
 */
customerSchema.methods.translateKinhChung = function translateKinhChung(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const customer = this;
    const { kinhChung } = customer;

    if (kinhChung) {
        const amountPromises = map(kinhChung, item => {
            const { amount } = item;
            const decimalObj = Translator.instance.translateDecimal(amount); // object hoặc null
            if (decimalObj) decimalObj.name = amount; // lưu vết của amount vào kết quả dịch để dùng cho tiện
            return Promise.resolve(decimalObj);
        });
        return new Promise((resolve, reject) => {
            Promise.all(amountPromises).then(
                amountsTranslation => {
                    const kinhChungTranslation = map(kinhChung, (item, idx) => {
                        let amountObj = amountsTranslation[idx];
                        if (isNil(amountObj)) {
                            const { amount } = item;
                            amountObj = {
                                name: amount,
                            };
                        }
                        const kinhTriTungObject = item.toObject();
                        kinhTriTungObject.amount = amountObj;
                        return kinhTriTungObject;
                    });
                    resolve(kinhChungTranslation);
                },
                err => reject(err)
            );
        });
    }
    // return Promise.reject(new Error('không thể dịch kinh chung do không có dữ liệu'));
    return Promise.resolve(null); // không có thông tin kinh trì tụng
};


/**
 * Dịch lời cầu của tín chủ sang chữ Nôm, hàm trả về `Promise`
 *
 * Thành công trả về dữ liệu như mô trả phía dưới, ngược lại lỗi trả về trong hàm Promise.reject
 * ```
 * [
 *   [ 'lời', '𦝎', true ],
 *   [ 'cầu', '爭', true ]
 * ]
 * ```
 *
 * @param {*} lang
 */
customerSchema.methods.translateLoiCau = function translateLoiCau(lang = 'nom') {
    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const customer = this;
    if (customer.loiCau) {
        return Translator.instance.translateText(customer.loiCau);
    }
    // return Promise.reject(new Error(`không tìm thấy lời cầu của gia đình ${customer._id}`));
    return Promise.resolve(null); // không có thông tin lời cầu
};


const KhachHangModel = mongoose.model('KhachHang', customerSchema);


/**
 * Tạo mới một instance của KhachHang (aka hộ gia đình), hàm này không tạo mới record trong database
 *
 * @param {string} cellphone số điện thoại liên hệ
 * @param {string} address địa chỉ giao dịch
 * @param {string} notes ghi chú
 * @param {string} loiCau lời cầu của hộ gia đình
 */
export function create(cellphone, address, notes, loiCau) {
    return new KhachHangModel({
        cellphone, address, notes, loiCau
    });
}

/**
 * Tạo mới một record KhachHang trong database, hàm này trả về Promise
 *
 * @param {string} cellphone số điện thoại liên hệ
 * @param {string} address địa chỉ giao dịch
 * @param {string} notes ghi chú
 * @param {string} loiCau lời cầu của hộ gia đình
 */
export function addNew(cellphone, address, notes, loiCau) {
    // hàm save của Mongoose trả về Promise
    return create(cellphone, address, notes, loiCau).save();
}


/**
 * Cập nhật dữ liệu hộ gia đình, những tham số có giá trị `undefined` sẽ bị bỏ qua, nghĩa là
 * các properties cũ (tương ứng với tham số truyền vào) của record vẫn giữ nguyên như cũ.
 *
 * Hàm trả về một `Promise`
 *
 * **LƯU Ý: hàm này chỉ nên dùng để cập nhật các thông tin về khách hàng ngoại trừ thông tin về**
 * - `groups` các nhóm khách hàng - dùng hàm _addToGroups_, _removeFromGroups_ để thêm/bớt khách hàng ở các nhóm
 * - `giaQuyen` các tín chủ thành viên của hộ gia đình - hãy dùng hàm _update/shortcutUpdate_ của class TinChu để đảm bảo dữ liệu consistency
 * - `cacDiaChiCung` các địa chỉ cúng - hãy dùng hàm _update_ của class DiaChiCung để đảm bảo toàn vẹn dữ liệu
 * - `cacThongTinCung` các thông tin cúng
 * - `cacChinhTien` các chính tiến
 * - `cacGiaTien` các gia tiên
 *
 * _CHÚ Ý KHÔNG CẬP NHẬT trực tiếp các trường thông tin đã liệt ở trên, nếu thực sự cần thiết
 * cập nhật các thông tin được khuyến cáo ở trên hãy gọi các hàm cập nhật ở từng class tương ứng_
 * nếu không sẽ xẩy ra vấn đề không đồng nhất dữ liệu (data inconsistence) giữa bảng _KhachHang_
 * với một trong các bảng _NhomKhachHang_, _TinChu_, _DiaChiCung_, _ThongTinCung_, _ChinhTien_,
 * _GiaTien_
 *
 * @param {*} id string | ObjectId
 * @param {string} cellphone
 * @param {string} address
 * @param {string} notes
 * @param {string} hoCung
 * @param {*} soTienLe object {total, unit}, ví dụ _{total: 1000, unit: "VND"}_
 * @param {string} ngayDangKiCung
 * @param {*} tienMaChung
 * @param {*} kinhChung
 * @param {*} groups array [string | ObjectId]
 * @param {*} giaQuyen array [string | ObjectId]
 * @param {*} cacDiaChiCung array [string | ObjectId]
 * @param {*} cacThongtinCung array [string | ObjectId]
 * @param {*} cacChinhTien array [string | ObjectId]
 * @param {*} cacGiaTien array [string | ObjectId]
 * @param {boolean} active
 * @param {string} loiCau
 */
export function update(
    id, cellphone = undefined, address = undefined, notes = undefined, hoCung = undefined,
    soTienLe = undefined, ngayDangKiCung = undefined, tienMaChung = undefined,
    kinhChung = undefined, groups = undefined, giaQuyen = undefined,
    cacDiaChiCung = undefined, cacThongtinCung = undefined, cacChinhTien = undefined,
    cacGiaTien = undefined, active = undefined, loiCau = undefined
) {
    const groupIds = ensureArrObjectIds(groups);
    const giaQuyenIds = ensureArrObjectIds(giaQuyen);
    const diachiCungIds = ensureArrObjectIds(cacDiaChiCung);
    const thongtinCungIds = ensureArrObjectIds(cacThongtinCung);
    const chinhtienIds = ensureArrObjectIds(cacChinhTien);
    const giatienIds = ensureArrObjectIds(cacGiaTien);

    const docToUpdated = pickBy({
        cellphone,
        address,
        notes,
        hoCung,
        soTienLe,
        ngayDangKiCung,
        tienMaChung,
        kinhChung,
        groups: groupIds,
        giaQuyen: giaQuyenIds,
        cacDiaChiCung: diachiCungIds,
        cacThongtinCung: thongtinCungIds,
        cacChinhTien: chinhtienIds,
        cacGiaTien: giatienIds,
        active,
        loiCau,
    }, (value) => !isUndefined(value));

    return new Promise((resolve, reject) => {
        KhachHangModel.findByIdAndUpdate(id, docToUpdated, {
            runValidators: true,
            new: true // trả về document sau khi updated
        }, (err, customer) => {
            // cập nhật lại flag chủ hộ (hoh) cho các tín chủ thuộc hộ gia đình này, nếu có nhiều
            // tín chủ được đánh dấu là chủ hộ thì chọn tín chủ có latestModified lớn nhất để cập nhật
            if (!err) {
                const { giaQuyen } = customer;
                if (giaQuyen && !isEmpty(giaQuyen)) {
                    KhachHangModel.findById(customer._id)
                        .populate({
                            path: 'giaQuyen',
                            match: { active: true },
                            select: { hoh: 1, _id: 1 },
                            options: {
                                sort: {
                                    hoh: -1,
                                    printable: -1,
                                    latestModified: -1
                                }
                            },
                        })
                        .exec((err, customerHohPopulation) => {
                            if (err) {
                                reject(err);
                                return;
                            }
                            const cacTinchu = customerHohPopulation.giaQuyen;
                            const promises = [
                                // phần tử đầu tiên là tín chủ có latestModified lớn nhất nên sẽ được ưu tiên làm chủ hộ
                                TinChu.findByIdAndUpdate(cacTinchu[0]._id, { hoh: true }).exec()
                            ];
                            for (let i = 1; i < cacTinchu.length; i++) {
                                promises.push(TinChu.findByIdAndUpdate(cacTinchu[i]._id, { hoh: false }).exec());
                            }
                            Promise.all(promises).then(
                                values => resolve(customer), // eslint-disable-line
                                err => reject(err)
                            );
                        });
                }
                resolve(customer);
            } else {
                reject(err);
            }
        });
    });
}


/**
 * Dạng short-cut của hàm #update, xem class KhachHang để tham khảo các *property* cần truyền
 *
 * Hàm trả về một `Promise`
 *
 * __LƯU Ý hàm này chỉ nên dùng để cập nhật các thông tin về khách hàng ngoại trừ thông tin về__
 * - `groups` nhóm khách hàng - dùng hàm _addToGroups_, _removeFromGroups_ để thêm/bớt khách hàng ở các nhóm
 * - `giaQuyen` các tín chủ thành viên của hộ gia đình - hãy dùng hàm _update/shortcutUpdate_ của class TinChu để đảm bảo dữ liệu consistency
 * - `cacDiaChiCung` các địa chủ cúng - hãy dùng hàm _update_ của class DiaChiCung để đảm bảo toàn vẹn dữ liệu
 * - `cacThongTinCung` các thông tin cúng
 * - `cacChinhTien` các chính tiến
 * - `cacGiaTien` các gia tiên
 *
 * @param {*} id string | ObjectId
 * @param {object} properties chứa các property cần cập nhật, ví dụ _{cellphone: '0920987654', notes: 'khách sộp'}_
 */
export function shortcutUpdate(id, properties = {}) {
    const defaultProperties = {
        cellphone: undefined,
        address: undefined,
        notes: undefined,
        hoCung: undefined,
        soTienLe: undefined,
        ngayDangKiCung: undefined,
        tienMaChung: undefined,
        kinhChung: undefined,
        groups: undefined,
        giaQuyen: undefined,
        cacDiaChiCung: undefined,
        cacThongtinCung: undefined,
        cacChinhTien: undefined,
        cacGiaTien: undefined,
        active: undefined,
        loiCau: undefined,
    };
    const {
        cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung, groups,
        giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien, active, loiCau,
    } = { ...defaultProperties, ...properties };

    return update(
        id, cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung, groups,
        giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien, active, loiCau,
    );
}


/**
 * Lấy toàn bộ dữ liệu khách hàng/hộ gia đình có trong database, hàm trả về đối tượng Query
 */
export function readAll() {
    return KhachHangModel.find({});
}


/**
 * Lấy dữ liệu của khách hàng/hộ gia đình có id tương ứng, hàm trả về Query object
 *
 * @param {*} id là string | number | objectid
 */
export function read(id) {
    return KhachHangModel.findById(id);
}


/**
 * Xóa khách hàng/hộ gia đình khỏi database, hàm trả về đối tượng Query
 *
 * @param {*} id là string | number | objectid
 */
export function remove(id) {
    return KhachHangModel.findByIdAndRemove(id);
}


export function getOldestCustomerId() {
    return KhachHangModel.findOne({ active: true }, { _id: 1 }).sort({ createdAt: 1 }).lean().exec();
}


export function getLatestCustomer() {
    return KhachHangModel.findOne({ active: true }).sort({ createdAt: -1 }).lean().exec();
}


export function readKhHasPopulation(id) {
    return read(id)
        .populate({
            path: 'groups',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1, name: 1,
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'giaQuyen',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1, properName: 1,
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'cacDiaChiCung',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'cacThongtinCung',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'cacChinhTien',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1, properName: 1,
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'cacGiaTien',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1, properName: 1,
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .populate({
            path: 'tienMaChung.tenMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'tienMaChung.donviMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'kinhChung.kinhTriTung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .select({
            active: 0, __v: 0, createdAt: 0,
        })
        .where({
            active: true
        })
        .sort({
            latestModified: -1
        });
}


/**
 * Thêm khách hàng vào các nhóm, hàm đồng thời edit danh sách tham chiếu khách hàng ở bảng _NhomKhachHang_
 * để đảm bảo dữ liệu consistence. Hàm tự tối ưu để thực hiện số lượng query db hiệu quả nhất.
 *
 * Dùng hàm này khi thêm khách hàng vào các nhóm theo yêu cầu
 *
 * Hàm trả về một `Promise`, nếu thành công hàm resolve([groupId]) thực sự có customerId được thêm, ngược lại
 * hàm reject(err) kèm lỗi tương ứng.
 *
 * @param {*} customerId string | ObjectId của khách hàng
 * @param {*} groupIds array [string | ObjectId] list các id của nhóm khách hàng
 */
export async function addToGroups(customerId, ...groupIds) {
    const gIds = ensureArrObjectIds(groupIds);

    if (!isNil(customerId) && gIds && !isEmpty(gIds)) {
        const khachhang = await read(customerId).exec();

        let { groups } = khachhang; // các nhóm mà khách hàng đang thuộc về
        if (isNil(groups)) groups = [];

        // thực sự có những nhóm khách hàng nào được thêm
        const groupAdds = differenceWith(gIds, groups, (o1, o2) => o1.equals(o2));

        if (isEmpty(groupAdds)) {
            // thực sự chẳng có khách hàng nào cần thêm,
            // resolve mảng rỗng các groupId mà customer này được add
            return groupAdds;
        }

        // thêm các nhóm mới vào danh sách nhóm hiện có của customer
        const mergeGroups = unionWith(groups, gIds, (o1, o2) => o1.equals(o2));

        // cập nhật vào database KhachHang nhóm khách hàng mới thêm
        await shortcutUpdate(customerId, { groups: mergeGroups });

        const promises = [];
        each(groupAdds, gId => promises.push(addCustomerToGroup(customerId, gId)));

        await Promise.all(promises);

        return groupAdds;
    } else {
        throw new Error(`Không thể thêm khách hàng ${customerId} vào các nhóm ${groupIds}`);
    }
}


/**
 * Xóa khách hàng khỏi các nhóm, hàm đồng thời edit danh sách tham chiếu khách hàng ở bảng _NhomKhachHang_
 * để đảm bảo dữ liệu consistence. Hàm tự tối ưu để thực hiện số lượng query db hiệu quả nhất.
 *
 * Dùng hàm này khi xóa khách hàng khỏi các nhóm theo yêu cầu
 *
 * Hàm trả về một `Promise`, nếu thành công hàm resolve([groupId]) thực sự có customerId được xóa, ngược lại
 * hàm reject(err) kèm lỗi tương ứng.
 *
 * @param {*} customerId string | ObjectId của khách hàng cần xóa
 * @param {*} groupIds array [string | ObjectId] các nhóm khách hàng cần xóa _customerId_
 */
export async function removeFromGroups(customerId, ...groupIds) {
    // các nhóm cần xóa
    const gIds = ensureArrObjectIds(groupIds);

    if (!isNil(customerId) && gIds && !isEmpty(gIds)) {
        const khachhang = await read(customerId).exec();

        let { groups } = khachhang; // các nhóm mà khách hàng đang tham gia
        if (isNil(groups)) groups = [];

        // thực sự có những nhóm khách hàng nào được xóa
        const groupDels = intersectionWith(gIds, groups, (o1, o2) => o1.equals(o2));

        if (isEmpty(groupDels)) {
            // thực sự chẳng có khách hàng nào cần xóa
            // resolve mảng rỗng các groupId mà customerId bị loại ra
            return groupDels;
        }

        // xóa các nhóm theo yêu cầu xóa
        const mergeGroups = differenceWith(groups, groupDels, (o1, o2) => o1.equals(o2));

        // cập nhật vào database KhachHang nhóm khách hàng đã xóa
        await shortcutUpdate(customerId, { groups: mergeGroups });

        const promises = [];
        each(groupDels, gId => promises.push(removeCustomeOfGroup(customerId, gId)));

        await Promise.all(promises);

        return groupDels;
    } else {
        throw new Error(`không thể bỏ khách hàng ${customerId} ra khỏi các nhóm ${groupIds}`);
    }
}

/**
 * Xóa trống các nhóm của hộ gia đình
 * @param {*} customerId String hoặc Object Id
 */
export function clearNhomKH(customerId) {
    return KhachHangModel.findByIdAndUpdate(
        customerId,
        { groups: undefined },
    );
}

/**
 * Thêm thông tin cung, sao, vận mệnh vào mỗi thành viên hộ gia đình
 * @param {array} customers
 */
export const addCSVToCustomer = async (customers) => {
    const tinChuPromises = [];
    each(customers, customer => {
        const gq = customer.giaQuyen;
        each(gq || [], tinchu => {
            tinChuPromises.push(readTinchuWithXHGT(tinchu._id).exec());
        });
    });
    const cacTinChu = await Promise.all(tinChuPromises);
    const tcLookupTable = {};
    for (let i = 0; i < cacTinChu.length; i++) {
        const tc = cacTinChu[i];
        tcLookupTable[tc._id] = tc;
    }
    // update kết quả sao, cung, hạn cho mỗi tín chủ
    const promiseFinish = [];
    for (let i = 0; i < customers.length; i++) {
        const gq = customers[i].giaQuyen;
        // Logger.debug('gq', gq);
        const promiseUpdateSaoHanCung = map(gq || [], async (tc, idx) => {
            // const sao = await tcLookupTable[tc._id].sao();
            // const vanHan = await tcLookupTable[tc._id].vanHan();
            // const cungMenh = await tcLookupTable[tc._id].cungMenh();
            const [sao, vanHan, cungMenh] = await Promise.all([
                tcLookupTable[tc._id].sao().catch(() => undefined),
                tcLookupTable[tc._id].vanHan().catch(() => undefined),
                tcLookupTable[tc._id].cungMenh().catch(() => undefined),
            ]);
            gq[idx].sao = sao;
            gq[idx].vanHan = vanHan;
            gq[idx].cungMenh = cungMenh;
        });
        promiseFinish.push(...promiseUpdateSaoHanCung);
    }
    await Promise.all(promiseFinish);
    return customers;
};

export const loadCustomersByPage = async (page, size, active = true, groupId = null, conditions = {}) => {
    const newConditions = { active, ...conditions };
    if (groupId) conditions.groups = { $in: [groupId] }
    const { docs, total, pages } = await KhachHangModel.paginate(
        newConditions,
        {
            select: {
                cellphone: 1, address: 1, notes: 1, ngayDangKiCung: 1, giaQuyen: 1, latestModified: 1
            },
            sort: { createdAt: -1 },
            // hint: { latestModified: -1 },
            lean: true,
            page: page + 1, // page tính từ 1
            limit: size,
            populate: [
                {
                    path: 'giaQuyen',
                    match: { active: true },
                    select: {
                        _id: 1, latestModified: 1, properName: 1, dob: 1, hoh: 1
                    },
                    // options: {
                    //     sort: {
                    //         latestModified: -1,
                    //     }
                    // }
                },
                {
                    path: 'cacDiaChiCung',
                    match: { active: true },
                    select: { diachi: 1 },
                    options: {
                        sort: {
                            createdAt: 1
                        },
                        limit: 1
                    }
                }
            ]
        }
    );
    return {
        docs: await addCSVToCustomer(docs), // mảng các document
        total, // tổng số document sẵn có
        pages // tổng số pages sẵn có tương ứng với pagesize
    };
};

export const readCustomerHasTienMaKinh = async (hoGiaDinhId) => {
    const hoGiaDinh = await read(hoGiaDinhId)
        .populate({
            path: 'tienMaChung.tenMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'tienMaChung.donviMa',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .populate({
            path: 'kinhChung.kinhTriTung',
            select: {
                __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
            }
        })
        .exec();
    const {
        giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien
    } = hoGiaDinh;
    const [headOfHouse, hoCung, tienMaChung, kinhChung, loiCau] = await Promise.all([
        hoGiaDinh.headOfHouse(), // trả vè _id và properName
        hoGiaDinh.translateHoCung().catch(() => null),
        hoGiaDinh.translateTienMaChung().catch(() => null),
        hoGiaDinh.translateKinhChung().catch(() => null),
        hoGiaDinh.translateLoiCau().catch(() => null),
    ]);
    return {
        giaQuyen,
        cacDiaChiCung,
        cacThongtinCung,
        cacChinhTien,
        cacGiaTien,
        thongtinChung: {
            headOfHouse,
            hoCung,
            tienMaChung,
            kinhChung,
            loiCau
        }
    };
};

/**
 * Đếm số tín chủ được phép in của hộ gia đình có mã `customerId`
 *
 * @param {*} customerId string | ObjectId
 */
export const countNoTinChuPrintable = async (customerId) => TinChu.find({
    printable: true,
    hoGiaDinh: ensureObjectId(customerId)
}).countDocuments();

KhachHangModel.on('index', error => {
    if (error) {
        Logger.error('Lỗi xẩy ra khi đánh index collection', KhachHangModel.collection.name, error);
    }
});

export default KhachHangModel;
