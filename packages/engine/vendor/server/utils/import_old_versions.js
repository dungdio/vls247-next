/*
 * Import dữ liệu của các phiên bản cũ (phiên bản Excel), dữ liệu import gồm có thông tin về
 * - Tín chủ
 * - Cúng
 * - Địa chỉ
 * - Gia tiên
 * - Chính tiến
 */
import { inspect } from 'util';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import sortBy from 'lodash/sortBy';
import keys from 'lodash/keys';
import zipObject from 'lodash/zipObject';
import startsWith from 'lodash/startsWith';
import groupBy from 'lodash/groupBy';
import isInteger from 'lodash/isInteger';
import each from 'lodash/each';
import reverse from 'lodash/reverse';
import flattenDeep from 'lodash/flattenDeep';
import zip from 'lodash/zip';
import compact from 'lodash/compact';
import endsWith from 'lodash/endsWith';
import uniq from 'lodash/uniq';
import differ from 'lodash/difference';
import isString from 'lodash/isString';
import mongo from '../utils/mongo';
import { addCustomer, addNewNoicung } from '../utils/vlsresources';
import { upsertTinChuMany } from '../models/TinChu';
import DiaChiCungModel, { upsertDiaChiMany } from '../models/DiaChiCung';
import ThongtinCungModel, { upsertThongtinCungMany } from '../models/ThongTinCung';
import ChinhTienModel, { upsertChinhTienMany } from '../models/ChinhTien';
import GiaTienModel, { upsertGiaTienMany } from '../models/GiaTien';
import Translator from '../translator/general';
import commonUtils, { convertAddress } from './common';
import KhachHangModel from '../models/KhachHang';
import Logger from './Logger';

/*
 * Các clue dùng để nhận biết khi parse dữ liệu của khách hàng
 */
const CUSTOMER_ID_STUB = 'MÃ NHÀ';
const TIN_CHU_GIA_QUYEN_STUB = 'TÍN CHỦ+GIA QUYẾN';
const TIN_CHU_VA_GIA_QUYEN_STUB = 'TÍN CHỦ VÀ GIA QUYẾN';
const CUSTOMER_ADDRESS_STUB = 'ĐỊA CHỈ NHÀ';
const THONG_TIN_CUNG_STUB = 'THÔNG TIN CÚNG';
const CHINH_TIEN_STUB = 'CHÍNH TIẾN';
const AN_TANG_STUB = 'AN TÁNG TẠI';
const GIA_TIEN_STUB = 'GIA TIÊN';
const TIEN_MA_STUB = 'TIẾN MÃ';
const TUNG_KINH_STUB = 'TỤNG KINH';
const GHI_CHU_STUB = 'GHI CHÚ';

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const NOI_CUNG_MAC_DINH = 'linh từ';

const Y_NGHE_MAC_DINH = 'y vu';

const CURRENT_YEAR = new Date().getFullYear();

const sortedByKey = (obj) => {
    const _keys = sortBy(keys(obj), ['length', 0]);
    return zipObject(_keys, map(_keys, key => obj[key]));
};

const initialize = () => {
    mongo.autoHandlingMongo('mongodb://127.0.0.1:7101/vls');
    const translator = Translator.instance;
    return translator.loadDict();
};

const isStartSection = sectionName => {
    const section = sectionName.trim();
    if (
        startsWith(section, TIN_CHU_GIA_QUYEN_STUB) ||
        startsWith(section, TIN_CHU_VA_GIA_QUYEN_STUB) ||
        startsWith(section, CUSTOMER_ADDRESS_STUB) ||
        startsWith(section, THONG_TIN_CUNG_STUB) ||
        startsWith(section, CHINH_TIEN_STUB) ||
        startsWith(section, AN_TANG_STUB) ||
        startsWith(section, GIA_TIEN_STUB) ||
        startsWith(section, TIEN_MA_STUB) ||
        startsWith(section, TUNG_KINH_STUB) ||
        startsWith(section, GHI_CHU_STUB) ||
        startsWith(section, CUSTOMER_ID_STUB)
    ) {
        return true;
    }
    return false;
};

/**
 * Trong Excel, mỗi cell được định vị bởi hàng và cột, cột được đặt tên theo bảng chữ cái Latin,
 * hàng được đánh số bắt đầu từ 1. Hàm này sẽ parse một chuỗi kí tự định vị cho một cell trong
 * file excel thành _cột_ và _hàng Ví dụ _A1_ sẽ được parse thành cột _A_ và hàng _1
 *
 * @param {string} rowcol ví dụ _A1_, _AB19_, ...
 */
const parseRowCol = (rowcol) => {
    let i = 0;
    for (; i < rowcol.length; i++) {
        const c = rowcol[i];
        if (c >= '0' && c <= '9') break;
    }
    const col = rowcol.substring(0, i);
    const row = Number.parseInt(rowcol.substring(i), 10);
    return [row, col];
};

