/**
 * Mô tả tên riêng của một người, tên riêng của một người (Việt Nam) sẽ cơ bản được tách thành 3 phần
 * - họ
 * - tên đệm (có thể có hoặc không)
 * - tên riêng
 * 
 * Model này sinh ra với mục đích là dùng trong các sub-document nên _id sẽ không được tạo, chú ý điều
 * này khi dùng model này.
 * 
 * - SUB-DOCUMENT
 */
import common from '../utils/common';

const mongoose = require('mongoose');

const { Schema } = mongoose;


const tenriengSchema = new Schema(
    {
        /**
         *  họ
         */
        surname: {
            type: String,
            // required: true,
            trim: true
        },

        /**
         * tên đệm
         */
        midname: {
            type: String,
            trim: true
        },

        /**
         *  tên riêng
         */
        lastname: {
            type: String,
            required: true,
            trim: true
        }
    },
    {
        /**
         * vì model này được dùng trong các sub-document nên việc tạo _id là không cần thiết (bỏ đi cho đỡ rối)
         */
        _id: false
    }
);

/**
 * Hỗ trợ thuộc tính virtual `fullname` để set/get tên riêng
 */
tenriengSchema.virtual('fullname')
    .set(function (fullname) {
        const [surname, midname, lastname] = common.parseProperNoun(fullname);
        this.surname = surname;
        this.lastname = lastname;
        if (midname) {
            this.midname = midname;
        }
    })
    .get(function () {
        return common.properName2Fullname(this);
    });

/**
 * Thuộc tính virtual `khongdau` mô tả tên riêng nhưng không có dấu tiếng Việt
 */
tenriengSchema.virtual('esIndexingValue')
    .get(function () {
        return this.fullname;
    });


export default mongoose.model('TenRieng', tenriengSchema);
