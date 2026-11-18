/**
 * Các hàm tiện ích dùng trong các model
 */
import isArray from 'lodash/isArray';
import isEmpty from 'lodash/isEmpty';
import each from 'lodash/each';
import isString from 'lodash/isString';
import get from 'lodash/get';
import join from 'lodash/join';
import uniqWith from 'lodash/uniqWith';
import filter from 'lodash/filter';
import concat from 'lodash/concat';

const mongoose = require('mongoose');

/**
 * Validate và tự động chuyển đổi các item là string sang _ObjectId
 * 
 * Hàm này không thay đổi kiểu trả về của `arrObjectIds`, nếu giá trị truyền vào là *null*,
 * *object*, *array*, ... thì kết quả trả về vẫn y nguyên như kiểu của tham số truyền vào,
 * hàm chỉ thay đổi kiểu của phần từ của mảng (nếu tham số truyền vào là mảng)
 * 
 * Ví dụ _[string, string, objectId, ...] => [objectId, objectId, objectId, ...]_
 * 
 * @param {*} arrObjectIds 
 */
export const ensureArrObjectIds = (arrObjectIds) => {
    let objIds = arrObjectIds;
    if (isArray(arrObjectIds) && !isEmpty(arrObjectIds)) {
        objIds = [];
        each(arrObjectIds, (item) => {
            const oId = isString(item) ? mongoose.Types.ObjectId(item) : item;
            if (oId instanceof mongoose.Types.ObjectId) objIds.push(oId);
        });
        if (isEmpty(objIds)) objIds = undefined;
    }
    return objIds;
};

/**
 * Nếu giá trị tham số `oId` là kiểu string hàm sẽ tự động chuyển sang đổi và trả về kiểu _ObjectId_,
 * các kiểu khác hàm giữ nguyên và trả về đúng kiểu của tham số đã truyền vào.
 * 
 * @param {*} oId 
 */
export const ensureObjectId = (oId) => (isString(oId) ? mongoose.Types.ObjectId(oId) : oId);


/**
 * Kiểm tra xem có phải là ObjectId, nếu đúng trả về `true` ngược lại trả về `false`
 * 
 * @param {*} oId
 */
export const isMongoObjectId = oId => (oId instanceof mongoose.Types.ObjectId);


/**
 * Trích xuất các dữ liệu được người dùng modify, yêu cầu tham số truyền vào là một mảng các object 
 * (__[object]__), mỗi object phải chứa thuộc tính `propertyName` (ví dụ _areaUnit_, _location_, ...) 
 * và giá trị của mỗi một `propertyName` cũng phải là một mảng các object (__[object]__).
 * 
 * Mỗi object phải chứa tối thiếu 3 trường:
 * - _qn_
 * - _nom_
 * - _oid_ ObjectId của record mapping giữa qn và nom
 * - _modified_ (optional) dùng làm dấu hiệu nhận biết giá trị các giá trị qn, nom hoặc cả hai đã bị chỉnh sửa
 * 
 * Ví dụ đầu vào tham số `arrItems`
 * ```
 * [
 *   {
 *     areaUnit: [
 *       { // trường hợp này user không chỉnh sửa
 *         qn: 'ngách',
 *         nom: '𬤴',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'secondary',
 *         modified: false
 *       },
 *       ...
 *     ],
 *     location: [
 *       { // trường hợp này kết quả dịch bị sai và user có sửa lại kết quả => update
 *         qn: '13',
 *         nom: '十三',
 *         oid: '5ad49879d0886202e0ef6249',
 *         dic: 'master',
 *         modified: true
 *       },
 *       { // trường hợp này không dịch được và sau khi review thì user có chỉnh sửa kết quả => insert
 *         qn: 'toa',
 *         nom: '莎',
 *         oid: null,
 *         modified: true
 *       },
 *       ...
 *     ],
 *   },
 * ]
 * ```
 * 
 * Kết quả trả về của hàm là mảng luôn chứa 2 phần tử:
 * 1. __masterDict__ - là một object có cấu trúc như sau, chú ý key của object chính là id của phẩn tử tương ứng
 * trong mảng `arrItems`
 * 
 * ```
 *  {
 *    0: { // id gắn với id của mảng `arrItems` truyền vào
 *         qn: 'thập tam toa',
 *         nom: '十三莎',
 *         oid: '5ad49879d0886202e0ef6249',
 *         action: update|insert
 *       },
 *    3: { // id gắn với id của mảng `arrItems` truyền vào
 *         qn: 'thập tam toa',
 *         nom: '十三莎',
 *         oid: '5ad49879d0886202e0ef6249',
 *         action: update|insert
 *       },
 *    ...
 *  }
 * ```
 * 
 * 2. secondaryDict - là một mảng chứa các item (unique), các item này sẽ được insert/update vào từ điển thứ cấp,
 * cấu trúc của mỗi item bao gồm tất các attribute của element thuộc mỗi object trong mảng `arrItems` nhưng
 * được add thêm thuộc tính _action_ (mô tả hành động insert|update)
 * 
 * Ví dụ element của mảng `areaUnit` được add thêm thuộc tính _action_
 * ```
 * { 
 *   qn: 'ngách',
 *   nom: '𬤴',
 *   oid: null,
 *   dic: 'secondary',
 *   modified: true,
 *   action: 'insert' // item này sẽ được insert vào từ điển thứ cấp
 * },
 * ```
 * Hàm trả về __[masterDict, secondaryDict]__, nếu không có propertyName hàm trả về __[{ }, [ ]]__
 * 
 * @param {array} arrItems xem mô tả cấu trúc ở trên
 * @param {string} propertyName tên thuộc tính của mỗi phần tử thuộc mảng `arrItems`
 */
