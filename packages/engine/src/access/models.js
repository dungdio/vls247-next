/**
 * Access mặc định cho engine: 13 hàm đọc dữ liệu lấy từ legacy models (mongoose).
 * Caller truyền URI; helper này MỞ kết nối (engine core thì không).
 *
 * Vì legacy models gắn vào mongoose toàn cục, mỗi process chỉ dùng được một
 * `createModelsAccess` tại một thời điểm — đúng với thực tế: 1 process = 1 DB.
 *
 * ponytail: dữ liệu trả về vẫn là Document của schema cũ (render cần method
 * translate*). Đổi sang read-model thuần tuý = P2, golden test là lưới an toàn.
 */
import mongoose from 'mongoose';

import { read as readLongsoById } from '../../vendor/server/models/LongSo';
import {
    read as readKhachhangById,
    countNoTinChuPrintable,
    readCustomerHasTienMaKinh,
} from '../../vendor/server/models/KhachHang';
import { readWithXHGT as readTinchuPopById } from '../../vendor/server/models/TinChu';
import { readDccHasPopulation as readDCCPopById } from '../../vendor/server/models/DiaChiCung';
import { readTtcHasPopulation as readTTCPopById } from '../../vendor/server/models/ThongTinCung';
import { readCtHasPopulation as readChinhtienPopById } from '../../vendor/server/models/ChinhTien';
import { readGtHasPopulation as readGiatienPopById } from '../../vendor/server/models/GiaTien';
import { loadSettings, read as readSoSetings, getThayCung } from '../../vendor/server/models/SettingsSo';
import { readByShortUID } from '../../vendor/server/models/LiemLuatSo';

export const createModelsAccess = async ({ uri, mongooseOptions = {} } = {}) => {
    if (!uri) throw new Error('createModelsAccess: thiếu uri');
    await mongoose.connect(uri, {
        useNewUrlParser: true,
        useCreateIndex: false,
        useFindAndModify: false,
        autoIndex: false,
        poolSize: 5,
        connectTimeoutMS: 15000,
        family: 4,
        ...mongooseOptions,
    });

    return {
        uri,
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
        close: () => mongoose.disconnect(),
    };
};

export default createModelsAccess;