const parseWorkSheet = worksheet => {
    /*
     * danh sách các cell có dữ liệu đọc từ file excel trong đó mỗi phần từ là
     * một tuple (row, col, content)
     */
    const sheetData = [];

    for (let rowcol in worksheet) { // eslint-disable-line
        if (rowcol[0] !== '!') {
            // chỉ xử lý những cell có dữ liệu
            const [row, col] = parseRowCol(rowcol);
            const value = worksheet[rowcol].v;
            sheetData.push({ row, col, value });
        }
    }

    // sắp xếp các cell cùng một cột, sau đó cell thuộc mỗi cột được sắp xếp theo hàng theo thứ tự tăng dần
    const sheetDataSorted = sortBy(sheetData, ['col', 'row']);

    // gom nhóm các cell theo từng cột
    const sheetDataByCol = groupBy(sheetDataSorted, 'col');

    // sắp xếp các cột theo thứ tự tăng dần, ví dụ thứ tự các cột được sắp xếp như sau
    // [A, B, ..., X, Y, Z, AA, AB, ...]
    const sheetDataRightOrder = sortedByKey(sheetDataByCol);

    // tổng số nhà (bỏ đi cột A đầu tiên)
    const colsAssociateCustomers = keys(sheetDataRightOrder);
    colsAssociateCustomers.shift(); // bỏ cột A
    const totalCustomers = colsAssociateCustomers.length / 4;
    if (!isInteger(totalCustomers)) throw new Error('không thể xác định chính xác số khách hàng');

    // cột A chứa dấu hiệu nhận biết các section
    const colA = sheetDataRightOrder.A;

    // lưu kết quả cuối cùng
    const customersParsed = [];

    for (let i = 0; i < totalCustomers; i++) {
        Logger.info(`xử lý customer #${i + 1}`);
        const colName1st = colsAssociateCustomers.shift();
        const colName2nd = colsAssociateCustomers.shift();
        const colName3rd = colsAssociateCustomers.shift();
        const colName4th = colsAssociateCustomers.shift();
        let section;
        let col1stLookupTable;
        let col2ndLookupTable;
        let col3rdLookupTable;
        let col4thLookupTable;
        let prop1;
        let prop2;
        let prop3;
        let prop4;
        const customer = {}; // lưu kết quả của customer hiện tại đang được parse
        each(colA, item => { // eslint-disable-line
            const { row, value } = item;
            const rowHeader = value;
            if (row > 1) {
                // bỏ qua row 1 là header
                if (isStartSection(rowHeader)) {
                    if (!startsWith(rowHeader, CUSTOMER_ID_STUB)) {
                        Logger.log(`đang xử lý section ${section} của khách hàng #${i + 1}`);
                        // là tín chủ, gia quyến / địa chỉ / chính tiến / gia tiên / ...
                        section = rowHeader.trim();
                        // tạo lookup table tương ứng cho từng cột của customer hiện tại
                        col1stLookupTable = zipObject(
                            map(sheetDataRightOrder[colName1st], item => item.row), // mảng các rowid
                            sheetDataRightOrder[colName1st]
                        );
                        col2ndLookupTable = zipObject(
                            map(sheetDataRightOrder[colName2nd], item => item.row),
                            sheetDataRightOrder[colName2nd]
                        );
                        col3rdLookupTable = zipObject(
                            map(sheetDataRightOrder[colName3rd], item => item.row),
                            sheetDataRightOrder[colName3rd]
                        );
                        col4thLookupTable = zipObject(
                            map(sheetDataRightOrder[colName4th], item => item.row),
                            sheetDataRightOrder[colName4th]
                        );
                        prop1 = col1stLookupTable[row] ? col1stLookupTable[row].value : undefined;
                        prop2 = col2ndLookupTable[row] ? col2ndLookupTable[row].value : undefined;
                        prop3 = col3rdLookupTable[row] ? col3rdLookupTable[row].value : undefined;
                        prop4 = col4thLookupTable[row] ? col4thLookupTable[row].value : undefined;
                        // dữ liệu tín chủ, gia quyến / địa chỉ / ... của khách hàng hiện tại
                        customer[section] = [];
                    }
                } else if (startsWith(section, GHI_CHU_STUB)) {
                    delete customer[section];
                    return false;
                } else if (
                    startsWith(section, CUSTOMER_ADDRESS_STUB) ||
                    startsWith(section, THONG_TIN_CUNG_STUB) ||
                    startsWith(section, CHINH_TIEN_STUB) ||
                    startsWith(section, AN_TANG_STUB)
                ) {
                    const sectionData = customer[section];
                    if (sectionData.length === 0) {
                        sectionData.push([]);
                        sectionData.push([]);
                        sectionData.push([]);
                        sectionData.push([]);
                    }
                    const v1 = col1stLookupTable[row] ? col1stLookupTable[row].value : undefined;
                    const v2 = col2ndLookupTable[row] ? col2ndLookupTable[row].value : undefined;
                    const v3 = col3rdLookupTable[row] ? col3rdLookupTable[row].value : undefined;
                    const v4 = col4thLookupTable[row] ? col4thLookupTable[row].value : undefined;
                    if (v1) sectionData[0].push([rowHeader.trim().toLowerCase(), v1]);
                    if (v2) sectionData[1].push([rowHeader.trim().toLowerCase(), v2]);
                    if (v3) sectionData[2].push([rowHeader.trim().toLowerCase(), v3]);
                    if (v4) sectionData[3].push([rowHeader.trim().toLowerCase(), v4]);
                } else {
                    const v1 = col1stLookupTable[row] ? col1stLookupTable[row].value : undefined;
                    const v2 = col2ndLookupTable[row] ? col2ndLookupTable[row].value : undefined;
                    const v3 = col3rdLookupTable[row] ? col3rdLookupTable[row].value : undefined;
                    const v4 = col4thLookupTable[row] ? col4thLookupTable[row].value : undefined;
                    if (v1 || v2 || v3 || v4) {
                        const datum = {};
                        if (prop1) datum[prop1.toString().trim().toLowerCase()] = v1;
                        if (prop2) datum[prop2.toString().trim().toLowerCase()] = v2;
                        if (prop3) datum[prop3.toString().trim().toLowerCase()] = v3;
                        if (prop4) datum[prop4.toString().trim().toLowerCase()] = v4;
                        customer[section].push(datum);
                    }
                }
            }
        });
        if (!isEmpty(customer)) {
            customer.excelOrderNo = i + 1; // thứ tự của khách hàng này trong file Excel tính bắt đầu từ 1
            customersParsed.push(customer);
        }
    }

    return customersParsed;
};

