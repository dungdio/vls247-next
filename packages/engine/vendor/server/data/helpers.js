/*
 * Helper cho lớp dữ liệu thuần (plain-data) — KHÔNG import mongoose.
 *
 * Vì sao: render core phải chạy được trên snapshot JSON đã round-trip, nên không được phụ thuộc
 * `instanceof mongoose.Types.ObjectId` hay `Document#toObject()`.
 */

/** object trông giống ObjectId (bson v1 `ObjectID`, bson v4 `ObjectId`) */
const isObjectIdInstance = value => Boolean(value)
    && typeof value === 'object'
    && (value._bsontype === 'ObjectID' || value._bsontype === 'ObjectId');

/**
 * Giá trị này còn là "tham chiếu chưa populate" chứ không phải document đã resolve?
 * Dùng thay cho `x instanceof mongoose.Types.ObjectId` trong code legacy: đúng cả khi dữ liệu
 * đã đi qua JSON (id thành chuỗi hex 24 ký tự).
 */
export const isObjectRef = value => isObjectIdInstance(value)
    || (typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value));

/**
 * Document | subdocument -> object thường (bản sao nông, giống `Document#toObject()`);
 * object thường giữ nguyên ngữ nghĩa "bản sao" nên không mutate snapshot đầu vào.
 */
export const toPlain = value => {
    if (!value) return value;
    if (typeof value.toObject === 'function') return value.toObject();
    // mảng phải giữ nguyên là mảng (spread `{...array}` sẽ biến thành object)
    if (Array.isArray(value)) return value.map(item => (item && typeof item === 'object' ? toPlain(item) : item));
    return { ...value };
};
