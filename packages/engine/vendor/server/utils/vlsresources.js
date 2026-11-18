/**
 * Các hàm tiện ích thêm / sửa / xóa tài nguyên của ứng dụng VLS
 */
import concat from 'lodash/concat';
import isEmpty from 'lodash/isEmpty';
import keys from 'lodash/keys';
import entries from 'lodash/entries';
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isUndefined from 'lodash/isUndefined';
import each from 'lodash/each';
import mapValues from 'lodash/mapValues';
import DiaChiCung from '../models/DiaChiCung'; // eslint-disable-line
import ThongtinCung from '../models/ThongTinCung'; // eslint-disable-line
import ChinhTien from '../models/ChinhTien'; // eslint-disable-line
import GiaTien from '../models/GiaTien'; // eslint-disable-line

import { readWithXHGT as readTinChu } from '../models/TinChu';

import {
    addNew as addLongSo,
    shortcutUpdate as updateLongSo,
    readAll as readAllLongSo,
    remove as removeLongSo,
    readLsHasPopulation,
    addToCacBoSo,
    removeFromCacBoSo
} from '../models/LongSo'; // eslint-disable-line

import {
    addNew as addBoSo,
    shortcutUpdate as updateBoSo,
    remove as removeBoSo,
    readAll as readAllBoSo,
    readBsHasPopulation,
    upsertBoSo,
} from '../models/BoSo'; // eslint-disable-line

import NomDict, {
    addNew as addDictEntry,
    remove as removeDictEntry,
} from '../models/NomDict';

import NgachSo, {
    addNew as addNgachSo,
    remove as removeNgachSo,
} from '../models/NgachSo';

import NoiCung, {
    addNew as addNoiCung,
    remove as removeNoiCung,
} from '../models/NoiCung';

import DVHC, {
    addNew as addDVHC,
    remove as removeDVHC,
} from '../models/DonViHanhChinh';

import DiaDiem, {
    addNew as addDiaDiem,
    remove as removeDiaDiem,
    readAllWithDVHC as readDiaDiemWithDVHC
} from '../models/DiaChi';

import HoTen, {
    addNew as addHoTen,
    remove as removeHoTen,
} from '../models/HoTen';

import TenMa, {
    addNew as addTenMa,
    remove as removeTenMa,
} from '../models/TenMa';

import DonViMa, {
    addNew as addDonViMa,
    remove as removeDonViMa,
} from '../models/DonViMa';

import KinhTriTung, {
    addNew as addKinhTriTung,
    remove as removeKinhTriTung,
} from '../models/KinhTriTung';

import { makeCacTienMa } from '../models/TienMa';

import { makeCacBoKinh } from '../models/BoKinh';

import {
    create as createKhachHang,
    shortcutUpdate as updateKhachHang,
    remove as removeKhachHang,
    readKhHasPopulation,
    addToGroups,
    removeFromGroups,
    readAll as readAllKhachHang,
} from '../models/KhachHang';

import {
    addNew as addNhomKhachHang,
    shortcutUpdate as updateNhomKhachHang,
    remove as removeNhomKhachHang,
    readCustomerGroupHasPopulation as readNhomKhHasPopulation,
    readAll as readAllNhomKhachHang,
} from '../models/NhomKhachHang';

import Translator, { getEmbededDict } from '../translator/general';

import Logger from './Logger';

/*
 * DỮ LIỆU SUGGESTION
 */

/**
 * Trả về các loại từ điển tương ứng với mỗi loại dữ liệu suggestion
 * 
 * Hàm trả về một mảng [string]
 */
export function dataSuggestionTypes() {
    return concat(
        keys(Translator.instance.dict),
        keys(getEmbededDict())
    );
}

/**
 * Trả về dữ liệu suggestion tương ứng với loại từ điển yêu cầu
 * 
 * @param {array} dicTypes các loại từ điển cần lấy dữ liệu suggestion
 */