/**
 * Load file excel, hàm trả về workbook
 *
 * @param {string} xlsxFile đường dẫn tuyệt đối hoặc tương đối
 */
const loadWorkbook = xlsxFile => {
    if (!fs.existsSync(xlsxFile)) {
        throw new Error(`${xlsxFile} không tồn tại hoặc không phải là regular file`);
    }
    const buf = fs.readFileSync(xlsxFile);
    const workbook = XLSX.read(buf, { type: 'buffer' });
    return workbook;
};

/**
 * Trả về danh sách tên của các sheet có trong file excel
 *
 * @param {*} workook
 */
const getAvailableSheetNames = workook => workook.SheetNames;

/**
 * Trả về sheet tương ứng với tên `sheetname`
 * @param {*} workbook
 * @param {string} sheetname tên của sheet cần load
 */
const loadSheet = (workbook, sheetname) => workbook.Sheets[sheetname];

const export2Json = (data, outfile) => {
    fs.writeFileSync(outfile, JSON.stringify(data), { encoding: 'utf8' });
    Logger.log(`result exported to ${outfile}`);
};

const prepareTinChu = (allTinChu, customerId) => {
    const result = [];
    const { dict } = Translator.instance;
    let latestXungho;
    each(allTinChu, (tc, idx) => {
        const xungho = tc['xưng hô'] || 'does_not_exist'; // || latestXungho || 'tín chủ';
        const ten = tc['tên'];
        const namsinh = tc['năm sinh'] || tc['năm sinh/tuổi'];
        const gioitinh = tc['giới tính'] || 0;
        const xunghoId = dict.xungho['tín chủ'].dictByQn[xungho.toString().toLowerCase()];
        let genderId = [{}];
        if (gioitinh) {
            let genderAlias = gioitinh;
            if (isString(genderAlias)) genderAlias = genderAlias.toLowerCase();
            if (genderAlias === 1 || genderAlias === 'nam') genderId = dict.gioitinh.dictByQn.nam;
            if (genderAlias === 2 || genderAlias === 'nữ') genderId = dict.gioitinh.dictByQn['nữ'];
        }
        // Logger.log(genderId, xunghoId, ten, namsinh);
        if (ten && isString(ten)) {
            result.push([
                null,
                {
                    printable: true,
                    hoh: idx === 0,
                    properName: ten,
                    gender: genderId[0]._id,
                    dob: namsinh ? { year: namsinh } : undefined,
                    phapDanh: '',
                    hoGiaDinh: customerId,
                    xungHo: xunghoId ? xunghoId[0]._id : undefined,
                }
            ]);
            latestXungho = tc['xưng hô'];
        } else {
            Logger.warn(`Bỏ qua tín chủ ${JSON.stringify(tc)} do xunghoId=${xunghoId}, xungho=${xungho}, ten=${ten}, namsinh=${namsinh}`);
        }
    });
    return result;
};

