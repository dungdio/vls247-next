/*
 * Recorder / replay cho render snapshot.
 *
 * `createRecorder(source)` bọc các loader của repository: loader nào được gọi thì ghi lại đúng kết
 * quả đó (đã encode JSON) và **trả bản plain đã decode** cho render core. Nhờ vậy MỘT lần render vừa
 * tạo output thật, vừa tạo snapshot đầy đủ, và render core chỉ thấy dữ liệu thuần (không Document).
 *
 * `snapshotLoaders(records)` phát lại y nguyên các lần đọc đó: không DB, không truy vấn; thiếu khoá
 * thì báo lỗi rõ ràng thay vì trả undefined.
 */
import { encode, decode } from './codec';

export const LOADER_NAMES = [
    'settings', 'longso', 'liemLuatConfig', 'customer', 'tinchu', 'diaChiCung',
    'thongTinCung', 'chinhTien', 'giaTien', 'thayCung', 'countPrintable',
];

export class SnapshotMissingError extends Error {
    constructor(key) {
        super(`snapshot thiếu dữ liệu: ${key}`);
        this.name = 'SnapshotMissingError';
        this.key = key;
    }
}

/**
 * Chuẩn hoá id bất kể caller truyền gì: chuỗi, số, ObjectId, Document đã populate, hay object
 * `{ _id }`. Nhờ vậy khoá ghi và khoá phát lại luôn trùng nhau (kể cả sau JSON round-trip, khi
 * ObjectId đã thành chuỗi hex).
 */
const normalizeId = (value) => {
    if (value === undefined || value === null) return '';
    const type = typeof value;
    if (type === 'string' || type === 'number' || type === 'bigint') return String(value);
    if (type !== 'object') return String(value);
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (value._bsontype === 'ObjectID' || value._bsontype === 'ObjectId') return String(value);
    if (value._id !== undefined) return normalizeId(value._id);
    return JSON.stringify(value);
};

/** khoá định danh của từng lần đọc */
export const recordKey = (name, args) => {
    const id = args && args.length ? normalizeId(args[0]) : '';
    return id ? `${name}:${id}` : name;
};

export const createRecorder = (source) => {
    const records = {};
    const loaders = {};

    for (const name of LOADER_NAMES) {
        loaders[name] = async (...args) => {
            const encoded = encode(await source[name](...args));
            records[recordKey(name, args)] = encoded;
            // trả bản plain: render core không được thấy Document/mongoose Query
            return decode(encoded);
        };
    }
    return { loaders, records };
};

export const snapshotLoaders = (records) => {
    const loaders = {};
    for (const name of LOADER_NAMES) {
        loaders[name] = async (...args) => {
            const key = recordKey(name, args);
            if (!Object.prototype.hasOwnProperty.call(records, key)) throw new SnapshotMissingError(key);
            return decode(records[key]);
        };
    }
    return loaders;
};
