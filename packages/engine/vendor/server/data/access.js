/**
 * SEAM DỮ LIỆU của engine (file duy nhất thêm vào vendor).
 *
 * Engine render chỉ cần 13 hàm đọc dữ liệu. Mặc định chúng trỏ vào legacy models
 * (mongoose toàn cục), nhưng caller có thể thay bằng `setAccess({...})` — ví dụ bản
 * đọc từ render-store, hoặc bản cache trong RAM. Engine core (packages/engine/src)
 * không tự mở kết nối nào.
 *
 * Nguyên tắc: hàm thay thế phải trả về thứ mà renderls dùng được — thường là
 * mongoose Query (có .select/.where/.lean/.exec) hoặc Document có method
 * (translateXungHo, translateAddress, ...). Xem packages/engine/src/access/models.js.
 */
import { read as readLongsoById } from '../models/LongSo';
import {
    read as readKhachhangById,
    countNoTinChuPrintable,
    readCustomerHasTienMaKinh,
} from '../models/KhachHang';
import { readWithXHGT as readTinchuPopById } from '../models/TinChu';
import { readDccHasPopulation as readDCCPopById } from '../models/DiaChiCung';
import { readTtcHasPopulation as readTTCPopById } from '../models/ThongTinCung';
import { readCtHasPopulation as readChinhtienPopById } from '../models/ChinhTien';
import { readGtHasPopulation as readGiatienPopById } from '../models/GiaTien';
import { loadSettings, read as readSoSetings, getThayCung } from '../models/SettingsSo';
import { readByShortUID } from '../models/LiemLuatSo';

export const ACCESS_KEYS = [
    'readLongsoById',
    'readKhachhangById',
    'countNoTinChuPrintable',
    'readCustomerHasTienMaKinh',
    'readTinchuPopById',
    'readDCCPopById',
    'readTTCPopById',
    'readChinhtienPopById',
    'readGiatienPopById',
    'loadSettings',
    'readSoSetings',
    'getThayCung',
    'readByShortUID',
];

const legacyAccess = {
    readLongsoById,
    readKhachhangById,
    countNoTinChuPrintable,
    readCustomerHasTienMaKinh,
    readTinchuPopById,
    readDCCPopById,
    readTTCPopById,
    readChinhtienPopById,
    readGiatienPopById,
    loadSettings,
    readSoSetings,
    getThayCung,
    readByShortUID,
};

let current = legacyAccess;

/** Thay toàn bộ (hoặc một phần) hàm đọc dữ liệu. Trả về access cũ để khôi phục. */
export const setAccess = (overrides = {}) => {
    const previous = current;
    current = { ...legacyAccess, ...overrides };
    return previous;
};

export const getAccess = () => current;

// đối tượng sống: luôn gọi vào `current` tại thời điểm gọi
export const access = ACCESS_KEYS.reduce((acc, key) => {
    acc[key] = (...args) => current[key](...args);
    return acc;
}, {});