// const buildDiaChiItems = async (dcc) => {
//     const address = [];
//     let yNgheId;
//     const { dict } = Translator.instance;
//     each(reverse(dcc), pair => {
//         const [areaUnit, location] = pair;
//         if (areaUnit !== 'y vu hay nghệ vụ?') {
//             // bỏ qua area unit của file excel vì không thể phân biệt loại đơn vị hành chính
//             // const item = `${areaUnit === 'địa chỉ nhỏ' ? '' : areaUnit} ${location.toLowerCase()}`;
//             address.push(location.toString().toLowerCase().trim());
//         } else if (location) {
//             const yNghe = dict.ynghe.dictByQn[location.toLowerCase()] || [{}];
//             yNgheId = yNghe[0]._id;
//         }
//     });
//     // có thể là mảng rỗng
//     const translator = Translator.instance;
//     try {
//         const diaChiItems = await translator.translateAddress(join(address, ' '));
//         return {
//             diaChiItems,
//             yNgheId: yNgheId || dict.ynghe.dictByQn[Y_NGHE_MAC_DINH][0]._id
//         };
//     } catch (error) {
//         Logger.log(error);
//         // setTimeout(() => buildDiaChiItems(dcc), 5000);
//     }
// };

const buildDiaChiItems = async (dcc) => {
    const address = [];
    let yNgheId;
    let nghiaTrang;
    const { dict } = Translator.instance;
    const dvhcKeywords = keys(dict.dvhc.dictByQn);
    each(reverse(dcc), pair => {
        const [areaUnit, location] = pair;
        if (areaUnit.toString() !== 'y vu hay nghệ vụ?') {
            const loc = (location || '').toString().toLowerCase().trim();
            if (areaUnit.toString() === 'nghĩa trang') {
                nghiaTrang = loc;
            } else {
                // bỏ qua area unit của file excel vì không thể phân biệt loại đơn vị hành chính
                // const item = `${areaUnit === 'địa chỉ nhỏ' ? '' : areaUnit} ${location.toLowerCase()}`;
                address.push(loc);
            }
        } else if (location) {
            // const yNghe = dict.ynghe.dictByQn[location.toLowerCase()] || [{}];
            // yNgheId = yNghe[0]._id;
            yNgheId = (location || '').toString().toLowerCase().trim();
        }
    });
    // có thể là mảng rỗng
    // const translator = Translator.instance;
    // try {
    //     const diaChiItems = await translator.translateAddress(join(address, ' '));
    //     return {
    //         diaChiItems,
    //         yNgheId: yNgheId || dict.ynghe.dictByQn[Y_NGHE_MAC_DINH][0]._id
    //     };
    // } catch (error) {
    //     Logger.log(error);
    //     // setTimeout(() => buildDiaChiItems(dcc), 5000);
    // }
    const diaChiItems = address.map(item => ({ diaChi: item }));
    if (nghiaTrang) {
        diaChiItems.splice(0, 0, { dvhc: 'nghĩa trang', diaChi: nghiaTrang });
    }
    return {
        diaChiItems, yNgheId
    };
};

const prepareDiaChiCung = (allDiaChiCung, customerId) => {
    const result = [];
    return Promise.all(map(allDiaChiCung, async dcc => {
        if (!isEmpty(dcc)) {
            const { diaChiItems, yNgheId } = await buildDiaChiItems(dcc) || {};
            if (!isEmpty(diaChiItems)) {
                result.push({
                    id: null,
                    diaChiItems,
                    // diachiText: convertAddress(diaChiItems).qn,
                    yNgheId,
                    familyId: customerId,
                    active: true,
                });
            } else {
                Logger.warn(`Bỏ qua địa chỉ cúng ${dcc}`);
            }
        }
    })).then(() => result).catch(err => {
        Logger.error(err);
        return result;
    });
};

const prepareAnTangTai = (diachiAntang) => {
    const result = [];
    return Promise.all(map(diachiAntang, async dcc => {
        if (!isEmpty(dcc)) {
            const { diaChiItems } = await buildDiaChiItems(dcc) || {};
            if (!isEmpty(diaChiItems)) {
                result.push({
                    diaChiItems,
                    // diachiText: convertAddress(diaChiItems).qn,
                });
            } else {
                Logger.warn(`Bỏ qua địa chỉ an táng ${dcc}`);
            }
        }
    })).then(() => result).catch(err => {
        Logger.error(err);
        return result;
    });
};