export function dataSuggestion(...dicTypes) {
    // console.log('dicTypes', dicTypes);
    const availableDicTypes = !isEmpty(dicTypes) ? dicTypes : dataSuggestionTypes();
    return new Promise((resolve, reject) => {
        Translator.instance.dict4Client().then(dic => {
            const results = {};
            each(availableDicTypes, dicType => {
                switch (dicType) {
                    case 'can':
                    case 'chi':
                    case 'gio':
                    case 'ngay':
                    case 'thang':
                    case 'mua':
                    case 'pdtc':
                    // case 'thaycung':
                    //     results[dicType] = map(keys(dic[dicType]), item => ({ name: item }));
                    //     break;
                    case 'cungmenh':
                    case 'donvima':
                    case 'dvhc':
                    case 'gioitinh':
                    case 'kinhtritung':
                    case 'nguoidungcung':
                    case 'noicung':
                    case 'sao':
                    case 'tenma':
                    case 'tuancung':
                    case 'vanhan':
                    case 'ynghe':
                        results[dicType] = map(entries(dic[dicType]), item => {
                            const [qn, info] = item;
                            return {
                                qn,
                                oid: info[0]._id,
                                name: info[0].name || info[0].qn, // một số có một số không
                            };
                        });
                        break;
                    case 'diachi':
                    case 'hoten':
                    case 'xungho':
                    case 'ngachso':
                        results[dicType] = mapValues(dic[dicType], subdict => {
                            const nsEntries = entries(subdict);
                            return map(nsEntries, item => {
                                const [qn, info] = item;
                                return {
                                    qn,
                                    oid: info[0]._id,
                                    name: info[0].name, // một số có một số không
                                };
                            });
                        });
                        break;
                    default:
                        break;
                }
            });
            resolve(results);
        })
            .catch(err => reject(err));
    });
}

/*
 * ===== TỪ ĐIỂN =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} meaning 
 * @param {*} active 
 */
export function addNewDicEntry(qn, nom, meaning = null, active = true) {
    return addDictEntry(qn, nom, meaning, 'customize', active);
}

/**
 * Chạy `exec()` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteDicEntry(oid) {
    return removeDictEntry(oid);
}

/**
 * Trả về Promise.
 * 
 * @param {*} oid 
 * @param {*} active 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} meaning 
 */
export function updateDicEntry(oid, active = undefined, qn = undefined, nom = undefined, meaning = undefined) {
    const docToUpdated = pickBy({
        qn, nom, meaning, active
    }, (value) => !isUndefined(value));
    return NomDict.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        {
            runValidators: true,
            new: true,
        }
    ).then(dicEntry => {
        if (dicEntry === null) throw new Error('Không thể cập nhật entry nguyên thủy của từ điển hoặc dữ liệu chỉ mục đã cũ!');
        return dicEntry;
    });
}

/**
 * DEPRECATED
 * Chạy `exec` để lấy về `Promise`
 * 
 * @param {number} page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadDicByPage(page = 0, size = 20) {
    const offset = page * size;
    return NomDict.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

/**
 * Tổng số từ (active=true) có trong từ điển
 * Chạy `exec` để lấy về `Promise`
 */
export function countDic() {
    return NomDict.count({
        active: true,
    });
}

/*
 * ===== NGẠCH SỚ ======
 */

/**
 * Trả về `Promise`.
 * 
 * Các giá trị có thể nhận của `nsType` = `chính` | `riêng` | `đầu sớ` | `cố định`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} nsName 
 * @param {*} nsType `chính` | `riêng` | `đầu sớ` | `cố định`
 * @param {*} nsDesc 
 * @param {*} active 
 */
export function addNewNgachso(qn, nom, nsName = null, nsType = 'chính', nsDesc = null, active = true) {
    return addNgachSo(qn, nom, nsType, nsName, nsDesc, 'customize', active);
}

/**
 * Chạy `exec` để lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteNgachso(oid) {
    return removeNgachSo(oid);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 * @param {*} nsType `chính` | `riêng` | `đầu sớ` | `cố định`
 * @param {*} nsName 
 */
