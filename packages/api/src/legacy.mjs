/**
 * Repository của dữ liệu NGUỒN mà engine render đọc (render store: tinchus, khachhangs,
 * diachicungs, thongtincungs) + override nội dung ô (soOverrides).
 *
 * Vì sao ghi thẳng vào render store thay vì một bản sao: sớ được sinh từ chính các collection
 * này (xem `engine/vendor/server/data/loaders.js`). Ghi bản sao thì sửa xong preview vẫn ra
 * dữ liệu cũ — đúng lỗi mà P2.3 phải chặn.
 *
 * Quy ước:
 *   - `rev` (Number) trên mỗi doc = phiên bản cho optimistic concurrency; doc cũ thiếu `rev`
 *     coi là 0. Mọi PATCH/DELETE đều gửi `rev` hiện tại và bị 409 nếu lệch.
 *   - Xoá = soft delete (`active: false`), vì sớ đã lưu/print job cũ vẫn tham chiếu.
 *   - Mọi hàm nhận `household` đã qua kiểm tra tenant; KHÔNG tự tin id từ client.
 */
import mongoose from 'mongoose';

const { ObjectId } = mongoose.mongo;

const isOid = (v) => v instanceof ObjectId;
const oid = (v) => (isOid(v) ? v : (ObjectId.isValid(String(v)) ? new ObjectId(String(v)) : null));
const str = (v) => (v === undefined || v === null ? '' : String(v));

/** filter cho optimistic concurrency; rev 0 tương thích doc cũ chưa có field */
export const revFilter = (rev) => (Number(rev) === 0
    ? { $or: [{ rev: 0 }, { rev: { $exists: false } }] }
    : { rev: Number(rev) });

