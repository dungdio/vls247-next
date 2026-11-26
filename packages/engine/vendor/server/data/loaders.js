/*
 * Seam loader cho render path — thay cho việc gọi thẳng truy vấn Mongoose rải rác trong renderls.
 *
 * Vì sao: repository (có DB) và render core (thuần, chạy trên snapshot) phải dùng CHUNG một hợp
 * đồng dữ liệu. Mọi filter (`printable: true, active: true`, `select`, `lean`) sống ở đây, không
 * nằm trong logic render.
 *
 * Mặc định `modelsLoaders` đọc qua `data/access` (legacy models). Khi render từ snapshot, engine
 * gọi `setLoaders(snapshotLoaders(snapshot))` — không truy vấn DB.
 */
import { access } from './access';

/** hợp đồng dữ liệu của render path */
export const LOADER_KEYS = [
    'settings',
    'longso',
    'liemLuatConfig',
    'customer',
    'tinchu',
    'diaChiCung',
    'thongTinCung',
    'chinhTien',
    'giaTien',
    'thayCung',
    'countPrintable',
];

export const modelsLoaders = {
    settings: () => access.loadSettings(),
    longso: longsoId => access.readLongsoById(longsoId).select({
        template: 1,
        placeholders: 1,
        lang: 1,
        name: 1,
        kind: 1,
        shortUID: 1,
        // ngạch sớ cố định: bundle gốc đọc cùng doc longso (`read(e).select({… ngachCoDinh: 1})`)
        ngachCoDinh: 1,
    }).lean().exec(),
    liemLuatConfig: shortUID => access.readByShortUID(shortUID),
    customer: familyId => access.readCustomerHasTienMaKinh(familyId),
    tinchu: tinchuId => access.readTinchuPopById(tinchuId).where({ printable: true, active: true }).exec(),
    diaChiCung: dccId => access.readDCCPopById(dccId).where({ active: true }).exec(),
    thongTinCung: ttcId => access.readTTCPopById(ttcId).where({ active: true }).exec(),
    chinhTien: chinhtienId => access.readChinhtienPopById(chinhtienId).where({ active: true }).exec(),
    giaTien: giatienId => access.readGiatienPopById(giatienId).where({ printable: true, active: true }).exec(),
    thayCung: () => access.getThayCung(),
    countPrintable: familyId => access.countNoTinChuPrintable(familyId),
};

let current = modelsLoaders;

/** đổi nguồn dữ liệu cho render path; trả về hàm khôi phục nguồn cũ */
export const setLoaders = overrides => {
    const previous = current;
    current = { ...modelsLoaders, ...overrides };
    return () => { current = previous; };
};

export const getLoaders = () => current;

/** proxy sống để call site luôn thấy nguồn hiện tại */
export const loaders = {
    settings: (...a) => current.settings(...a),
    longso: (...a) => current.longso(...a),
    liemLuatConfig: (...a) => current.liemLuatConfig(...a),
    customer: (...a) => current.customer(...a),
    tinchu: (...a) => current.tinchu(...a),
    diaChiCung: (...a) => current.diaChiCung(...a),
    thongTinCung: (...a) => current.thongTinCung(...a),
    chinhTien: (...a) => current.chinhTien(...a),
    giaTien: (...a) => current.giaTien(...a),
    thayCung: (...a) => current.thayCung(...a),
    countPrintable: (...a) => current.countPrintable(...a),
};