const prepareThongtinCung = (allThongtinCung, customerId) => {
    const result = [];
    const { dict } = Translator.instance;
    const noiCungMacDinh = dict.noicung.dictByQn[NOI_CUNG_MAC_DINH][0]._id;
    each(allThongtinCung, (ttc, ttcOrder) => {
        if (ttc.length > 0 || ttcOrder === 0) {
            // tự động tạo thông tin cúng mặc định khi import hộ gia đình không có thông tin cúng
            const ttcInfo = {
                // noiCung: noiCungMacDinh
            };
            const dmy = {
                d: 'cát', m: 'kim', y: CURRENT_YEAR
            };
            for (let i = 0; i < ttc.length; i++) {
                const [key, value] = ttc[i];
                if (key.startsWith('nơi cúng') && value && isString(value)) {
                    const nc = dict.noicung.dictByQn[value.toLowerCase()];
                    if (nc) {
                        ttcInfo.noiCung = nc[0]._id; // eslint-disable-line
                    }
                } else if (startsWith(key, 'năm cúng') && value) {
                    try {
                        dmy.y = Number.parseInt(value, 10);
                    } catch (error) {
                        Logger.debug('năm cúng không hợp lệ', error);
                    }
                } else if (startsWith(key, 'tháng cúng') && value) {
                    try {
                        dmy.m = Number.parseInt(value, 10);
                    } catch (error) {
                        Logger.debug('tháng cúng không hợp lệ', error);
                    }
                } else if (startsWith(key, 'ngày cúng') && value) {
                    try {
                        dmy.d = Number.parseInt(value, 10);
                    } catch (error) {
                        Logger.debug('ngày cúng không hợp lệ', error);
                    }
                } else if (startsWith(key, 'giờ cúng') && value && isString(value)) {
                    let giocung = value.toLowerCase();
                    if (giocung === 'tý') {
                        giocung = 'tí';
                    } else if (giocung === 'tị') {
                        giocung = 'tỵ';
                    }
                    ttcInfo.gioCung = giocung;
                }
            }
            if (!isEmpty(dmy)) ttcInfo.ngayCungAL = dmy;
            if (!isEmpty(ttcInfo)) {
                ttcInfo.hoGiaDinh = customerId;
                result.push([null, ttcInfo]);
            }
        }
    });
    return result;
};

const prepareChinhTien = (allChinhtien, anTangCT, customerId) => {
    // const translator = Translator.instance;
    const { dict } = Translator.instance;
    const ndcList = flattenDeep(Object.values(dict.nguoidungcung.dictByQn));
    return Promise.all(zip(allChinhtien, anTangCT).map(async ([ct, at]) => {
        if (ct.length > 0) {
            const xunghoId = dict.xungho['gia tiên'].dictByQn['vong linh'];
            const ctInfo = {
                xungHo: xunghoId[0]._id,
                hourOfDeath: 'cát',
                monthOfDeath: 'kim',
                dayOfDeath: 'cát'
            };
            // const diaChiAnTang = [];
            // Logger.log(ct);
            for (let i = 0; i < ct.length; i++) {
                const [key, value] = ct[i];
                if (key === 'người đứng cúng' && value && isString(value)) {
                    const ndc = ndcList.find(nc => nc.name === value.toLowerCase());
                    // Logger.log(ndc, value);
                    if (ndc) {
                        ctInfo.nguoiDungCung = ndc._id;
                    }
                } else if (endsWith(key, 'người mất') && value && isString(value)) {
                    ctInfo.properName = value.toLowerCase();
                } else if (startsWith(key, 'giới tính') && value) {
                    let genderId;
                    if (isString(value)) {
                        genderId = dict.gioitinh.dictByQn[value.toLowerCase()] || [{}];
                    } else if (isInteger(value)) {
                        genderId = dict.gioitinh.dictByQn[(value === 1 ? 'nam' : 'nữ')] || [{}];
                    }
                    if (genderId) ctInfo.gender = genderId[0]._id;
                } else if (startsWith(key, 'năm sinh') && value) {
                    try {
                        ctInfo.yearOfBirth = Number.parseInt(value, 10);
                    } catch (error) {
                        Logger.debug('năm sinh chính tiến không hợp lệ', error);
                    }
                } else if (startsWith(key, 'năm mất') && value) {
                    try {
                        ctInfo.yearOfDeath = Number.parseInt(value, 10);
                    } catch (error) {
                        Logger.debug('năm mất chính tiến không hợp lệ', error);
                    }
                } else if (startsWith(key, 'tháng mất') && value) {
                    ctInfo.monthOfDeath = `${value}`;
                } else if (startsWith(key, 'ngày mất') && value) {
                    ctInfo.dayOfDeath = `${value}`;
                } else if (startsWith(key, 'giờ mất') && value && isString(value)) {
                    let giomat = value.toLowerCase();
                    if (giomat === 'tý') {
                        giomat = 'tí';
                    } else if (giomat === 'tị') {
                        giomat = 'tỵ';
                    }
                    ctInfo.hourOfDeath = giomat;
                } else if (startsWith(key, 'tuần cúng') && value && isString(value)) {
                    const tc = dict.tuancung.dictByQn[value.toLowerCase()];
                    if (tc) {
                        ctInfo.tuanCung = tc[0]._id;
                    }
                }
                // else if (
                //     (startsWith(key, 'nghĩa trang')
                //         || startsWith(key, 'tỉnh thành')
                //         || startsWith(key, 'quận huyện')
                //         || startsWith(key, 'phường xã')
                //         || startsWith(key, 'địa chỉ nhỏ')
                //     ) && value) {
                //     diaChiAnTang.push(value);
                // }
            }
            // Logger.log(diaChiAnTang);
            // if (!isEmpty(diaChiAnTang)) {
            //     const diaChiItems = await translator.translateAddress(diaChiAnTang.reverse().join(' '));
            //     if (!isEmpty(diaChiItems)) {
            //         ctInfo.anTang = diaChiItems;
            //         ctInfo.anTangText = convertAddress(diaChiItems).qn;
            //     }
            // }allTinChu
            // Logger.debug('an tang ct', at);
            if (at) {
                const { diaChiItems, diachiText } = at;
                if (!isEmpty(diaChiItems)) {
                    ctInfo.anTang = diaChiItems;
                    ctInfo.anTangText = diachiText;
                }
            }
            ctInfo.hoGiaDinh = customerId;
            // Logger.log(ctInfo);
            return ([null, ctInfo]);
        }
    }));
};

