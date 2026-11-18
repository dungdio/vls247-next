const mongoose = require('mongoose');

const { Schema } = mongoose;


const dateSchema = new Schema(
    {
        day: {
            type: String,
            // required: true,
            trim: true
        },
        month: {
            type: String,
            trim: true
        },
        year: {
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
// dateSchema.virtual('fullname')
//     .set(function (date) {
//         const date1 = new Date(date);
//         const newDate = {};
//         newDate.year = date1.getFullYear();
//         newDate.month = date1.getMonth() + 1;
//         newDate.day = date1.getDate();

//         const [surname, midname, lastname] = common.parseProperNoun(fullname);
//         this.surname = surname;
//         this.lastname = lastname;
//         if (midname) {
//             this.midname = midname;
//         }
//     })
//     .get(function () {
//         return common.properName2Fullname(this);
//     });

/**
 * Thuộc tính virtual `khongdau` mô tả tên riêng nhưng không có dấu tiếng Việt
 */
// dateSchema.virtual('esIndexingValue')
//     .get(function () {
//         return this.fullname;
//     });


export default mongoose.model('Date', dateSchema);
