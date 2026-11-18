/**
 * Dịch can chi sang chữ Nôm
 */

import split from 'lodash/split';
import join from 'lodash/join';
import modelConst from '../constants/models';


const canLookupTable = modelConst.LOOKUP_TABLE_CAN;
const chiLookupTable = modelConst.LOOKUP_TABLE_CHI;


/**
 * Dịch can sang chữ Nôm, nếu không dịch được trả về nguyên giá trị đầu vào
 * 
 * @param {string} can 
 */
export function translateCan(can) {
    return canLookupTable[can] || can;
}

/**
 * Dịch chi sang chữ Nôm, nếu không dịch được trả về nguyên giá trị đầu vào
 * 
 * @param {string} chi
 */
export function translateChi(chi) {
    return chiLookupTable[chi] || chi;
}

/**
 * Dịch can chi sang chữ Nôm, nếu không dịch được trả về nguyên giá trị đầu vào
 * 
 * @param {string} canchi 
 */
export function translateCanChi(canchi) {
    const [can, chi] = split(canchi, ' ', 2);
    return join([translateCan(can), translateChi(chi)], '');
}