const parseDMYGiatien = ngaymat => {
    const result = {};
    if (ngaymat) {
        const tokens = ngaymat.toString().trim().toLowerCase().split('');
        let buff = [];
        for (let i = tokens.length - 1; i >= 0; i--) {
            const token = tokens[i];
            if (token === 'n') {
                result.y = buff.reverse().join('');
                buff = [];
            } else if (token === 't') {
                result.m = buff.reverse().join('');
                buff = [];
            } else if (token === 'm') {
                result.d = buff.reverse().join('');
                buff = [];
            } else {
                buff.push(tokens[i]);
            }
        }
    }
    if (!isEmpty(result)) {
        const { d = '', m = '', y = '' } = result;
        return [d, m, y].filter(x => !!x).join('-');
    }
};

const prepareGiaTien = (allGiaTien, customerId) => {
    // const translator = Translator.instance;
    const { dict } = Translator.instance;
    return Promise.all(allGiaTien.map(gt => {
        const xungho = gt['xưng hô'];
        const ten = (gt['tên hiệu'] || '').toString().toLowerCase();
        const ngaymat = gt['ngày mất'];
        const diaChiAnTang = (gt['táng tại'] || '').toString().split(',').map(x => x.trim()).filter(x => x !== '');
        const xunghoId = dict.xungho['gia tiên'].dictByQn[(xungho || '').toString().toLowerCase()] || [{}];
        const giaTienInfo = {
            xungHo: xunghoId[0]._id,
            properName: ten,
            dateOfDeath: parseDMYGiatien(ngaymat),
            printable: true,
            hoGiaDinh: customerId,
        };
        if (!isEmpty(diaChiAnTang)) {
            // const diaChiItems = await translator.translateAddress(diaChiAnTang);
            const diaChiItems = diaChiAnTang.map(item => ({ diaChi: item }));
            if (!isEmpty(diaChiItems)) {
                giaTienInfo.anTang = diaChiItems;
                // giaTienInfo.anTangText = convertAddress(diaChiItems).qn;
            }
        }
        // Logger.log(xunghoId, ten, ngaymat);
        if (ten) {
            return ([
                null, giaTienInfo
            ]);
        }
        Logger.warn(`Bỏ qua gia tiên ${gt}`);
        return undefined;
    }));
};

