/**
 * Cấu trúc từ điển cơ sở của VLS, cấu trúc này cơ bản sẽ phải có trường *qn* và *nom*. Các bảng kế thừa
 * cấu trúc này là các bảng chứa dữ liệu cần dùng khi thực hiện tác vụ dịch từ Quốc ngữ sang Nôm.
 */
import constants from '../constants/models';
import Logger from '../utils/Logger';

const mongoose = require('mongoose');

const { Schema } = mongoose;


const options = {
    discriminatorKey: '__t',
    collation: {
        locale: 'vi@collation=traditional',
        strength: 1, // so sánh string bỏ qua diacritics, ví dụ Tú và Tu là như nhau
        caseLevel: true, // sắp xếp string không tính đến hoa thường, ví dụ "A a B b" thay vì "a b A B" (chỉ có ý nghĩa khi strength < 3)
        normalization: true, // chuẩn hóa Unicode
        numericOrdering: true, // sắp xếp "số_10" ra sau "số_2" thay vì "số_2" đứng sau "số_10"
    },
    useNestedStrict: true,
    timestamps: {
        updatedAt: 'latestModified'
    },
    collection: 'BaseDict', // tất cả các models kế thừa từ class schema VlsDictBaseSchema phải dùng tên collection này
    // toObject: { // thiết lập này sẽ gây conflict với thuộc tính select trong hàm populate
    //     getters: true,
    //     minimize: false,
    //     versionKey: true
    // },
    toJSON: {
        getters: true,
        minimize: true,
        versionKey: false
    }
};


const vlsDictBaseSchema = new Schema({
        /**
         * chữ Quốc Ngữ
         */
        qn: {
            type: String,
            required: true,
            alias: 'quocNgu',
            trim: true,
        },

        /**
         * chữ Nôm
         */
        nom: {
            type: String,
            required: true,
            trim: true,
        },

        /**
         * field này đánh dấu dữ liệu này là nguyên bản hay do user thêm vào hoặc chỉnh sửa, mục đích
         * của trường dữ liệu này là để phân biệt cùng một kiểu dữ liệu thì dữ liệu đầy là
         * - seal: nguyên bản, dữ liệu builtin
         * - customize: do người dùng chỉnh sửa trong quá trình sử dụng phần mềm
         * - null: dùng cho loại dữ liệu không dùng để dịch từ Quốc ngữ sang Nôm (có vẻ như dư thừa giá trị này :D)
         */
        origin: {
            type: String,
            enum: constants.ORIGIN_KIND,
            default: null
        },

        /**
         *  dữ liệu này đang được active
         */
        active: {
            type: Boolean,
            default: true
        }
    }, options);


vlsDictBaseSchema.index({
    active: -1,
    origin: 1,
    latestModified: -1,
}, {
    background: true
});
vlsDictBaseSchema.index({
    active: -1,
    latestModified: -1,
});
vlsDictBaseSchema.index({ latestModified: -1 });

const VlsModelBase = mongoose.model('VlsModelBase', vlsDictBaseSchema);

VlsModelBase.on('index', function (error) {
    if (error) {
        Logger.error('Lỗi xẩy khi đánh index collection', VlsModelBase.collection.name, error);
    }
});

export default VlsModelBase;