const fullName = (properName = {}) => [properName.surname, properName.midname, properName.lastname]
    .map((s) => str(s).trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

export const personDto = (doc) => ({
    id: String(doc._id),
    householdId: doc.hoGiaDinh ? String(doc.hoGiaDinh) : null,
    nameRaw: str(doc.nameRaw) || fullName(doc.properName),
    properName: {
        surname: str(doc.properName && doc.properName.surname),
        midname: str(doc.properName && doc.properName.midname),
        lastname: str(doc.properName && doc.properName.lastname),
    },
    dob: {
        day: str(doc.dob && doc.dob.day),
        month: str(doc.dob && doc.dob.month),
        year: str(doc.dob && doc.dob.year),
    },
    vaiTro: str(doc.vaiTro),
    isHead: !!doc.hoh,
    printable: doc.printable !== false,
    active: doc.active !== false,
    tuoiChuoc: doc.tuoiChuoc === undefined || doc.tuoiChuoc === null ? 0 : Number(doc.tuoiChuoc),
    gioiTinhId: doc.gender ? String(doc.gender) : null,
    xungHoId: doc.xungHo ? String(doc.xungHo) : null,
    phapDanhId: doc.phapDanh ? String(doc.phapDanh) : null,
    ngachSoRiengId: doc.ngachSoRieng ? String(doc.ngachSoRieng) : null,
    rev: Number(doc.rev) || 0,
});

export const addressDto = (doc) => ({
    id: String(doc._id),
    householdId: doc.hoGiaDinh ? String(doc.hoGiaDinh) : null,
    rows: (doc.diachi || []).map((r, i) => ({
        rowIndex: i,
        dvhc: str(r && r.dvhc),
        diaChi: str(r && r.diaChi),
    })),
    yNghe: str(doc.yNghe),
    printable: doc.printable !== false,
    active: doc.active !== false,
    rev: Number(doc.rev) || 0,
});

export const ceremonyDto = (doc) => {
    const d = (doc && doc.ngayCungAL) || {};
    const y = str(d.y);
    const m = str(d.m).padStart(2, '0');
    // Dữ liệu legacy ghi ngày trong `d` (không phải `day`); đọc cả hai cho chắc.
    const day = str(d.d !== undefined ? d.d : d.day).padStart(2, '0');
    const hasDate = /^\d{4}$/.test(y) && /^\d{2}$/.test(m) && /^\d{2}$/.test(day);
    return {
        id: doc ? String(doc._id) : null,
        householdId: doc && doc.hoGiaDinh ? String(doc.hoGiaDinh) : null,
        ngayCung: hasDate ? `${y}-${m}-${day}` : '',
        gioCung: str(doc && doc.gioCung),
        noiCungId: doc && doc.noiCung ? String(doc.noiCung) : null,
        tuanCungId: doc && doc.tuanCung ? String(doc.tuanCung) : null,
        ngachSoIds: ((doc && doc.cacNgachSo) || []).filter(Boolean).map(String),
        active: !doc || doc.active !== false,
        rev: Number(doc && doc.rev) || 0,
    };
};

export const overrideDto = (doc) => ({
    templateId: doc && doc.templateId !== undefined ? Number(doc.templateId) : null,
    householdId: doc && doc.householdId ? String(doc.householdId) : null,
    cells: (doc && doc.cells) || {},
    rev: Number(doc && doc.rev) || 0,
    updatedAt: doc && doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
});

const dictDto = (doc) => ({
    id: String(doc._id),
    qn: str(doc.qn),
    nom: str(doc.nom),
});

/* ---------------- dùng chung cho "thông tin chung" + hai tab chính tiến / gia tiên ---------------- */

const refId = (v) => (v ? String(v) : null);
const num = (v) => Number(v) || 0;
const numOrNull = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

/** tiền mã: legacy lưu {amount, tenMa, donviMa} (ObjectId) */
const tienMaDto = (list) => (list || []).map((r) => ({
    amount: num(r && r.amount),
    tenMaId: refId(r && r.tenMa),
    donviMaId: refId(r && r.donviMa),
}));

const tienMaSet = (list) => (Array.isArray(list) ? list : [])
    .map((r) => ({
        amount: num(r && r.amount),
        tenMa: oid(r && r.tenMaId),
        donviMa: oid(r && r.donviMaId),
    }))
    .filter((r) => r.tenMa);

/** kinh trì tụng: legacy lưu {amount, kinhTriTung} */
const kinhDto = (list) => (list || []).map((r) => ({
    amount: num(r && r.amount),
    kinhTriTungId: refId(r && r.kinhTriTung),
}));

const kinhSet = (list) => (Array.isArray(list) ? list : [])
    .map((r) => ({ amount: num(r && r.amount), kinhTriTung: oid(r && r.kinhTriTungId) }))
    .filter((r) => r.kinhTriTung);

/** an táng: legacy lưu [{dvhc, diaChi, flipFlags}] (gia tiên); chính tiến cũ có bản lưu ObjectId */
const anTangDto = (list) => (list || []).map((r) => ({
    dvhc: str(r && r.dvhc),
    diaChi: str(r && r.diaChi),
    flipFlags: !!(r && r.flipFlags),
}));

const anTangSet = (list) => (Array.isArray(list) ? list : [])
    .map((r) => ({ dvhc: str(r && r.dvhc).trim(), diaChi: str(r && r.diaChi).trim(), flipFlags: !!(r && r.flipFlags) }))
    .filter((r) => r.dvhc || r.diaChi);

const riteName = (doc) => ({
    surname: str(doc.properName && doc.properName.surname),
    midname: str(doc.properName && doc.properName.midname),
    lastname: str(doc.properName && doc.properName.lastname),
});

const riteNameSet = (p = {}) => ({
    surname: str(p.surname).trim(),
    midname: str(p.midname).trim(),
    lastname: str(p.lastname).trim(),
});

/** chính tiến = người đã mất được cúng riêng (có tuần cung + người dùng cúng) */
export const chinhTienDto = (doc) => ({
    id: String(doc._id),
    householdId: doc.hoGiaDinh ? String(doc.hoGiaDinh) : null,
    properName: riteName(doc),
    xungHoId: refId(doc.xungHo),
    nguoiDungCungId: refId(doc.nguoiDungCung),
    tuanCungId: refId(doc.tuanCung),
    yearOfBirth: num(doc.yearOfBirth),
    yearOfDeath: num(doc.yearOfDeath),
    monthOfDeath: numOrNull(doc.monthOfDeath),
    dayOfDeath: numOrNull(doc.dayOfDeath),
    hourOfDeath: str(doc.hourOfDeath),
    anTang: anTangDto(doc.anTang),
    tienMa: tienMaDto(doc.cacTienMa),
    kinh: kinhDto(doc.cacKinhTriTung),
    active: doc.active !== false,
    printable: doc.printable !== false,
    rev: num(doc.rev),
});

/** gia tiên = người đã mất trong dòng họ (ngày mất dạng DD-MM-YYYY) */
export const giaTienDto = (doc) => ({
    id: String(doc._id),
    householdId: doc.hoGiaDinh ? String(doc.hoGiaDinh) : null,
    properName: riteName(doc),
    xungHoId: refId(doc.xungHo),
    dateOfDeath: str(doc.dateOfDeath),
    anTang: anTangDto(doc.anTang),
    tienMa: tienMaDto(doc.cacTienMa),
    kinh: kinhDto(doc.cacKinhTriTung),
    active: doc.active !== false,
    printable: doc.printable !== false,
    rev: num(doc.rev),
});

export const createLegacyRepo = (db) => {
    const tinchus = db.collection('tinchus');
    const khachhangs = db.collection('khachhangs');
    const diachicungs = db.collection('diachicungs');
    const thongtincungs = db.collection('thongtincungs');
    const chinhtiens = db.collection('chinhtiens');
    const giatiens = db.collection('giatiens');
    const baseDict = db.collection('BaseDict');
    const overrides = db.collection('soOverrides');

    /** id legacy của hộ; hộ mới tạo mà chưa có doc khachhang -> null */
    const legacyHouseholdId = (household) => (household.legacyId ? oid(household.legacyId) : null);

    /**
     * Tạo doc khachhang cho hộ mới (render cần doc này: giaQuyen + các mảng tham chiếu).
     * Gọi trong cùng request tạo hộ; trả id đã ghi vào `legacyId`.
     */
    const createLegacyHousehold = async (household) => {
        const now = new Date();
        const doc = {
            _id: household.legacyId && oid(household.legacyId) ? oid(household.legacyId) : new ObjectId(),
            groups: [],
            giaQuyen: [],
            cacDiaChiCung: [],
            cacThongtinCung: [],
            cacChinhTien: [],
            cacGiaTien: [],
            tienMaChung: [],
            kinhChung: [],
            active: true,
            hoCung: str(household.name),
            address: str(household.address),
            createdAt: now,
            latestModified: now,
            __v: 0,
            rev: 0,
        };
        await khachhangs.insertOne(doc);
        return doc._id;
    };

    const ensureLegacyHousehold = async (household) =>
        household.legacyId ? oid(household.legacyId) : createLegacyHousehold(household);

    // ---------------- persons (tín chủ) ----------------
    /** hộ sở hữu một tín chủ (để kiểm tra quyền trước khi sửa) */
    const ownerOfPerson = async (personId) => {
        const _id = oid(personId);
        if (!_id) return null;
        const doc = await tinchus.findOne({ _id }, { projection: { hoGiaDinh: 1 } });
        return doc && doc.hoGiaDinh ? doc.hoGiaDinh : null;
    };

    const ownerOfAddress = async (addressId) => {
        const _id = oid(addressId);
        if (!_id) return null;
        const doc = await diachicungs.findOne({ _id }, { projection: { hoGiaDinh: 1 } });
        return doc && doc.hoGiaDinh ? doc.hoGiaDinh : null;
    };

    const countPersons = async (household) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return 0;
        return tinchus.countDocuments({ hoGiaDinh: hid, printable: true, active: true });
    };

    const listPersons = async (household) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return [];
        const docs = await tinchus
            .find({ hoGiaDinh: hid, active: { $ne: false } })
            .sort({ hoh: -1, nameRaw: 1 })
            .toArray();
        return docs.map(personDto);
    };

    const createPerson = async (household, body, { inferHead = true } = {}) => {
        const hid = await ensureLegacyHousehold(household);
        const count = await tinchus.countDocuments({ hoGiaDinh: hid, active: { $ne: false } });
        const now = new Date();
        const properName = body.properName || {};
        const doc = {
            _id: new ObjectId(),
            printable: body.printable !== false,
            active: true,
            hoh: !!body.isHead || (inferHead && count === 0),
            gender: oid(body.gioiTinhId),
            dob: {
                day: str(body.dob && body.dob.day) || '00',
                month: str(body.dob && body.dob.month) || '00',
                year: str(body.dob && body.dob.year) || '0000',
            },
            hoGiaDinh: hid,
            properName: {
                surname: str(properName.surname),
                midname: str(properName.midname),
                lastname: str(properName.lastname),
            },
            xungHo: oid(body.xungHoId),
            phapDanh: oid(body.phapDanhId),
            vaiTro: str(body.vaiTro),
            tuoiChuoc: Number(body.tuoiChuoc) || 0,
            ngachSoRieng: oid(body.ngachSoRiengId),
            nameRaw: str(body.nameRaw) || fullName(properName),
            createdAt: now,
            latestModified: now,
            rev: 0,
            __v: 0,
        };
        if (doc.hoh) {
            await tinchus.updateMany({ hoGiaDinh: hid, active: { $ne: false } }, { $set: { hoh: false } });
        }
        await tinchus.insertOne(doc);
        await khachhangs.updateOne(
            { _id: hid },
            { $addToSet: { giaQuyen: doc._id }, $set: { latestModified: now }, $setOnInsert: { rev: 0 } },
        );
        return personDto(doc);
    };

    const patchPerson = async (household, personId, body) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(personId);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id tín chủ không hợp lệ' };

        const changes = { latestModified: new Date() };
        if (body.properName !== undefined) {
            changes.properName = {
                surname: str(body.properName.surname),
                midname: str(body.properName.midname),
                lastname: str(body.properName.lastname),
            };
        }
        if (body.nameRaw !== undefined) changes.nameRaw = str(body.nameRaw).trim();
        else if (changes.properName) changes.nameRaw = fullName(changes.properName);
        if (body.dob !== undefined) {
            changes.dob = {
                day: str(body.dob.day).padStart(2, '0'),
                month: str(body.dob.month).padStart(2, '0'),
                year: str(body.dob.year),
            };
        }
        if (body.vaiTro !== undefined) changes.vaiTro = str(body.vaiTro);
        if (body.tuoiChuoc !== undefined) changes.tuoiChuoc = Number(body.tuoiChuoc) || 0;
        if (body.printable !== undefined) changes.printable = !!body.printable;
        if (body.gioiTinhId !== undefined) changes.gender = oid(body.gioiTinhId);
        if (body.xungHoId !== undefined) changes.xungHo = oid(body.xungHoId);
        if (body.phapDanhId !== undefined) changes.phapDanh = oid(body.phapDanhId);
        if (body.ngachSoRiengId !== undefined) changes.ngachSoRieng = oid(body.ngachSoRiengId);
        if (body.isHead !== undefined) changes.hoh = !!body.isHead;
        changes.rev = Number(body.rev) + 1;

        const r = await tinchus.findOneAndUpdate(
            { _id, hoGiaDinh: hid, ...revFilter(body.rev) },
            { $set: changes },
            { returnOriginal: false },
        );
        if (!r.value) {
            const current = await tinchus.findOne({ _id, hoGiaDinh: hid });
            if (!current) return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy tín chủ' };
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: personDto(current) };
        }
        if (changes.hoh === true) {
            await tinchus.updateMany(
                { _id: { $ne: _id }, hoGiaDinh: hid, active: { $ne: false } },
                { $set: { hoh: false } },
            );
        }
        return { status: 200, person: personDto(r.value) };
    };

    const deletePerson = async (household, personId, rev, force = false) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(personId);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id tín chủ không hợp lệ' };
        const filter = { _id, hoGiaDinh: hid, ...revFilter(rev) };
        const r = force
            ? await tinchus.findOneAndDelete(filter)
            : await tinchus.findOneAndUpdate(filter, { $set: { active: false, latestModified: new Date(), rev: Number(rev) + 1 } }, { returnOriginal: false });
        if (!r.value) {
            const current = await tinchus.findOne({ _id, hoGiaDinh: hid });
            if (!current) return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy tín chủ' };
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: personDto(current) };
        }
        if (force) await khachhangs.updateOne({ _id: hid }, { $pull: { giaQuyen: _id } });
        return { status: 200, deleted: true, forced: force };
    };

    // ---------------- addresses (địa chỉ cúng) ----------------
    const listAddresses = async (household) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return [];
        const docs = await diachicungs.find({ hoGiaDinh: hid, active: { $ne: false } }).sort({ _id: 1 }).toArray();
        return docs.map(addressDto);
    };

    const rowsOf = (rows) => (rows || [])
        .map((r) => ({ dvhc: str(r && r.dvhc).trim(), diaChi: str(r && r.diaChi).trim() }))
        .filter((r) => r.diaChi)
        .map((r) => ({ ...r, flipFlags: false }));

    const createAddress = async (household, body) => {
        const hid = await ensureLegacyHousehold(household);
        const now = new Date();
        const doc = {
            _id: new ObjectId(),
            active: true,
            printable: body.printable !== false,
            diachi: rowsOf(body.rows),
            yNghe: str(body.yNghe),
            hoGiaDinh: hid,
            createdAt: now,
            latestModified: now,
            rev: 0,
            __v: 0,
        };
        await diachicungs.insertOne(doc);
        await khachhangs.updateOne({ _id: hid }, { $addToSet: { cacDiaChiCung: doc._id }, $set: { latestModified: now } });
        return addressDto(doc);
    };

    const patchAddress = async (household, addressId, body) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(addressId);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id địa chỉ không hợp lệ' };
        const changes = { latestModified: new Date(), rev: Number(body.rev) + 1 };
        if (body.rows !== undefined) changes.diachi = rowsOf(body.rows);
        if (body.yNghe !== undefined) changes.yNghe = str(body.yNghe);
        if (body.printable !== undefined) changes.printable = !!body.printable;
        const r = await diachicungs.findOneAndUpdate(
            { _id, hoGiaDinh: hid, ...revFilter(body.rev) },
            { $set: changes },
            { returnOriginal: false },
        );
        if (!r.value) {
            const current = await diachicungs.findOne({ _id, hoGiaDinh: hid });
            if (!current) return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy địa chỉ' };
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: addressDto(current) };
        }
        return { status: 200, address: addressDto(r.value) };
    };

    const deleteAddress = async (household, addressId, rev, force = false) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(addressId);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id địa chỉ không hợp lệ' };
        const filter = { _id, hoGiaDinh: hid, ...revFilter(rev) };
        const r = force
            ? await diachicungs.findOneAndDelete(filter)
            : await diachicungs.findOneAndUpdate(filter, { $set: { active: false, latestModified: new Date(), rev: Number(rev) + 1 } }, { returnOriginal: false });
        if (!r.value) {
            const current = await diachicungs.findOne({ _id, hoGiaDinh: hid });
            if (!current) return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy địa chỉ' };
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: addressDto(current) };
        }
        if (force) await khachhangs.updateOne({ _id: hid }, { $pull: { cacDiaChiCung: _id } });
        return { status: 200, deleted: true, forced: force };
    };

    // ---------------- ceremony (cung: ngày/giờ/nơi cúng) ----------------
    const getCeremony = async (household) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return ceremonyDto(null);
        const doc = await thongtincungs.findOne({ hoGiaDinh: hid, active: { $ne: false } });
        return ceremonyDto(doc);
    };

    const putCeremony = async (household, body) => {
        const hid = await ensureLegacyHousehold(household);
        const now = new Date();
        const current = await thongtincungs.findOne({ hoGiaDinh: hid, active: { $ne: false } });
        const base = { latestModified: now };
        let unset = null;
        if (body.ngayCung !== undefined) {
            // Cho phép xoá ngày ('' = chưa biết ngày cúng) để hoàn tác về trạng thái trống.
            if (str(body.ngayCung) === '') {
                unset = { ngayCungAL: 1 };
            } else {
                const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(body.ngayCung));
                if (!m) return { status: 400, code: 'VALIDATION', message: 'ngayCung phải có dạng yyyy-mm-dd' };
                base.ngayCungAL = { y: m[1], m: m[2], d: m[3] };
            }
        }
        if (body.gioCung !== undefined) base.gioCung = str(body.gioCung);
        if (body.noiCungId !== undefined) base.noiCung = oid(body.noiCungId);
        if (body.tuanCungId !== undefined) base.tuanCung = oid(body.tuanCungId);
        if (body.ngachSoIds !== undefined) base.cacNgachSo = (body.ngachSoIds || []).map(oid).filter(Boolean);

        if (!current) {
            const doc = {
                _id: new ObjectId(),
                ngayCungAL: { d: '00', m: '00', y: '0000' },
                cacNgachSo: [],
                active: true,
                hoGiaDinh: hid,
                gioCung: '',
                createdAt: now,
                rev: 0,
                __v: 0,
                ...base,
            };
            await thongtincungs.insertOne(doc);
            await khachhangs.updateOne({ _id: hid }, { $addToSet: { cacThongtinCung: doc._id }, $set: { latestModified: now } });
            return { status: 200, ceremony: ceremonyDto(doc) };
        }

        const rev = body.rev === undefined ? Number(current.rev) || 0 : body.rev;
        const update = { $set: { ...base, rev: Number(rev) + 1 } };
        if (unset) update.$unset = unset;
        const r = await thongtincungs.findOneAndUpdate(
            { _id: current._id, hoGiaDinh: hid, ...revFilter(rev) },
            update,
            { returnOriginal: false },
        );
        if (!r.value) {
            const latest = await thongtincungs.findOne({ _id: current._id });
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: ceremonyDto(latest) };
        }
        return { status: 200, ceremony: ceremonyDto(r.value) };
    };

    // ---------------- thông tin chung: tiền mã chung + kinh chung của hộ ----------------
    const commonOf = async (household) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return { tienMaChung: [], kinhChung: [] };
        const doc = await khachhangs.findOne({ _id: hid }, { projection: { tienMaChung: 1, kinhChung: 1 } });
        return { tienMaChung: tienMaDto(doc && doc.tienMaChung), kinhChung: kinhDto(doc && doc.kinhChung) };
    };

    const putCommon = async (household, body) => {
        const hid = await ensureLegacyHousehold(household);
        const $set = { latestModified: new Date() };
        if (body.tienMaChung !== undefined) $set.tienMaChung = tienMaSet(body.tienMaChung);
        if (body.kinhChung !== undefined) $set.kinhChung = kinhSet(body.kinhChung);
        await khachhangs.updateOne({ _id: hid }, { $set });
        return commonOf(household);
    };

    // ---------------- chính tiến / gia tiên ----------------
    // Hai collection cùng quy ước: hộ sở hữu qua `hoGiaDinh`, xoá mềm, `rev` cho optimistic
    // concurrency. Chúng nằm trong render store nên phải ghi thẳng, không qua bản sao.
    // DTO trả id hộ theo API (không lộ `legacyId` của render store).
    const pub = (household, dto) => (doc) => ({ ...dto(doc), householdId: String(household._id) });

    const listRites = async (household, coll, dto) => {
        const hid = legacyHouseholdId(household);
        if (!hid) return [];
        const docs = await coll.find({ hoGiaDinh: hid, active: { $ne: false } }).sort({ createdAt: 1 }).toArray();
        return docs.map(pub(household, dto));
    };

    const createRite = async (household, coll, dto, linkField, buildDoc, body) => {
        const hid = await ensureLegacyHousehold(household);
        const now = new Date();
        const doc = {
            _id: new ObjectId(),
            hoGiaDinh: hid,
            active: true,
            printable: body.printable !== false,
            createdAt: now,
            latestModified: now,
            rev: 0,
            __v: 0,
            ...buildDoc(body),
        };
        await coll.insertOne(doc);
        await khachhangs.updateOne({ _id: hid }, { $addToSet: { [linkField]: doc._id }, $set: { latestModified: now } });
        return { status: 201, item: pub(household, dto)(doc) };
    };

    const patchRite = async (household, coll, dto, id, buildSet, body) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(id);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id không hợp lệ' };
        const current = await coll.findOne({ _id });
        // Không thuộc hộ này -> coi như không tồn tại (không lộ dữ liệu hộ khác).
        if (!current || String(current.hoGiaDinh) !== String(hid)) {
            return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bản ghi' };
        }
        const rev = body.rev === undefined ? num(current.rev) : Number(body.rev);
        const $set = { ...buildSet(body), latestModified: new Date(), rev: rev + 1 };
        const r = await coll.findOneAndUpdate(
            { _id, hoGiaDinh: hid, ...revFilter(rev) },
            { $set },
            { returnOriginal: false },
        );
        if (!r.value) {
            const latest = await coll.findOne({ _id });
            return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác', current: pub(household, dto)(latest) };
        }
        return { status: 200, item: pub(household, dto)(r.value) };
    };

    const deleteRite = async (household, coll, linkField, id, { rev, force } = {}) => {
        const hid = await ensureLegacyHousehold(household);
        const _id = oid(id);
        if (!_id) return { status: 400, code: 'BAD_ID', message: 'id không hợp lệ' };
        const current = await coll.findOne({ _id });
        if (!current || String(current.hoGiaDinh) !== String(hid)) {
            return { status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bản ghi' };
        }
        const filter = force ? { _id } : { _id, ...revFilter(rev === undefined ? num(current.rev) : Number(rev)) };
        const r = await coll.findOneAndUpdate(
            filter,
            { $set: { active: false, latestModified: new Date(), rev: num(current.rev) + 1 } },
            { returnOriginal: false },
        );
        if (!r.value) return { status: 409, code: 'CONFLICT', message: 'Dữ liệu đã thay đổi ở phiên khác' };
        if (force) await khachhangs.updateOne({ _id: hid }, { $pull: { [linkField]: _id } });
        return { status: 200, deleted: true, forced: !!force };
    };

    const chinhTienSet = (body) => {
        const set = {};
        if (body.properName !== undefined) set.properName = riteNameSet(body.properName);
        if (body.xungHoId !== undefined) set.xungHo = oid(body.xungHoId);
        if (body.nguoiDungCungId !== undefined) set.nguoiDungCung = oid(body.nguoiDungCungId);
        if (body.tuanCungId !== undefined) set.tuanCung = oid(body.tuanCungId);
        if (body.yearOfBirth !== undefined) set.yearOfBirth = num(body.yearOfBirth);
        if (body.yearOfDeath !== undefined) set.yearOfDeath = num(body.yearOfDeath);
        if (body.monthOfDeath !== undefined) set.monthOfDeath = numOrNull(body.monthOfDeath);
        if (body.dayOfDeath !== undefined) set.dayOfDeath = numOrNull(body.dayOfDeath);
        if (body.hourOfDeath !== undefined) set.hourOfDeath = str(body.hourOfDeath).trim();
        if (body.anTang !== undefined) set.anTang = anTangSet(body.anTang);
        if (body.tienMa !== undefined) set.cacTienMa = tienMaSet(body.tienMa);
        if (body.kinh !== undefined) set.cacKinhTriTung = kinhSet(body.kinh);
        if (body.printable !== undefined) set.printable = !!body.printable;
        return set;
    };

    const giaTienSet = (body) => {
        const set = {};
        if (body.properName !== undefined) set.properName = riteNameSet(body.properName);
        if (body.xungHoId !== undefined) set.xungHo = oid(body.xungHoId);
        if (body.dateOfDeath !== undefined) {
            const v = str(body.dateOfDeath).trim();
            if (v && !/^\d{2}-\d{2}-\d{4}$/.test(v)) return null; // PATCH sẽ trả 400
            set.dateOfDeath = v;
        }
        if (body.anTang !== undefined) set.anTang = anTangSet(body.anTang);
        if (body.tienMa !== undefined) set.cacTienMa = tienMaSet(body.tienMa);
        if (body.kinh !== undefined) set.cacKinhTriTung = kinhSet(body.kinh);
        if (body.printable !== undefined) set.printable = !!body.printable;
        return set;
    };

    const listChinhTien = (household) => listRites(household, chinhtiens, chinhTienDto);
    const addChinhTien = (household, body) => createRite(household, chinhtiens, chinhTienDto, 'cacChinhTien', chinhTienSet, body);
    const editChinhTien = (household, id, body) => patchRite(household, chinhtiens, chinhTienDto, id, chinhTienSet, body);
    const removeChinhTien = (household, id, opts) => deleteRite(household, chinhtiens, 'cacChinhTien', id, opts);

    const listGiaTien = (household) => listRites(household, giatiens, giaTienDto);
    const addGiaTien = async (household, body) => {
        const set = giaTienSet(body);
        if (!set) return { status: 400, code: 'VALIDATION', message: 'dateOfDeath phải có dạng DD-MM-YYYY' };
        return createRite(household, giatiens, giaTienDto, 'cacGiaTien', () => set, body);
    };
    const editGiaTien = async (household, id, body) => {
        const set = giaTienSet(body);
        if (!set) return { status: 400, code: 'VALIDATION', message: 'dateOfDeath phải có dạng DD-MM-YYYY' };
        return patchRite(household, giatiens, giaTienDto, id, () => set, body);
    };
    const removeGiaTien = (household, id, opts) => deleteRite(household, giatiens, 'cacGiaTien', id, opts);

    // ---------------- dictionaries (chỉ đọc, cho select trong editor) ----------------
    const listDict = async (kind, { limit = 500, offset = 0, query } = {}) => {
        const filter = { __t: str(kind), active: { $ne: false } };
        if (query) filter.$or = [{ qn: query }, { nom: query }];
        const [docs, total] = await Promise.all([
            baseDict.find(filter, { projection: { qn: 1, nom: 1 } }).sort({ qn: 1, _id: 1 }).skip(offset).limit(limit).toArray(),
            baseDict.countDocuments(filter),
        ]);
        return { items: docs.map(dictDto), total, limit, offset };
    };

    // ---------------- per-sớ override (sửa chữ trên một bản sớ) ----------------
    const getOverride = async ({ tenantId, templateId, householdId: hhId }) => {
        const doc = await overrides.findOne({ tenantId, templateId: Number(templateId), householdId: String(hhId) });
        return doc ? overrideDto(doc) : overrideDto(null);
    };

    const putOverride = async ({ tenantId, templateId, householdId: hhId, cells, rev }) => {
        if (!cells || typeof cells !== 'object' || Array.isArray(cells)) {
            return { status: 400, code: 'VALIDATION', message: 'cells phải là object {cellId: cfg}' };
        }
        const now = new Date();
        const key = { tenantId, templateId: Number(templateId), householdId: String(hhId) };
        const existing = await overrides.findOne(key);
        if (!existing) {
            const doc = { _id: new ObjectId(), ...key, cells, rev: 0, updatedAt: now };
            await overrides.insertOne(doc);
            return { status: 200, override: overrideDto(doc) };
        }
        const r = await overrides.findOneAndUpdate(
            { ...key, ...revFilter(rev) },
            { $set: { cells, updatedAt: now, rev: Number(rev) + 1 } },
            { returnOriginal: false },
        );
        if (!r.value) {
            const latest = await overrides.findOne(key);
            return { status: 409, code: 'CONFLICT', message: 'Override đã thay đổi ở phiên khác', current: overrideDto(latest) };
        }
        return { status: 200, override: overrideDto(r.value) };
    };

    const deleteOverride = async ({ tenantId, templateId, householdId: hhId }) => {
        await overrides.deleteOne({ tenantId, templateId: Number(templateId), householdId: String(hhId) });
        return { status: 200, deleted: true };
    };

    /**
     * Đồng bộ một vài trường hiển thị của hộ xuống doc khách hàng (hoCung/address).
     * Chỉ các trường này: các mảng liên kết (giaQuyen…) do repo tự giữ.
     */
    const patchLegacyHousehold = async (legacyId, set) => {
        const hid = typeof legacyId === 'object' && legacyId !== null ? legacyId : oid(legacyId);
        if (!hid) return;
        const $set = { latestModified: new Date() };
        if (set.hoCung !== undefined) $set.hoCung = String(set.hoCung);
        if (set.address !== undefined) $set.address = String(set.address);
        await khachhangs.updateOne({ _id: hid }, { $set });
    };

    // Chỉ dùng để dọn bản nhập mới với id được tạo riêng, trước khi API công bố hộ.
    const dropUnpublishedHousehold = async (household) => {
        const hid = legacyHouseholdId(household);
        await Promise.all([
            ...[tinchus, diachicungs, thongtincungs, chinhtiens, giatiens]
                .map((collection) => collection.deleteMany({ hoGiaDinh: hid })),
            overrides.deleteMany({ tenantId: household.tenantId, householdId: String(household._id) }),
            khachhangs.deleteOne({ _id: hid }),
        ]);
    };

    return {
        ensureLegacyHousehold,
        createLegacyHousehold,
        dropUnpublishedHousehold,
        legacyHouseholdId,
        patchLegacyHousehold,
        ownerOfPerson,
        ownerOfAddress,
        countPersons,
        listPersons,
        createPerson,
        patchPerson,
        deletePerson,
        listAddresses,
        createAddress,
        patchAddress,
        deleteAddress,
        getCeremony,
        putCeremony,
        commonOf,
        putCommon,
        listChinhTien,
        addChinhTien,
        editChinhTien,
        removeChinhTien,
        listGiaTien,
        addGiaTien,
        editGiaTien,
        removeGiaTien,
        listDict,
        getOverride,
        putOverride,
        deleteOverride,
    };
};
