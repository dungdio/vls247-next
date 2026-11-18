/**
 * Định nghĩa cấu trúc dữ liệu từ điển phục vụ tác vụ tra cứu
 */
import pick from 'lodash/pick';
import isArray from 'lodash/isArray';
import each from 'lodash/each';

class Dictionary {
    /**
     * Build từ điển từ mảng `items` đầu vào, khóa của từ điển sẽ build được xác định dựa vào giá trị
     * của khóa của mỗi phần tử thuộc mảng `items` thông qua `key`, ví dụ mảng `items` có phần tử là
     * _{ qn: 'quốc ngữ', ...}_, nếu giá trị của _key="qn"_ thì khóa của phần tử này thuộc từ điển sẽ
     * build sẽ là _"quốc ngữ"_
     * 
     * @param {array} items 
     * @param {string} key mặc định là `qn`
     */
    constructor(items, key = 'qn') {
        if (!isArray(items)) {
            throw new Error('từ điển phải được build với một danh sách (array) các dữ kiện đầu vào');
        }
        this._dictByQn = {}; // đúng ra phải đặt tên là _dictByKey, Qn chỉ là 1 trường hợp phổ biến của Key
        this._dictByOid = {};
        this.parse(items, key);
    }

    parse(items, key) {
        each(items, item => {
            /**
             * build từ điển theo giá trị của key, ví dụ {qn: 'quốc ngữ', nom: 'nôm', _id: ObjectId(...)}
             * nếu key = 'qn' sẽ được build thành từ điển
             * { 
             *   'quốc ngữ': [{qn: 'quốc ngữ', nom: 'nôm', _id: ObjectId(...)}, ...],
             *   ...
             * }
             */
            const keyValue = item[key];
            let dictByQnEntry = this._dictByQn[keyValue];
            if (dictByQnEntry === undefined) {
                dictByQnEntry = [];
                this._dictByQn[keyValue] = dictByQnEntry;
            }
            dictByQnEntry.push(item);
            // parse và build từ điển có key là ObjectId
            const { _id } = item;
            this._dictByOid[String(_id)] = item;
        });
    }

    /**
     * Hàm trả về mảng các entries có liên kết với từ `qn`
     * 
     * Kết quả luôn trả về một mảng (array)
     * 
     * Ví dụ kết quả trả về khi truy vấn từ _trần_
     * ```
     * [ 
     *   { 
     *     _id: 5acdb680ada49602d48b405e,
     *     qn: 'trần',
     *     nom: '陳',
     *     latestModified: 2018-04-11T07:17:20.719Z 
     *   },
     *   ...
     * ]
     * ```
     * 
     * @param {string} qn 
     * @returns mảng các object hoặc empty array nếu không tìm thấy
     */
    lookupByQn(qn) {
        return this._dictByQn[qn] || [];
    }

    /**
     * Hàm trả về entry (là một object) có liên kết với từ `oid`
     *
     * Kết quả luôn trả về objet chứa thông tin từ điển hoặc `null` nếu không tìm thấy `oid`
     * 
     * Ví dụ khi truy vấn từ có oid _5acdb680ada49602d48b405e_
     * ```
     * { 
     *   _id: 5acdb680ada49602d48b405e,
     *   qn: 'trần',
     *   nom: '陳',
     *   latestModified: 2018-04-11T07:17:20.719Z 
     * }
     * ```
     * 
     * @param {*} oid string hoặc ObjectId
     * @returns object hoặc null nếu không tìm thấy
     */
    lookupByOid(oid) {
        const obj = this._dictByOid[String(oid)];
        if (obj) {
            return pick(obj, ['_id', 'qn', 'nom', 'latestModified']);
        }
        return null;
    }

    get dictByQn() {
        return this._dictByQn;
    }

    get dictByOid() {
        return this._dictByOid;
    }

    /**
     * Tổng số entries của từ điển load được từ database
     */
    get totalEntries() {
        return Object.keys(this.dictByOid).length;
    }
}


export default Dictionary;