export const understandItemsModified = (arrItems, propertyName) => {
    // từ điển thứ cấp lưu các từ đơn âm tiết được update hoặc insert
    const secondaryDict = [];
    // từ điển chính lưu các từ được insert hoặc update
    const masterDict = {};

    each(arrItems, (item, idx) => {
        const arrElements = get(item, propertyName, []);

        // queue lưu các attribute được dùng để build từ loại, từ loại này sẽ được đưa vào một hoặc cả hai từ điển trên
        const arrQn = [];
        const arrNom = [];
        const arrOid = [];
        let addToMasterDic = false; // flag đánh dấu khi nào word được đưa vào từ điển master
        each(arrElements, element => {
            /*
             * mỗi element phải có tối thiếu các attribute:
             * - qn
             * - nom
             * - oid ObjectId
             * - dic hoặc là "master" hoặc là "secondary"
             * - modified (optional) flag dấu hiệu nhận biết attribute này đã bị chỉnh sửa hay chưa
             */
            const {
                qn, nom, oid, modified, dic
            } = element;
            arrQn.push(qn);
            arrNom.push(nom);
            arrOid.push(oid || null);

            // tại sao lại có điều kiện dic === 'secondary'
            // lấy ví dụ từ "con đường" thì từ "con" có trong từ điển master nhưng từ "đường"
            // lại chỉ có trong từ điển secondary, vậy giải pháp tốt nhất là thêm từ "con đường"
            // vào từ điển master
            if ((modified || dic === 'secondary') && qn !== nom) {
                addToMasterDic = true;
                if (dic === 'secondary' && modified) {
                    if (oid) {
                        element.action = 'update';
                    } else {
                        element.action = 'insert';
                    }
                    secondaryDict.push(element);
                }
            }
        });

        // các từ một âm tiết sẽ nhận một trong 2 action hoặc là update hoặc là insert
        // các từ > 1 âm tiết sẽ nhận hành động upsert
        const newOid = (arrOid.length === 1 && arrElements[0].dic === 'master') ? arrOid[0] : null;
        if ((newOid === null || addToMasterDic) && !isEmpty(arrQn) && !isEmpty(arrNom)) {
            masterDict[idx] = {
                qn: join(arrQn, ' '),
                nom: join(arrNom, ''), // FIXED: từ trong chữ Nôm không có dấu cách
                oid: newOid,
                action: (newOid !== null ? 'update' : 'upsert')
            };
        }
    });

    // lọc bỏ các phần tử duplicate trong từ điển thứ cấp
    const secondaryDictUpdate = filter(secondaryDict, item => item.action === 'update');
    const secondaryDictInsert = filter(secondaryDict, item => item.action === 'insert');

    const secondaryDictInsertNoDup = uniqWith(
        secondaryDictInsert,
        (elt1, elt2) => (elt1.qn === elt2.qn && elt1.nom === elt2.nom)
    );
    const secondaryDictUpdateNoDup = uniqWith(
        secondaryDictUpdate,
        (elt1, elt2) => (elt1.oid === elt2.oid && elt1.qn === elt2.qn && elt1.nom === elt2.nom)
    );

    const secondaryDictFinal = concat(secondaryDictUpdateNoDup, secondaryDictInsertNoDup);

    return {
        masterDict, // là một object {}
        secondaryDict: secondaryDictFinal // là một mảng []
    };
};
