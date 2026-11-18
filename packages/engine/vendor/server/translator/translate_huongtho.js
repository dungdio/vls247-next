/**
 * Dịch hưởng thọ sang chữ Nôm
 */

import modelConst from '../constants/models';


const huongthoLookupTable = modelConst.LOOKUP_TABLE_HUONG_THO;


/**
 * Dịch hưởng thọ sang chữ Nôm, nếu không dịch được trả về nguyên giá trị đầu vào
 * 
 * @param {string} huongtho
 */
export default function translateHuongTho(huongtho) {
    return huongthoLookupTable[huongtho] || huongtho;
}
