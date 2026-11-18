/**
 * Translate một đoạn text bất kì
 */
import each from 'lodash/each';
import isEmpty from 'lodash/isEmpty';
import join from 'lodash/join';
import Dictionary from './dict';


/**
 * Dịch văn bản theo phương pháp ngram
 * 
 * Hàm trả về mảng như sau
 * ```
 * [
 *   [
 *     qn, // -> từ gốc
 *     nom, // -> từ được dịch, nếu không tìm thấy thì nom=qn
 *     found, //-> true nếu có trong từ điển, ngược lại thì false
 *     oid, // objectId của record có liên kết giữa qn và nom hoặc null nếu found=false
 *   ],
 *   ...
 * ]
 * ```
 * Nếu không dịch được hàm trả về mảng rỗng __[ ]__
 * 
 * @param {string} text văn bản cần dịch
 * @param {Dictionary} dict từ điển để dịch (yêu cầu có thuộc tính `nom`)
 * @param {number} maxSylables mặc định là 3
 */
export default function translateText(text, dict, maxSylables = 3) {
    if (!(dict instanceof Dictionary)) {
        throw new Error('từ điển dùng để dịch phải là instance của Dictionary (translator/dict.js)');
    }
    const result = [];
    let pos = 0; // vị trí bắt đầu dịch
    // const seeds = words(text.toLowerCase()); // lỗi khi dịch "745a" thành "745" và "a"
    const seeds = (text && text.trim()) ? text.trim().toLowerCase().split(/\s+/g) : [];
    while (true) {
        const words = seeds.slice(pos, pos + maxSylables); // các từ cần phải dịch
        if (isEmpty(words)) {
            break;
        }
        for (let i = maxSylables; i >= 1; i--) {
            const termQn = join(words.slice(0, i), ' ');
            const candidates = dict.lookupByQn(termQn);
            if (!isEmpty(candidates)) {
                pos += i; // next pos to translate after then
                result.push([termQn, candidates[0].nom, true, candidates[0]._id]); // [qn, nom, true, oid] -> từ này có trong từ điển
                break;
            } else if (i === 1) {
                // không dịch được từ này
                result.push([termQn, termQn, false, null]);
                pos += 1;
            }
        }
    }
    return result;
}


/**
 * Dịch văn bản bằng việc kết hợp 2 từ điển chính và thứ cấp
 * 
 * Kết quả trả về mảng có cấu trúc như ví dụ sau
 * 
 * ```
 * [
 *  {
 *    qn: 'Quốc ngữ',
 *    nom: '語语',
 *    found: true,
 *    dic: 'master', // kết quả tìm thấy ở từ điển chính
 *    oid: 5ad49879d0886202e0ef6249
 *  },
 *  {
 *    qn: 'Quốc ngữ 1',
 *    nom: '語语一',
 *    found: true,
 *    dic: 'secondary', // kết quả tìm thấy ở từ điển phụ
 *    oid: 5ad49879d0886202e0ef6249
 *  },
 *  {
 *    qn: 'Quc ng',
 *    nom: 'Quc ng',
 *    found: false, // không tìm thấy ở từ điển nào
 *    oid: null
 *  },
 *  ...
 * ]
 * ```
 * Nếu không dịch được hàm trả về mảng rỗng __[ ]__
 * 
 * @param {string} text 
 * @param {*} masterDict từ điển chính
 * @param {*} secondaryDict từ điển thứ cấp
 * @param {number} maxSylables mặc định là 3
 */
export function translateTextEnhance(text, masterDict, secondaryDict, maxSylables = 3) {
    // dịch bằng từ điển chính
    const masterTranslation = translateText(text, masterDict, maxSylables);
    const result = [];
    each(masterTranslation, item => {
        const [qn, nom, found, oid] = item;
        if (!found && masterDict !== secondaryDict) {
            // thử với từ điển thứ cấp
            const secondaryTranslation = translateText(qn, secondaryDict, maxSylables);
            each(secondaryTranslation, item => {
                const [qn, nom, found, oid] = item;
                result.push({
                    qn, nom, found, dic: 'secondary', oid
                });
            });
        } else {
            result.push({
                qn, nom, found, dic: 'master', oid
            });
        }
    });
    return result;
}