export function updateNgachso(oid, qn, nom, active = undefined, nsType = undefined, nsName = undefined) {
    const docToUpdated = pickBy({
        qn, nom, nsType, nsName, active
    }, (value) => !isUndefined(value));
    return NgachSo.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(ns => {
        if (ns === null) throw new Error('Không thể cập nhật ngạch sớ nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return ns;
    });
}

/**
 * DEPRECATED
 * Chạy `exec` để lấy `Promise`
 * 
 * @param {number} page tính bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadNgachsoByPage(page = 0, size = 20) {
    const offset = page * size;
    return NgachSo.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

/**
 * Tổng số ngạch sớ (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countNgachso() {
    return NgachSo.count({
        active: true,
    });
}

/*
 * ===== NƠI CÚNG ======
 */


/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} name 
 * @param {*} active 
 */
export function addNewNoicung(qn, nom, name, active = true) {
    return addNoiCung(qn, nom, name, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} name 
 * @param {*} active 
 */
export function updateNoicung(oid, qn = undefined, nom = undefined, name = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, name, active
    }, (value) => !isUndefined(value));
    return NoiCung.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(nc => {
        if (nc === null) throw new Error('Không thể cập nhật nơi cúng nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return nc;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteNoicung(oid) {
    return removeNoiCung(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadNoicungByPage(page = 0, size = 20) {
    const offset = page * size;
    return NoiCung.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size);
}

/**
 * Tổng số nơi cúng (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countNoicung() {
    return NoiCung.count({
        active: true,
    });
}

/*
 * ===== ĐƠN VỊ HÀNH CHÍNH - AREA UNIT =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function addNewDvhc(qn, nom, active = true) {
    return addDVHC(qn, nom, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function updateDvhc(oid, qn = undefined, nom = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active
    }, (value) => !isUndefined(value));
    return DVHC.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(dvhc => {
        if (dvhc === null) throw new Error('Không thể cập nhật đơn vị hành chính nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return dvhc;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteDvhc(oid) {
    return removeDVHC(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadDvhcByPage(page = 0, size = 20) {
    const offset = page * size;
    return DVHC.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size);
}

/**
 * Tổng số đơn vị hành chính (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countDvhc() {
    return DVHC.count({
        active: true,
    });
}


/*
 * ===== ĐỊA ĐIỂM - Location =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} dvhcOid string | ObjectId
 * @param {*} active 
 */
export function addNewDiadiem(qn, nom, dvhcOid, active = true) {
    return addDiaDiem(qn, nom, dvhcOid, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} dvhcOid String | ObjectId
 * @param {*} active 
 */
export function updateDiadiem(oid, qn = undefined, nom = undefined, dvhcOid = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active, dcType: dvhcOid
    }, (value) => !isUndefined(value));
    return DiaDiem.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(diadiem => {
        if (diadiem === null) throw new Error('Không thể cập nhật địa điểm nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return diadiem;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteDiadiem(oid) {
    return removeDiaDiem(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadDiadiemByPage(page = 0, size = 20) {
    const offset = page * size;
    return DiaDiem.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

/**
 * Tổng số địa điểm (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countDiadiem() {
    return DiaDiem.count({
        active: true,
    });
}


/**
 * DEPRECATED
 * Load địa điểm kèm thông tin đơn vị hành chính của địa điểm, chạy `exec` để lấy về `Promise`
 * 
 * @param {number} page bắt đầu từ 0
 * @param {*} size mặc định là 20
 */
export function loadDiadiemPopulateByPage(page = 0, size = 20) {
    const offset = page * size;
    return readDiaDiemWithDVHC()
        .sort({ latestModified: -1 })
        .skip(offset)
        .limit(size)
        .lean();
}

/*
 * ===== HỌ TÊN - Proper name =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {string} htType `họ` | `tên`
 * @param {*} active 
 */
export function addNewHoten(qn, nom, htType, active = true) {
    return addHoTen(qn, nom, htType, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} htType `họ` | `tên`
 * @param {*} active 
 */
export function updateHoten(oid, qn = undefined, nom = undefined, htType = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active, htType
    }, (value) => !isUndefined(value));
    return HoTen.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(ht => {
        if (ht === null) throw new Error('Không thể cập nhật họ tên nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return ht;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteHoten(oid) {
    return removeHoTen(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadHotenByPage(page = 0, size = 20) {
    const offset = page * size;
    return HoTen.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

/**
 * Tổng số họ tên (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countHoten() {
    return HoTen.count({
        active: true,
    });
}


/*
 * ===== TÊN MÃ =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function addNewTenma(qn, nom, active = true) {
    return addTenMa(qn, nom, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function updateTenma(oid, qn = undefined, nom = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active
    }, (value) => !isUndefined(value));
    return TenMa.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(tenma => {
        if (tenma === null) throw new Error('Không thể cập nhật tên mã nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return tenma;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteTenma(oid) {
    return removeTenMa(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadTenmaByPage(page = 0, size = 20) {
    const offset = page * size;
    return TenMa.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size);
}

/**
 * Tổng số tên mã (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countTenma() {
    return TenMa.count({
        active: true,
    });
}


/*
 * ====== ĐƠN VỊ MÃ =====
 */

/**
* Trả về `Promise`
* 
* @param {*} qn 
* @param {*} nom 
* @param {*} active 
*/
export function addNewDonvima(qn, nom, active = true) {
    return addDonViMa(qn, nom, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function updateDonvima(oid, qn = undefined, nom = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active
    }, (value) => !isUndefined(value));
    return DonViMa.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(dvm => {
        if (dvm === null) throw new Error('Không thể cập nhật đơn vị mã nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return dvm;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteDonvima(oid) {
    return removeDonViMa(oid);
}

/**
 * DEPRECATED
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadDonvimaByPage(page = 0, size = 20) {
    const offset = page * size;
    return DonViMa.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size);
}

/**
 * Tổng số đơn vị mã (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countDonvima() {
    return DonViMa.count({
        active: true,
    });
}


/*
 * ===== KINH TRÌ TỤNG =====
 */

/**
 * Trả về `Promise`
 * 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function addKinhtritung(qn, nom, active = true) {
    return addKinhTriTung(qn, nom, 'customize', active);
}

/**
 * Trả về `Promise`
 * 
 * @param {*} oid 
 * @param {*} qn 
 * @param {*} nom 
 * @param {*} active 
 */
export function updateKinhtritung(oid, qn = undefined, nom = undefined, active = undefined) {
    const docToUpdated = pickBy({
        qn, nom, active
    }, (value) => !isUndefined(value));
    return KinhTriTung.findOneAndUpdate(
        {
            _id: oid, origin: 'customize'
        },
        docToUpdated,
        { runValidators: true, new: true }
    ).then(ktt => {
        if (ktt === null) throw new Error('Không thể cập nhật kinh trì tụng nguyên thủy hoặc dữ liệu chỉ mục đã cũ!');
        return ktt;
    });
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {*} oid 
 */
export function deleteKinhtritung(oid) {
    return removeKinhTriTung(oid);
}

/**
 * Chạy `exec` đề lấy `Promise`
 * 
 * @param {number} page page bắt đầu từ 0
 * @param {number} size mặc định là 20
 */
export function loadKinhtritungByPage(page = 0, size = 20) {
    const offset = page * size;
    return KinhTriTung.find({
        active: true,
    })
        .sort({
            latestModified: -1,
        })
        .skip(offset)
        .limit(size);
}

/**
 * Tổng số kinh trì tụng (active=true) có trong db
 * Chạy `exec` để lấy về `Promise`
 */
export function countKinhtritung() {
    return KinhTriTung.count({
        active: true,
    });
}

/*
 * ===== KHÁCH HÀNG =====
 */

/**
 * Tạo mới record khách hàng (aka Hộ gia đình), hàm trả về một `Promise`
 * 
 * @param {string} cellphone số điện thoại khách hàng
 * @param {string} address địa chỉ giao dịch
 * @param {string} notes ghi chú
 * @param {string} hoCung họ cúng
 * @param {*} soTienLe ví dụ {total: 1000, unit: 'VND'}
 * @param {string} ngayDangKiCung
 * @param {array} tienMaChung [[<oid tên mã>, <oid đơn vị mã>, <amount>], ...]
 * @param {array} kinhChung [[<oid kinh>, <amount>], ...]
 * @param {boolean} active
 */
export function addCustomer(cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung, active = true) {
    const customer = createKhachHang();
    customer.set({
        cellphone,
        address,
        notes,
        hoCung,
        soTienLe,
        ngayDangKiCung,
        tienMaChung: makeCacTienMa(tienMaChung),
        kinhChung: makeCacBoKinh(kinhChung),
        active,
    });
    return customer.save();
}

/**
 * Cập nhật record khách hàng (aka Hộ gia đình), hàm trả về một `Promise`
 * 
 * Trường nào không cần cập nhật thì truyền vào `undefined`
 * 
 * @param {string} cellphone số điện thoại khách hàng
 * @param {string} address địa chỉ giao dịch
 * @param {string} notes ghi chú
 * @param {string} hoCung họ cúng
 * @param {*} soTienLe ví dụ {total: 1000, unit: 'VND'} hoặc {} hoặc undefined
 * @param {string} ngayDangKiCung
 * @param {array} tienMaChung [[<oid tên mã>, <oid đơn vị mã>, <amount>], ...] hoặc [] hoặc undefined
 * @param {array} kinhChung [[<oid kinh>, <amount>], ...] hoặc [] hoặc undefined
 */
export function updateCustomer(
    id, active, cellphone, address, notes, hoCung, soTienLe,
    ngayDangKiCung, tienMaChung, kinhChung
) {
    return updateKhachHang(id, {
        cellphone,
        address,
        notes,
        hoCung,
        soTienLe: !isEmpty(soTienLe) ? soTienLe : undefined,
        ngayDangKiCung,
        tienMaChung: !isEmpty(tienMaChung) ? tienMaChung : undefined,
        kinhChung: !isEmpty(kinhChung) ? kinhChung : undefined,
        active
    });
}

export function removeCustomer(id) {
    return removeKhachHang(id);
}

export function readCustomerHasPopulation(id) {
    return readKhHasPopulation(id);
}

/**
 * Thêm khách hàng vào (các) nhóm, hàm trả về một `Promise`
 * 
 * @param {*} customerId
 * @param {array} groupIds
 */
export function addCustomerIntoGroups(customerId, ...groupIds) {
    return addToGroups(customerId, ...groupIds);
}

/**
 * Thêm nhiều khách hàng vào nhiều nhóm khác nhau
 * 
 * @param {array} customerIds
 * @param {array} groupIds
 */
export async function addManyCustomersIntoManyGroups(customerIds, groupIds) {
    for (let i = 0; i < customerIds.length; i++) {
        const cusId = customerIds[i];
        try {
            await addCustomerIntoGroups(cusId, ...groupIds);
        } catch (error) {
            Logger.error(`Lỗi khi thêm khách hàng ${cusId} vào các nhóm:`, error);
        }
    }
}

/**
 * Xóa khách hàng khỏi (các) nhóm, hàm trả về một `Promise`
 * 
 * @param {*} customerId 
 * @param {array} groupIds 
 */
export function removeCustomerFromGroups(customerId, ...groupIds) {
    return removeFromGroups(customerId, ...groupIds);
}

/**
 * Xóa nhiều khách hàng từ nhiều nhóm khác nhau
 * 
 * @param {array} customerIds
 * @param {array} groupIds
 */
export async function removeManyCustomersFromManyGroups(customerIds, groupIds) {
    for (let i = 0; i < customerIds.length; i++) {
        const cusId = customerIds[i];
        try {
            await removeCustomerFromGroups(cusId, ...groupIds);
        } catch (error) {
            Logger.error(`Lỗi khi xóa khách hàng ${cusId} ra khỏi các nhóm:`, error);
        }
    }
}

/**
 * DEPRECATED
 * Trả về danh sách customer, mỗi customer kèm thêm danh sách gia quyến của customer đấy,
 * mỗi tín chủ của customer được tự động nhúng thêm 3 trường `sao`, `vanHan`, `cungMenh`
 * 
 * FIXME: kích thước page càng tăng thì càng lag do số lượng query tăng cùng số lượng tín chủ
 *  
 * @param {number} page 
 * @param {number} size 
 */
export function loadCustomersByPage(page = 0, size = 20) {
    const offset = page * size;
    return new Promise((resolve, reject) => {
        readAllKhachHang()
            .populate({
                path: 'giaQuyen',
                match: { active: true },
                select: {
                    _id: 1, latestModified: 1, properName: 1, dob: 1, hoh: 1
                },
                options: {
                    sort: {
                        latestModified: -1,
                    }
                }
            })
            .select({
                cellphone: 1, address: 1, notes: 1, ngayDangKiCung: 1, giaQuyen: 1, latestModified: 1
            })
            .where({
                active: true
            })
            .sort({
                latestModified: -1
            })
            .skip(offset)
            .limit(size)
            // .lean()
            .then(
                customers => {
                    const tinChuPromises = [];
                    each(customers, customer => {
                        const gq = customer.giaQuyen;
                        each(gq || [], tinchu => {
                            tinChuPromises.push(readTinChu(tinchu._id).exec());
                        });
                    });
                    Promise.all(tinChuPromises).then(
                        cacTinChu => {
                            const tcLookupTable = {};
                            for (let i = 0; i < cacTinChu.length; i++) {
                                const tc = cacTinChu[i];
                                tcLookupTable[tc._id] = tc;
                            }
                            // update kết quả sao, cung, hạn cho mỗi tín chủ
                            let promiseFinish = [];
                            for (let i = 0; i < customers.length; i++) {
                                const gq = customers[i].giaQuyen;
                                const promiseUpdateSaoHanCung = map(gq || [], async (tc, idx) => {
                                    // const sao = await tcLookupTable[tc._id].sao();
                                    // const vanHan = await tcLookupTable[tc._id].vanHan();
                                    // const cungMenh = await tcLookupTable[tc._id].cungMenh();
                                    const [sao, vanHan, cungMenh] = await Promise.all([
                                        tcLookupTable[tc._id].sao().catch(() => undefined),
                                        tcLookupTable[tc._id].vanHan().catch(() => undefined),
                                        tcLookupTable[tc._id].cungMenh().catch(() => undefined),
                                    ]);
                                    gq[idx]._doc.sao = sao;
                                    gq[idx]._doc.vanHan = vanHan;
                                    gq[idx]._doc.cungMenh = cungMenh;
                                });
                                promiseFinish = concat(promiseFinish, promiseUpdateSaoHanCung);
                            }
                            Promise.all(promiseFinish).then(
                                values => { // eslint-disable-line
                                    resolve(customers);
                                },
                                err => reject(err),
                            );
                        },
                        err => reject(err)
                    );
                },
                err => reject(err)
            );
    });
}

export function countCustomers() {
    return readAllKhachHang().where({ active: true }).count();
}

/*
 * ===== NHÓM KHÁCH HÀNG =====
 */

/**
 * Tạo mới nhóm khách hàng, hàm trả về một `Promise`
 * 
 * @param {*} name tên nhóm khách hàng
 * @param {*} description mô tả nhóm khách hàng
 */
export function addCustomerGroup(name, description) {
    return addNhomKhachHang(name, description, true);
}

export function updateCustomerGroup(id, active, description) {
    return updateNhomKhachHang(id, {
        description, active
    });
}

export function removeCustomerGroup(id) {
    return removeNhomKhachHang(id);
}

export function readCustomerGroupHasPopulation(id) {
    return readNhomKhHasPopulation(id);
}

/**
 * DEPRECATED
 * @param {*} page 
 * @param {*} size 
 */
export function loadCustomerGroupsByPage(page = 0, size = 20) {
    const offset = page * size;
    return readAllNhomKhachHang()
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
            latestModified: -1,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

export function countCustomerGroups() {
    return readAllNhomKhachHang().where({ active: true }).count();
}

/*
 * ===== BỘ SỚ =====
 */
export function addBoso(name, description) {
    return addBoSo(name, description);
}

export function updateBoso(id, name, description, active) {
    return updateBoSo(id, {
        name, description, active
    });
}

export function removeBoso(id) {
    return removeBoSo(id);
}

export function readBosoHasPopulation(id) {
    return readBsHasPopulation(id);
}

/**
 * DEPRECATED
 * @param {*} page 
 * @param {*} size 
 */
export function loadBosoByPage(page = 0, size = 20) {
    const offset = page * size;
    return readAllBoSo()
        .populate({
            path: 'cacLongSo',
            match: {
                active: true,
            },
            select: {
                name: 1, lang: 1, _id: 1, latestModified: 1,
            },
            options: {
                sort: {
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
        })
        .skip(offset)
        .limit(size)
        .lean();
}

export function countTotalBoso() {
    return readAllBoSo().where({ active: true }).count();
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
export function upsertBoso(id, properties) {
    return upsertBoSo(id, properties);
}

/*
 * ===== LÒNG SỚ =====
 */

/**
 * Thêm mới một record lòng sớ vào db
 * 
 * @param {stirng} name tên lòng sớ
 * @param {*} description mô tả lòng sớ
 * @param {*} template nội dung của mẫu sớ
 * @param {array} placeholders các placeholder dùng trong lòng sớ
 * @param {string} lang 
 * @param {string} kind loại lòng sớ (tradition hay modern)
 */
export function addLongso(name, description, template, placeholders, lang, kind) {
    return addLongSo(name, description, template, placeholders, lang, kind);
}

/**
 * Cập nhật mẫu sớ
 * 
 * @param {*} id 
 * @param {boolean} active 
 * @param {string} name tên lòng sớ
 * @param {*} template nội dung của mẫu sớ
 * @param {array} placeholders các placeholder dùng trong lòng sớ
 * @param {string} lang 
 * @param {string} kind loại lòng sớ (tradition hay modern)
 * @param {*} description mô tả lòng sớ
 */
export function updateLongso(id, active, name, template, placeholders, lang, kind, description) {
    return updateLongSo(id, {
        name,
        description,
        lang,
        template,
        placeholders,
        kind,
        active,
    });
}

export function removeLongso(id) {
    return removeLongSo(id);
}

export function readLongsoHasPopulation(id) {
    return readLsHasPopulation(id);
}

/**
 * Thêm lòng sớ vào (các) bộ sớ, hàm đảm bảo dữ liệu consistency
 * 
 * @param {*} longSoId 
 * @param {*} bosoIds 
 */
export function addLongsoToCacBoSo(longSoId, ...bosoIds) {
    return addToCacBoSo(longSoId, ...bosoIds);
}

/**
 * Bỏ lòng sớ khỏi (các) bộ sớ, hàm đảm bảo dữ liệu consistency
 * 
 * @param {*} longSoId 
 * @param {*} bosoIds 
 */
export function removeLongsoFromCacBoSo(longSoId, ...bosoIds) {
    return removeFromCacBoSo(longSoId, ...bosoIds);
}

/**
 * DEPRECATED
 * @param {*} page 
 * @param {*} size 
 */
export function loadLongsoByPage(page = 0, size = 20) {
    const offset = page * size;
    return readAllLongSo()
        // .populate({
        //     path: 'cacBoSo',
        //     match: {
        //         active: true,
        //     },
        //     select: {
        //         name: 1, _id: 1
        //     }
        // })
        .where({ active: true })
        .sort({
            name: 1,
            lang: 1,
            // latestModified: -1
        })
        .select({
            createdAt: 0, __v: 0, active: 0, placeholders: 0, template: 0,
        })
        .skip(offset)
        .limit(size)
        .lean();
}

export function countTotalLongso() {
    return readAllLongSo().where({ active: true }).count();
}