const storeCustomer = async (customer, customerOrderNo, errorsTrack = {}) => {
    // const customer = customers.shift();
    errorsTrack.aggresiveCount++;
    // if (!customer) {
    //     return;
    // }
    // if (total - customers.length === 13) {
    //     Logger.log('debug here');
    // }
    const cacTinChu = customer[TIN_CHU_VA_GIA_QUYEN_STUB] || customer[TIN_CHU_GIA_QUYEN_STUB];
    const cacDiaChiCung = customer[CUSTOMER_ADDRESS_STUB];
    const cacThongtinCung = customer[THONG_TIN_CUNG_STUB];
    const cacGiaTien = customer[GIA_TIEN_STUB];
    const cacChinhTien = customer[CHINH_TIEN_STUB];
    const anTang = customer[AN_TANG_STUB];
    const cacTienMa = customer[TIEN_MA_STUB];
    const cacKinh = customer[TUNG_KINH_STUB];
    // let tinchuData;
    // let diachicungData;
    // let thongtincungData;
    // let giatienData;
    // let chinhtienData;

    const dcGiadinh = cacDiaChiCung[0].slice(0, -1).map(x => x[1].toString().trim()).reverse().join(', ');

    const khachhang = await addCustomer(undefined, dcGiadinh, `STT ${customer.excelOrderNo} nhập khẩu tự động bằng công cụ ngày ${new Date().toLocaleDateString('vi-VN')}`);
    const khId = khachhang._id;

    const tinchuData = prepareTinChu(cacTinChu, khId);

    const diachicungData = await prepareDiaChiCung(cacDiaChiCung, khId);

    const thongtincungData = prepareThongtinCung(cacThongtinCung, khId);

    const antangCT = await prepareAnTangTai(anTang);

    const chinhtienData = compact(await prepareChinhTien(cacChinhTien, antangCT, khId));

    const giatienData = compact(await prepareGiaTien(cacGiaTien, khId));

    if (!isEmpty(tinchuData)) {
        Logger.log('Saving tín chủ ...');
        try {
            await upsertTinChuMany(tinchuData);
        } catch (error) {
            Logger.error('Lỗi khi lưu thông tin danh sách tín chủ của hộ thứ', customerOrderNo, error);
            if (errorsTrack.tc === undefined) {
                errorsTrack.tc = {
                    count: 0,
                    log: []
                };
            }
            errorsTrack.tc.count++;
            errorsTrack.tc.log.push(customerOrderNo);
        }
    }

    if (!isEmpty(diachicungData)) {
        Logger.log('Saving địa chỉ cúng ...');
        try {
            await upsertDiaChiMany(diachicungData);
        } catch (error) {
            Logger.error('Lỗi khi lưu thông tin địa chỉ cúng của hộ thứ', customerOrderNo, error);
            if (errorsTrack.dc === undefined) {
                errorsTrack.dc = {
                    count: 0,
                    log: []
                };
            }
            errorsTrack.dc.count++;
            errorsTrack.dc.log.push(customerOrderNo);
        }
    }

    if (!isEmpty(thongtincungData)) {
        Logger.log('Saving thông tin cúng ...');
        // Logger.error(util.inspect(thongtincungData, false, null));
        try {
            await upsertThongtinCungMany(thongtincungData);
        } catch (error) {
            Logger.error('Lỗi khi lưu thông tin cúng của hộ thứ', customerOrderNo, error);
            if (errorsTrack.ttc === undefined) {
                errorsTrack.ttc = {
                    count: 0,
                    log: []
                };
            }
            errorsTrack.ttc.count++;
            errorsTrack.ttc.log.push(customerOrderNo);
        }
    }

    if (!isEmpty(chinhtienData)) {
        Logger.log('Saving chính tiến ...');
        // Logger.error(util.inspect(chinhtienData, false, null));
        try {
            await upsertChinhTienMany(chinhtienData);
        } catch (error) {
            Logger.error('Lỗi khi lưu thông tin chính tiến của hộ thứ', customerOrderNo, error);
            if (errorsTrack.ct === undefined) {
                errorsTrack.ct = {
                    count: 0,
                    log: []
                };
            }
            errorsTrack.ct.count++;
            errorsTrack.ct.log.push(customerOrderNo);
        }
    }

    if (!isEmpty(giatienData)) {
        Logger.log('Saving gia tiên ...');
        try {
            await upsertGiaTienMany(giatienData);
        } catch (error) {
            Logger.error('Lỗi khi lưu thông tin danh sách gia tiên của hộ thứ', customerOrderNo, error);
            if (errorsTrack.gt === undefined) {
                errorsTrack.gt = {
                    count: 0,
                    log: []
                };
            }
            errorsTrack.gt.count++;
            errorsTrack.gt.log.push(customerOrderNo);
        }
    }

    // Logger.log(`=== CURRENT REPORT === [${customerOrderNo}/${total}] Import xong khách hàng ${khachhang._id}`);

    // await storeCustomers(customers, total, errorsTrack);
};

const storeCustomers = async (customers, total, progress) => {
    const customer = customers.shift();
    if (!customer) {
        return;
    }
    const customerOrderNo = total - customers.length;
    await storeCustomer(customer, customerOrderNo, progress);
    Logger.info(`=== SỐ HỘ GĐ ĐÃ ĐƯỢC IMPORT === [${customerOrderNo}/${total}]`);
    await storeCustomers(customers, total, progress);
};

