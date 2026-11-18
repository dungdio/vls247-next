import each from 'lodash/each';
import some from 'lodash/some';
import compact from 'lodash/compact';
import {
    addCustomer,
    updateCustomer,
    // readCustomerHasPopulation,
    addCustomerIntoGroups,
    removeCustomerFromGroups,
    addManyCustomersIntoManyGroups,
    removeManyCustomersFromManyGroups,
    removeCustomer,
} from '../../utils/vlsresources';
// import { getDataById as getDataTinChuById } from './TinChuService';
// import { getDataById as getDataGiaTienById } from './GiaTienService';
import commonUtils, {
    convertTranlatedText,
    getKinhTung,
    getTienMa,
    convertAddress,
} from '../../utils/common';
import {
    read as readCustomerById,
    remove as removeCustomerForever,
    clearNhomKH,
    addCSVToCustomer,
    shortcutUpdate as shortcutUpdateCustomer,
    loadCustomersByPage as getCustomersAtPage,
    getLatestCustomer,
} from '../../models/KhachHang';
import Logger from '../../utils/Logger';

/**
 * Trả về mảng các tiến mã được dịch
 * @param {*} thongTinKhachHang
 */
const handleTranslateTienMa = async (thongTinKhachHang) => {
    try {
        return await thongTinKhachHang.translateTienMaChung();
    } catch (error) {
        Logger.debug('translate tiến mã lỗi', error);
    }
};

/**
 * Trả về mảng các kinh trì tụng đã được dịch
 * @param {*} thongTinKhachHang
 */
const handleTranslateKinhTung = async (thongTinKhachHang) => {
    try {
        return await thongTinKhachHang.translateKinhChung();
    } catch (error) {
        Logger.debug('translate kinh trì tụng lỗi', error);
    }
};

const handleTranslateLoiCau = async (thongTinKhachHang) => {
    try {
        const loiCau = await thongTinKhachHang.translateLoiCau();
        return convertTranlatedText(loiCau);
    } catch (error) {
        Logger.debug('translate lời cầu lỗi', error);
        return {
            nom: '', qn: ''
        };
    }
};

const handleGiaQuyen = (tinChu) => {
    const {
        _id, hoh, dob
    } = tinChu;
    const { sao, vanHan, cungMenh } = tinChu._doc || tinChu;
    let tenRieng = '';
    if (tinChu.properName) {
        tenRieng = tinChu.properName.fullname || commonUtils.properName2Fullname(tinChu.properName);
    }
    const namSinh = dob ? dob.year : null;
    // console.log(tenNom);
    // let namSinh = null;
    // if (dob) {
    //     const ngaySinh = new Date(dob);
    //     namSinh = ngaySinh.getFullYear();
    // }
    // const ten = tenNom ? getTenQuocNgu(tenNom) : null;
    return {
        _id,
        ten: tenRieng,
        hoh,
        namSinh,
        sao: sao || null,
        han: vanHan || null,
        batQuai: cungMenh || null,
    };
};

const handleGiaTien = (giaTien) => {
    const {
        tenGiaTien, anTang
    } = giaTien;
    const { qn } = convertAddress(anTang);
    return {
        tenGiaTien, noiAnTang: qn
    };
};

const handleCustomer = (customer) => {
    const {
        _id,
        giaQuyen,
        cellphone,
        address,
        ngayDangKiCung,
        notes,
        cacDiaChiCung
    } = customer;
    // const [thongTinKhachHang, thongTinCacGiaQuyen] = await Promise.all([
    //     readCustomerHasPopulation(_id).exec(),
    //     Promise.all(giaQuyen.map(gq => gq._id).map(getDataTinChuById)),
    // ]);
    // console.log(util.inspect(thongTinKhachHang, false, null));
    // const {
    //     cellphone, address, ngayDangKiCung, notes, cacGiaTien
    // } = thongTinKhachHang;
    // const thongTinCacGiaTien = await Promise.all(cacGiaTien.map(gt => gt._id).map(getDataGiaTienById));
    // const handledGiaQuyen = thongTinCacGiaQuyen.map(handleGiaQuyen);
    // const handledGiaTien = thongTinCacGiaTien.map(handleGiaTien);
    // const [chuHo] = _.filter(handledGiaQuyen, tinChu => tinChu.hoh);

    const giaQuyenOfCustomer = giaQuyen.map(handleGiaQuyen);
    let chuHo = null;
    each(giaQuyenOfCustomer, tinchu => {
        const { ten, hoh } = tinchu;
        if (hoh) {
            chuHo = ten;
            return false;
        }
    });

    let contactAddress = address;
    if (!contactAddress) {
        const { diachi = [] } = cacDiaChiCung[0] || {};
        if (diachi.length) {
            contactAddress = cacDiaChiCung[0].diachi.map(item => item.diaChi || '').join(', ');
        }
    }

    return {
        id: _id,
        chuHo,
        cellphone,
        address: contactAddress,
        ngayDangKiCung,
        notes,
        giaQuyen: giaQuyenOfCustomer,
        // giaTien: handledGiaTien,
    };
};

