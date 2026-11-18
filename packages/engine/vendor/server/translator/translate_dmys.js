/**
 * Dịch ngày, tháng, năm, mùa sang chữ Nôm
 */
import isNaN from 'lodash/isNaN';
import { getYearCanChi } from 'licham/dist/lib/lunar';
import modelConst from '../constants/models';
import * as common from '../constants/common';


const dayLookupTable = modelConst.LOOKUP_TABLE_DAY;

const monthLookupTable = modelConst.LOOKUP_TABLE_MONTH;

const seasonLookupTable = modelConst.LOOKUP_TABLE_SEASON;

const hourLookupTable = modelConst.LOOKUP_TABLE_LUNAR_HOURS;

const canLookupTable = modelConst.LOOKUP_TABLE_CAN;

const chiLookupTable = modelConst.LOOKUP_TABLE_CHI;


const monthQnMapping = {
    1: common.THANG_1,
    2: common.THANG_2,
    3: common.THANG_3,
    4: common.THANG_4,
    5: common.THANG_5,
    6: common.THANG_6,
    7: common.THANG_7,
    8: common.THANG_8,
    9: common.THANG_9,
    10: common.THANG_10,
    11: common.THANG_11,
    12: common.THANG_12,
};


const dayQnMapping = {
    1: common.NGAY_1,
    2: common.NGAY_2,
    3: common.NGAY_3,
    4: common.NGAY_4,
    5: common.NGAY_5,
    6: common.NGAY_6,
    7: common.NGAY_7,
    8: common.NGAY_8,
    9: common.NGAY_9,
    10: common.NGAY_10,
    11: common.NGAY_11,
    12: common.NGAY_12,
    13: common.NGAY_13,
    14: common.NGAY_14,
    15: common.NGAY_15,
    16: common.NGAY_16,
    17: common.NGAY_17,
    18: common.NGAY_18,
    19: common.NGAY_19,
    20: common.NGAY_20,
    21: common.NGAY_21,
    22: common.NGAY_22,
    23: common.NGAY_23,
    24: common.NGAY_24,
    25: common.NGAY_25,
    26: common.NGAY_26,
    27: common.NGAY_27,
    28: common.NGAY_28,
    29: common.NGAY_29,
    30: common.NGAY_30,
};


/**
 * Dịch giờ âm lịch sang chữ Nôm
 * 
 * @param {string} alHour ví dụ tí, sửu, dần, ..., cát, lương, ...
 */
export function translateLunarHour(alHour) {
    return hourLookupTable[alHour] || alHour;
}

/**
 * Dịch mùa sang chữ Nôm
 * 
 * @param {string} season ví dụ xuân, hạ, thu, đông, ...
 */
export function translateSeason(season) {
    return seasonLookupTable[season] || season;
}


/**
 * Dịch tháng sang chữ Nôm, nếu `mode=hanviet` hoặc `mode=nom` thì trả về String, ngược lại
 * hàm trả về object __{hanviet, nom}__
 * 
 * @param {*} month string | number
 * @param {string} mode hanviet, nom, both
 */
export function translateMonth(month, mode = 'both') {
    const monthNum = Number.parseInt(month, 10);
    let hanvietValue;
    if (!isNaN(monthNum)) {
        if (monthNum < 1 || monthNum > 12) {
            throw new Error(`tháng phải nằm trong khoảng [1, 12], input=${month}`);
        }
        hanvietValue = monthQnMapping[monthNum];
    } else {
        hanvietValue = month;
    }
    const nomValue = monthLookupTable[hanvietValue] || hanvietValue;

    if (mode === 'hanviet') return hanvietValue;
    if (mode === 'nom') return nomValue;
    return {
        hanviet: hanvietValue, nom: nomValue
    };
}

export function translateYear(year, mode = 'both') {
    let [can, chi] = getYearCanChi(year).toLowerCase().split(/\s/, 2);
    switch (can) {
        case 'kỉ':
            can = common.CAN_KY;
            break;
        case 'quí':
            can = common.CAN_QUY;
            break;
        default:
            break;
    }
    switch (chi) {
        case 'tý':
            chi = common.CHI_TI;
            break;
        case 'tị':
            chi = common.CHI_TY;
            break;
        default:
            break;
    }
    const canNomValue = canLookupTable[can] || can;
    const chiNomValue = chiLookupTable[chi] || chi;
    if (mode === 'hanviet') return `${can} ${chi}`;
    if (mode === 'nom') return `${canNomValue} ${chiNomValue}`;
    return {
        hanviet: [can, chi],
        nom: [canNomValue, chiNomValue],
    };
}

/**
 * Dịch ngày sang chữ Nôm, nếu `mode=hanviet` hoặc `mode=nom` thì trả về String, ngược lại
 * hàm trả về object __{hanviet, nom}__
 * 
 * @param {*} day string | number
 * @param {string} mode hanviet, nom, both
 */
export function translateDay(day, mode = 'both') {
    const dayNum = Number.parseInt(day, 10);
    let hanvietValue;
    if (!isNaN(dayNum)) {
        if (dayNum < 1 || dayNum > 30) {
            throw new Error(`ngày phải nằm trong khoảng [1, 30], input=${day}`);
        }
        hanvietValue = dayQnMapping[dayNum];
    } else {
        hanvietValue = day;
    }
    const nomValue = dayLookupTable[hanvietValue] || hanvietValue;

    if (mode === 'hanviet') return hanvietValue;
    if (mode === 'nom') return nomValue;
    return {
        hanviet: hanvietValue, nom: nomValue
    };
}
