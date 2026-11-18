/**
 * Dịch bàng động sang chữ Nôm
 */

import modelConst from '../constants/models';


const bangdongLookupTable = modelConst.LOOKUP_TABLE_BANG_DONG;


/**
 * Dịch bàng động sang chữ Nôm, nếu không dịch được trả về nguyên giá trị đầu vào
 * 
 * @param {string} bangdong
 */
export default function translateBangDong(bangdong) {
    return bangdongLookupTable[bangdong] || bangdong;
}
