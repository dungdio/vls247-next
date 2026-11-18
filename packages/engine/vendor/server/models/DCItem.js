const mongoose = require('mongoose');

const { Schema } = mongoose;


const dcItemSchema = new Schema(
    {
        dvhc: {
            type: String,
            trim: true
        },

        /**
         *  tên riêng
         */
        diaChi: {
            type: String,
            // required: true,
            trim: true
        },

        /**
         * Cờ đánh dấu phần tử nào của mảng `diachi` nên được flip
         */
        flipFlags: {
            type: Boolean,
            default: false,
        },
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
dcItemSchema.virtual('dc')
    .get(function () {
        return `${this.dvhc || ''} ${this.diaChi || ''}`.trim();
    });

/**
 * Thuộc tính virtual `khongdau` mô tả tên riêng nhưng không có dấu tiếng Việt
 */
dcItemSchema.virtual('esIndexingValue')
    .get(function () {
        return this.dc;
    });


export default mongoose.model('DCItem', dcItemSchema);
