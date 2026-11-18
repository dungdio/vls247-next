/**
 * Dịch tên riêng của người
 */
import isString from 'lodash/isString';

import common from '../utils/common';
import { translateTextEnhance } from './translate_text';


/**
 * Dịch tên người từ Quốc ngữ sang Nôm, hàm trả về mảng 3 phần tử _[ surname, midname, lastname ]_
 * ```
 * [ 
 *   [ // surname
 *     { 
 *       qn: 'trần', 
 *       nom: '陳', 
 *       found: true, 
 *       dic: 'master' 
 *     },
 *     ...
 *   ],
 *   [ // midname
 *     { 
 *       qn: 'văn', 
 *       nom: '文', 
 *       found: true, 
 *       dic: 'master' 
 *     },
 *     ...
 *   ],
 *   [ // lastname
 *     { 
 *       qn: 'đại', 
 *       nom: '大', 
 *       found: true, 
 *       dic: 'master' 
 *     },
 *     ...
 *   ] 
 * ]
 * ```
 * Trường hợp hàm trả về 
 * ```
 * [ 
 *   null, // surname
 *   null, // midname
 *   [ // lastname
 *     { 
 *       qn: 'đại', 
 *       nom: '大', 
 *       found: true, 
 *       dic: 'master' 
 *     },
 *     ...
 *   ] 
 * ]
 * ```
 * vẫn có thể xẩy ra do dữ liệu đầu vào không cung cấp thông tin về surname và midname
 * 
 * Hàm luôn luôn trả về mảng có 3 phần tử __[ surname , midname, lastname ]__
 * 
 * @param {*} properName string | [surname, midname, lastname]
 * @param {*} hotenDict từ điển họ tên
 * @param {*} dicQnNom từ điển Quốc ngữ - Nôm 1 âm tiết
 */
export default function translateProperName(properName, hotenDict, dicQnNom) {
    let surname;
    let midname;
    let lastname;
    const hoDict = hotenDict['họ'];
    const tenDict = hotenDict['tên'];
    if (isString(properName)) {
        [surname, midname, lastname] = common.parseProperNoun(properName);
    } else {
        [surname, midname, lastname] = properName;
    }
    let surnameTranslated = null;
    let midnameTranslated = null;
    let lastnameTranslated = null;
    if (surname) {
        surnameTranslated = translateTextEnhance(surname, hoDict, dicQnNom || tenDict, 2);
    }
    if (midname) {
        midnameTranslated = translateTextEnhance(midname, tenDict, dicQnNom || hoDict, 3);
    }
    if (lastname) {
        lastnameTranslated = translateTextEnhance(lastname, tenDict, dicQnNom || hoDict, 2);
    }
    return [surnameTranslated, midnameTranslated, lastnameTranslated];
}
