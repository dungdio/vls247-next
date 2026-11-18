/**
 * Dịch số đếm từ dạng số sang chữ Nôm
 */
import isInteger from 'lodash/isInteger';
import join from 'lodash/join';
import reverse from 'lodash/reverse';
import map from 'lodash/map';
import isEmpty from 'lodash/isEmpty';
import filter from 'lodash/filter';
import modelConst from '../constants/models';
import * as common from '../constants/common';


const numericLookupTable = modelConst.LOOKUP_TABLE_NUMERIC;


const numericQnMapping = {
    1: common.NUMBER_1,
    2: common.NUMBER_2,
    3: common.NUMBER_3,
    4: common.NUMBER_4,
    5: common.NUMBER_5,
    6: common.NUMBER_6,
    7: common.NUMBER_7,
    8: common.NUMBER_8,
    9: common.NUMBER_9,
};

/**
 * Trả về tuple (phần dư, phần nguyên) của `a` đối với `b`
 * 
 * @param {integer} a 
 * @param {integer} b 
 */
const divmod = (a, b) => {
    const phannguyen = Math.floor(a / b);
    const phandu = a % b;
    return [phandu, phannguyen];
};


/**
 * Phân tích một số nguyên dương thành 1 chuỗi các giá trị sắp xếp theo đơn vị lớn dần
 * 
 * ví dụ 54321 sẽ được phần tích thành mảng [1,2,3,4,5]
 * 
 * @param {integer} number 
 */
const parseDecimal = (number) => {
    if (!isInteger(number)) {
        throw new Error(`${number} không phải là kiểu số nguyên (integer)`);
    }
    const result = [];
    let x = number;
    while (true) {
        const [phandu, phannguyen] = divmod(x, 10);
        result.push(phandu);
        if (phannguyen === 0) {
            break;
        }
        x = phannguyen;
    }
    return result;
};


/**
 * Dịch số đếm từ dạng số (integer) thành từ Hán-Việt hoặc Nôm
 * 
 * Nếu `mode=hanviet` hoặc `mode=nom` hàm trả về String, nếu `mode=both`
 * hàm trả về object __{hanviet, nom}__
 * 
 * Hàm bắn ra exception nếu tham số `number` truyền vào không phải là một số nguyên (integer)
 * 
 * @param {integer} number 
 * @param {string} mode _hanviet_, _nom_, _both_
 */
export default function translateNumeric(number, mode = 'both') {
    if (number < 1) {
        throw new Error('hàm chỉ có thể nhận vào số đếm từ 1 trở lên (>= 1)');
    }
    const values = parseDecimal(number);
    const result = [];
    for (let i = 0; i < values.length; i++) {
        const v = values[i]; // giá trị
        let unit = '';
        switch (i) {
            case 0:
                break;

            case 1:
                unit = v ? common.NUMBER_10 : '';
                break;

            case 2:
                unit = v ? common.NUMBER_BACH : '';
                break;

            case 3:
                unit = v ? `${common.NUMBER_10} ${common.NUMBER_BACH}` : '';
                break;

            case 4:
                unit = v ? common.NUMBER_VAN : '';
                break;

            default:
                unit = 'not-supported';
                break;
        }
        // nếu là hàng chục có giá trị là 1 thì bỏ qua không dịch để khi kết hợp với unit thì 
        // kết quả được dịch thành 'thập' thay vì 'nhất thập'
        const hvValue = ((i === 1 && v === 1) ? '' : numericQnMapping[v]) || '';
        const hanviet = `${hvValue} ${unit}`.trim();
        const nomValue = numericLookupTable[hvValue] || '';
        const nomUnit = numericLookupTable[unit] || '';
        const nom = `${nomValue}${nomUnit}`.trim();

        result.push({ hanviet, nom });
    }

    const reverseResult = reverse(result);
    const finalHanviet = join(
        // lọc những empty item nằm giữa danh sách dẫn đến khi join có thể xuất hiện nhiều dấu cách liền kề nhau
        filter(map(reverseResult, item => item.hanviet), item => !isEmpty(item)),
        ' '
    ).trim();
    const finalNom = join(map(reverseResult, item => item.nom), '').trim();

    if (mode === 'hanviet') {
        return finalHanviet;
    }
    if (mode === 'nom') {
        return finalNom;
    }
    return {
        hanviet: finalHanviet, nom: finalNom
    };
}