/**
 * Thông tin chung của Khách hàng/Hộ gia đình
 *
 * @param {*} customerId string | ObjectId
 */
const loadCustomerGeneralInfo = (customerId) => readCustomerById(customerId)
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
    .populate({
        path: 'cacDiaChiCung',
        select: { diachi: 1 },
        match: { active: true },
        options: {
            sort: {
                createdAt: 1
            },
            limit: 1
        }
    })
    .exec();

export const getKhachHangById = async (newCustomerId) => {
    const thongTinKhachHang = await loadCustomerGeneralInfo(newCustomerId);
    const {
        _id, cellphone, address, notes, hoCung, ngayDangKiCung, soTienLe, groups, loiCau, cacDiaChiCung
    } = thongTinKhachHang;
    // console.log(util.inspect(ngayDangKiCung, false, null));
    const [headOfHouse, kinhChung, tienMaChung, loiCauNom] = await Promise.all([
        // Promise.all(giaQuyen.map(gq => gq._id).map(getDataTinChuById)),
        thongTinKhachHang.headOfHouse(),
        handleTranslateKinhTung(thongTinKhachHang),
        handleTranslateTienMa(thongTinKhachHang),
        handleTranslateLoiCau(thongTinKhachHang),
    ]);
    // const handledGiaQuyen = thongTinCacGiaQuyen.map(handleGiaQuyen);
    // console.log(util.inspect(kinhChung, false, null));
    // const [chuHo] = filter(handledGiaQuyen, tinChu => tinChu.hoh);

    const cacKinhTriTung = kinhChung ? kinhChung.map(getKinhTung) : undefined;
    const cacTienMa = tienMaChung ? tienMaChung.map(getTienMa) : undefined;
    let ngayDangKiCungData = '';
    if (ngayDangKiCung) {
        const [yyyy, mm, dd] = ngayDangKiCung.split('-');
        ngayDangKiCungData = `${dd}/${mm}/${yyyy}`;
    }

    let surName = hoCung;
    if (!surName && headOfHouse) {
        surName = headOfHouse.properName.surname;
    }

    let contactAddress = address;
    if (!contactAddress) {
        const { diachi = [] } = cacDiaChiCung[0] || {};
        if (diachi.length) {
            contactAddress = cacDiaChiCung[0].diachi.map(item => item.diaChi || '').join(', ');
            await updateCustomer(newCustomerId, true, undefined, contactAddress, undefined, surName);
        }
    }

    return {
        id: _id,
        cellphone,
        address: contactAddress,
        notes,
        hoCung: surName,
        ngayDangKiCung: ngayDangKiCungData,
        soTienLe,
        kinhChung,
        tienMaChung,
        cacKinhTriTung,
        cacTienMa,
        groups,
        loiCau,
        loiCauNom,
        hostName: headOfHouse ? headOfHouse.properName.fullname : null,
    };
};

const taskAddOrUpdateCustomer = async (body) => {
    const {
        id,
        cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung, groups, loiCau, active = true
    } = body;
    let newCustomer;
    if (id) {
        newCustomer = await shortcutUpdateCustomer(id, {
            cellphone,
            address,
            notes,
            hoCung,
            soTienLe,
            ngayDangKiCung,
            tienMaChung,
            kinhChung,
            loiCau,
            active
        });
    } else {
        // const hasInfos = some([cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung]);
        newCustomer = await addCustomer(cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung, kinhChung);
    }
    const newCustomerId = newCustomer._id;
    if (groups && groups.length) {
        await clearNhomKH(newCustomerId).exec();
        await addCustomerIntoGroups(newCustomerId, ...groups);
    }
    return getKhachHangById(newCustomerId);
};

