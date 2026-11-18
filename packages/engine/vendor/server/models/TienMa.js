/**
 * Tiến mã, mô tả tên mã kèm số lượng dùng để tiến cúng, thông thường model này sẽ được dùng để tạo mảng
 * các tiến mã.
 * 
 * Model này sinh ra với mục đích là dùng trong các sub-document nên _id sẽ không được tạo, chú ý điều
 * này khi dùng model này.
 * 
 * - SUB-DOCUMENT
 */
import each from 'lodash/each';
import { ensureObjectId } from '../utils/model';

const mongoose = require('mongoose');

const { Schema } = mongoose;


const tienmaSchema = new Schema(
    {
        /**
         * tên mã
         */
        tenMa: {
            type: Schema.Types.ObjectId,
            ref: 'TenMa'
        },

        /**
         * đơn vị mã
         */
        donviMa: {
            type: Schema.Types.ObjectId,
            ref: 'DonViMa'
        },

        /**
         * số lượng
         */
        amount: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    {
        /**
         * dùng cho sub-document
         */
        _id: false
    }
);


/**
 * Tạo mới một instance TienMa, instance này sẽ được dùng kèm với ChinhTien hoặc GiaTien để có thể
 * lưu vào DB.
 * 
 * @param {*} tenMaOid string | ObjectId
 * @param {*} dvMaOid string | ObjectId
 * @param {number} amount 
 */
export function createTienMa(tenMaOid, dvMaOid, amount = 0) {
    const tenMa = ensureObjectId(tenMaOid);
    const donviMa = ensureObjectId(dvMaOid);
    return {
        tenMa, donviMa, amount
    };
}


/**
 * Tạo mảng các tiến mã, đầu vào yêu cầu là một mảng mà mỗi phẩn tử là một tuple có 3 phần tử như sau:
 * - tên mã Oid: ObjectId của tên mã
 * - đơn vị mã Oid: ObjectId của đơn vị mã
 * - amount: số lượng tên mã ứng với đơn vị mã, trường này nếu thiếu thì được hiểu là amount = 0
 * 
 * Nếu phần tử của mảng có tên mã hoặc đơn vị mã là null, undefined hoặc empty string thì phần tử đấy
 * sẽ bị bỏ qua.
 * 
 * @param {array} cactienma mỗi phần tử là một mảng 3 phần tử __[ tênmãOid, đơnvịmãOid, amount? ]__, nếu amount
 *                          bị thiếu thì sẽ tự động hiểu là amount=0
 */
export function makeCacTienMa(cactienma) {
    const result = [];
    each(cactienma, item => {
        const [tmOid, dvmOid, amount] = item;
        if (tmOid && dvmOid) {
            result.push(createTienMa(tmOid, dvmOid, amount || 0));
        }
    });
    return result;
}


export default mongoose.model('TienMa', tienmaSchema);