const updateNoicungDict = async (data) => {
    const nc = [];
    each(keys(data), sheetname => {
        const families = data[sheetname];
        const noicungName = families.map(family => {
            const cacThongtinCung = family[THONG_TIN_CUNG_STUB];
            return cacThongtinCung.map(ttc => {
                let ncName;
                each(ttc, ([k, v]) => {
                    if (k.startsWith('nơi cúng') && isString(v)) {
                        ncName = v.trim().toLowerCase() || null;
                        return false;
                    }
                });
                return ncName;
            });
        });
        nc.push(noicungName);
    });
    const setOfNcQn = uniq(compact(flattenDeep(nc)));
    const { dict } = Translator.instance;
    const availableNc = keys(dict.noicung.dictByQn);
    const ncToUpdated = differ(setOfNcQn, availableNc);
    Logger.log(`cần thêm mới ${ncToUpdated.length} nơi cúng vào từ điển`);
    for (let i = 0; i < ncToUpdated.length; i++) {
        const ncQn = ncToUpdated[i];
        const ngram = ncQn.split(/\s+/g).length;
        const ncNomSyllabels = await Translator.instance.translateText(ncQn, ngram); // eslint-disable-line
        const ncNom = ncNomSyllabels.map(x => x[1]).join('');
        await addNewNoicung(ncQn, ncNom, ncQn); // eslint-disable-line
        Logger.log(`thêm nơi cúng: ${ncQn} - ${ncNom} vào từ điển nơi cúng`);
    }
    commonUtils.notifyDicsChanged({ noicung: true });
    await Translator.instance.reloadDict();
};

const store2Mongodb = async (data, progress) => {
    if (mongo.getConnectionState() !== 'connnected') {
        Logger.warn('Chưa kết nối với database, vui lòng đợi giây lát để kết nối với database!');
        await initialize();
    }
    await updateNoicungDict(data);
    const promises = [];
    // const errorLogs = {};
    each(keys(data), sheetname => {
        // mảng các customer của sheet
        const customersInSheet = data[sheetname];
        if (customersInSheet.length) {
            Logger.info(`đang import dữ liệu của sheet ${sheetname} vào database!`);
        } else {
            Logger.warn(`sheet ${sheetname} rỗng!`);
        }
        progress.total += customersInSheet.length;
        promises.push(storeCustomers(customersInSheet, customersInSheet.length, progress));
    });

    await Promise.all(promises);
    // .then(
    //     () => {
    //         mongo.closeConnection();
    //     },
    //     err => {
    //         Logger.log(err);
    //         mongo.closeConnection();
    //     },
    // );

    return progress;
};

export const importData = async (filepath, progress) => {
    let xlsxFile = filepath;
    if (path.isAbsolute(xlsxFile)) {
        xlsxFile = path.resolve(xlsxFile);
    }
    const result = {};
    const wb = loadWorkbook(xlsxFile);
    const allSheetnames = getAvailableSheetNames(wb);
    each(allSheetnames, sheetname => {
        Logger.log(`đang xử lý sheet ${sheetname}`);
        const ws = loadSheet(wb, sheetname);
        const customersInSheet = parseWorkSheet(ws);
        const newCustomersInSheet = customersInSheet.filter((customer) => ((customer[TIN_CHU_GIA_QUYEN_STUB] || []).length !== 0 || (customer[TIN_CHU_VA_GIA_QUYEN_STUB] || []).length !== 0));
        result[sheetname] = newCustomersInSheet.reverse();
    });
    export2Json(result, `${xlsxFile}.json`);
    const logs = await store2Mongodb(result, progress);
    return logs;
};


class ImportData {
    constructor() {
        this.success = false;
        this.progress = {
            aggresiveCount: 0,
            total: 0,
        };
    }

    async _importData(filePath) {
        this.success = false;
        this.progress.aggresiveCount = 0;
        this.progress.total = 0;
        const result = await importData(filePath, this.progress);
        if (result) this.success = true;
    }

    _getStatus() {
        return {
            success: this.success, data: this.progress
        };
    }
}

export default new ImportData();


// /////////////// TEST ////////////////
// const fileName = process.argv[2];

// Logger.log({ fileName });

// const filePath = path.join(__dirname, `../tools/${fileName}.xlsx`);
// const progress = {
//     aggresiveCount: 0,
//     total: 0,
// };
// importData(filePath, progress).then(
//     (logs) => {
//         Logger.debug('thống kê lỗi', inspect(logs, false, null));
//         Logger.log('finished!');
//         mongo.closeConnection();
//     },
//     err => {
//         Logger.log(err);
//         mongo.closeConnection();
//     }
// );



// Logger.debug(parseDMYGiatien('m2t4n1290'));
// Logger.debug(parseDMYGiatien('n1290'));
// Logger.debug(parseDMYGiatien('m2t4'));
// Logger.debug(parseDMYGiatien('t4n1290'));
// Logger.debug(parseDMYGiatien('1290'));
