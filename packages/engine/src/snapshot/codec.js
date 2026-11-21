/*
 * Snapshot codec — mã hoá dữ liệu render thành JSON thuần và khôi phục lại.
 *
 * Vì sao cần: snapshot phải lưu được (JSON) và đọc lại cho ra hành vi render y hệt lần đầu.
 * Quy ước (v1):
 *   - ObjectId            -> chuỗi hex 24 ký tự (isObjectRef vẫn nhận ra tham chiếu chưa populate)
 *   - Date                -> { $date: ISO-8601 }
 *   - Buffer/Uint8Array   -> { $buffer: base64 }
 *   - RegExp              -> { $regex: nguồn, $flags }
 *   - undefined/NaN/±Inf  -> { $special: 'undefined' | 'NaN' | 'Infinity' | '-Infinity' }
 *   - mảng/object thường  -> đệ quy
 */
import { toPlain } from '../../vendor/server/data/helpers';

const HEX24 = /^[0-9a-f]{24}$/i;

/**
 * Document -> object thuần, **kèm virtual** (`properName.fullname`, `diaChi.dc`…).
 * Vì sao khác `toPlain`: JSDoc ở helpers giữ đúng ngữ nghĩa `toObject()` của code legacy,
 * còn snapshot phải mang theo cả giá trị virtual thì render lại mới ra cùng kết quả.
 */
const materialize = value => {
    if (!value) return value;
    if (typeof value.toObject === 'function') return value.toObject({ virtuals: true });
    return toPlain(value);
};

export const encode = (value, seen = new WeakSet()) => {
    if (value === undefined) return { $special: 'undefined' };
    if (value === null) return null;
    const type = typeof value;
    if (type === 'number') {
        if (Number.isNaN(value)) return { $special: 'NaN' };
        if (!Number.isFinite(value)) return { $special: value > 0 ? 'Infinity' : '-Infinity' };
        return value;
    }
    if (type === 'string' || type === 'boolean') return value;
    if (type === 'bigint') return { $bigint: value.toString() };
    if (type === 'function') return { $special: 'undefined' };

    if (value instanceof Date) return { $date: value.toISOString() };
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
        return { $buffer: Buffer.from(value).toString('base64') };
    }
    if (value instanceof RegExp) return { $regex: value.source, $flags: value.flags };

    // ObjectId (bson v1/v4) và mọi object có toHexString
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (value._bsontype === 'ObjectID' || value._bsontype === 'ObjectId') return String(value);

    const plain = materialize(value);
    // theo dõi theo object GỐC: materialize() tạo bản sao nên so identity trên bản sao sẽ không bắt vòng
    if (seen.has(value)) throw new Error('snapshot: dữ liệu có tham chiếu vòng (circular) — không hỗ trợ');
    seen.add(value);
    let out;
    if (Array.isArray(plain)) {
        out = plain.map(item => encode(item, seen));
    } else if (plain instanceof Map) {
        out = { $map: [...plain.entries()].map(([k, v]) => [encode(k, seen), encode(v, seen)]) };
    } else {
        out = {};
        for (const [key, item] of Object.entries(plain)) {
            // bỏ ruột mongoose nếu lọt vào (không mang ngữ nghĩa render)
            if (key === '$__' || key === '$isNew' || key === '_doc' || key === 'activePaths'
                || key === 'errors' || key === '$locals') continue;
            out[key] = encode(item, seen);
        }
    }
    seen.delete(value);
    return out;
};

export const decode = value => {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(decode);
    if ('$date' in value) return new Date(value.$date);
    if ('$buffer' in value) return Buffer.from(value.$buffer, 'base64');
    if ('$regex' in value) return new RegExp(value.$regex, value.$flags || '');
    if ('$bigint' in value) return BigInt(value.$bigint);
    if ('$special' in value) {
        if (value.$special === 'undefined') return undefined;
        if (value.$special === 'NaN') return NaN;
        if (value.$special === 'Infinity') return Infinity;
        return -Infinity;
    }
    if ('$map' in value) return new Map(value.$map.map(([k, v]) => [decode(k), decode(v)]));
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = decode(item);
    return out;
};

/** tiện cho test: chuỗi JSON -> object -> JSON, đảm bảo không mất dữ liệu */
export const assertJsonSafe = snapshot => {
    const text = JSON.stringify(snapshot);
    if (text === undefined) throw new Error('snapshot không serialize được');
    return JSON.parse(text);
};

export const isHexId = value => typeof value === 'string' && HEX24.test(value);
