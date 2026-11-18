/**
 * Bộ kinh, mô tả kinh kèm số lượng dùng để tiến cúng, thông thường model này sẽ được dùng để tạo mảng
 * các bộ kinh.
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


const kinhtritungSchema = new Schema(
    {
        kinhTriTung: {
            type: Schema.Types.ObjectId,
            ref: 'KinhTriTung'
        },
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
 * Tạo mới một đối tượng BoKinh, đối tượng này cần dùng kèm với ChinhTien hoặc GiaTien để có thể lưu vào DB
 * 
 * @param {*} kinhOid string | ObjectId
 * @param {*} amount mặc định là 0
 */
export function createBoKinh(kinhOid, amount = 0) {
    const kinhTriTung = ensureObjectId(kinhOid);
    return {
        kinhTriTung, amount
    };
}


/**
 * Tạo mảng các bộ kinh, mỗi phần tử của mảng phải là một tuple như sau:
 * - bokinhOid: ObjectId của bộ kinh
 * - amount: số lượng bộ kinh, nếu trường này thiếu thì tự hiểu amount = 0
 * 
 * Hàm sẽ bỏ qua phần tử nào của mảng mà bokinhOid là null, undefined hoặc empty string
 * 
 * @param {array} cacbokinh 
 */
export function makeCacBoKinh(cacbokinh) {
    const result = [];
    each(cacbokinh, item => {
        const [bokinhOid, amount] = item;
        if (bokinhOid) result.push(createBoKinh(bokinhOid, amount || 0));
    });
    return result;
}


export default mongoose.model('BoKinh', kinhtritungSchema);