export const updateCustomers = async (body) => {
    const { data } = body;
    const tasks = data.map((familyData) => taskAddOrUpdateCustomer(familyData));
    return Promise.all(tasks);
};

export const addOrUpdateCustomer = async (body) => {
    if (!body.id) {
        // trước khi tạo mới thì record mới tạo gần nhất cần được verify, nếu là record rỗng thì xóa vĩnh viễn
        const customer = await getLatestCustomer();
        if (customer) {
            const {
                _id,
                giaQuyen = [], cacDiaChiCung = [], cacThongtinCung = [], cacChinhTien = [], cacGiaTien = []
            } = customer;
            if (!some([giaQuyen.length, cacDiaChiCung.length, cacThongtinCung.length, cacChinhTien.length, cacGiaTien.length])) {
                await removeCustomerForever(_id).exec();
            }
        }
    }
    return taskAddOrUpdateCustomer(body);
};

export const getListKhachHang = async (pageSize, pageNum, active, groupId, conditions) => {
    // const [customes, count] = await Promise.all([
    //     loadCustomersByPage(pageNum, pageSize),
    //     countCustomers()
    // ]);
    // const results = await Promise.all(customes.map(handleCustomer));
    // // console.log(results);
    // return { results, count };
    const { docs, total: count } = await getCustomersAtPage(pageNum, pageSize, active, groupId, conditions);
    return { results: docs.map(handleCustomer), count };
};

export const deleteCustomer = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await removeCustomer(id).exec();
        } else {
            await updateCustomer(id, false);
        }
        return true;
    } catch (error) {
        // console.error(error);
        return false;
    }
};

export const deleteManyCustomer = async (body) => {
    try {
        const { ids, force } = body;
        if (force === true) {
            await Promise.all(ids.map(id => removeCustomer(id).exec()));
        } else {
            await Promise.all(ids.map(id => updateCustomer(id, false)));
        }
        return true;
    } catch (error) {
        // console.error(error);
        return false;
    }
};

export const addCustomerIntoGroup = async (body) => {
    try {
        const { customerIds = [], groupIds = [] } = body;
        // const tasks = customerIds.map(async (customerId) => addCustomerIntoGroups(customerId, ...groupIds));
        // return Promise.all(tasks);
        await addManyCustomersIntoManyGroups(customerIds, groupIds);
    } catch (error) {
        // console.error(error);
        return false;
    }
    return true;
};

export const deleteCustomerFromGroup = async (body) => {
    try {
        const { customerIds = [], groupIds = [] } = body;
        // const tasks = customerIds.map((customerId) => removeCustomerFromGroups(customerId, ...groupIds));
        // return tasks;
        await removeManyCustomersFromManyGroups(customerIds, groupIds);
    } catch (error) {
        // Logger.error(error);
        return false;
    }
    return true;
};

export const getListKhachHangById = async (familyIds) => {
    Logger.log(familyIds);
    const tasks = familyIds.map(async (familyId) => { //eslint-disable-line
        let result;
        try {
            const response = await readCustomerById(familyId)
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
                });
            Logger.debug('-----------response', response);
            if (response) result = handleCustomer(response);
        } catch (error) {
            Logger.debug('Lỗi truy vấn thông tin khách hàng', familyId, error);
        }
        return result;

        // return new Promise((resolve, reject) => {
        //     try {
        //         const response = await readCustomerById(familyId)
        //             .populate({
        //                 path: 'giaQuyen',
        //                 match: { active: true },
        //                 select: {
        //                     _id: 1, latestModified: 1, properName: 1, dob: 1, hoh: 1
        //                 },
        //                 options: {
        //                     sort: {
        //                         latestModified: -1,
        //                     }
        //                 }
        //             });
        //         Logger.log('response', response);
        //         if (response) {
        //             resolve(handleCustomer(response));
        //             return;
        //         }
        //     } catch (error) {
        //         Logger.debug('Lỗi truy vấn thông tin khách hàng', familyId, error);
        //     }
        //     reject();
        // });
    });
    // Logger.info('-------------------tasks', tasks);
    const result = await Promise.all(tasks);
    // Logger.info('result', result);
    try {
        return await addCSVToCustomer(compact(result));
    } catch (error) {
        Logger.error(error);
        return false;
    }
};
