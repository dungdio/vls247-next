/**
 * DTO: biên giới API <-> dữ liệu. Không document Mongo nào ra khỏi tầng này, nên
 * đổi schema nội bộ/legacy không phá hợp đồng API.
 */

const iso = (v) => {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const str = (v) => (v === undefined || v === null ? '' : String(v));

export const userDto = (u) => ({
    id: String(u._id),
    email: u.email,
    tenantId: u.tenantId,
    role: u.role,
});

export const householdDto = (h) => ({
    id: String(h._id),
    name: str(h.name),
    address: str(h.address),
    groupIds: (h.groupIds || []).map(String),
    active: h.active !== false,
    personCount: h.personCount || 0,
    createdAt: iso(h.createdAt),
    updatedAt: iso(h.updatedAt),
});

export const personDto = (p) => ({
    id: String(p._id),
    householdId: p.householdId ? String(p.householdId) : null,
    name: { qn: str(p.name && p.name.qn), nom: str(p.name && p.name.nom) },
    nameRaw: str(p.nameRaw),
    role: str(p.role),
    isHead: !!p.isHead,
    printable: p.printable !== false,
    active: p.active !== false,
    gender: { qn: str(p.gender && p.gender.qn), nom: str(p.gender && p.gender.nom) },
    birth: { y: str(p.birth && p.birth.y), m: str(p.birth && p.birth.m), d: str(p.birth && p.birth.d) },
    tuoiChuoc: p.tuoiChuoc === undefined ? null : p.tuoiChuoc,
});

export const templateDto = (t) => ({
    id: String(t._id),
    name: str(t.name),
    lang: str(t.lang),
    kind: str(t.kind),
    shortUID: str(t.shortUID),
    placeholdersCount: t.placeholdersCount || (t.placeholders || []).length,
    placeholders: (t.placeholders || []).map(str),
});

export const templateSetDto = (s) => ({
    id: String(s._id),
    name: str(s.name),
    active: s.active !== false,
    templateCount: s.templateCount || (s.templateIds || []).length,
    createdAt: iso(s.createdAt),
    updatedAt: iso(s.updatedAt),
});

/**
 * Liêm luật (config) có khoá tiếng Việt do người dùng đặt ("Lòng sớ", "Địa chỉ"…).
 * P2.1 trả đúng dữ liệu gốc; map sang mã ổn định thuộc P2.3 (khi có form sửa sớ).
 */
export const templateRuleDto = (r) => ({
    id: String(r._id),
    templateId: String(r.longSoId),
    shortUID: str(r.shortUID),
    name: str(r.name),
    lang: str(r.lang),
    config: r.config || {},
    updatedAt: iso(r.updatedAt),
});

export const printJobDto = (j) => ({
    id: String(j._id),
    templateId: j.templateId === undefined ? null : String(j.templateId),
    householdId: j.householdId === undefined ? null : String(j.householdId),
    paper: str(j.paper),
    printer: str(j.printer),
    status: str(j.status),
    claimedBy: str(j.claimedBy),
    copies: Number(j.copies) || 1,
    attempts: Number(j.attempts) || 0,
    leaseUntil: iso(j.leaseUntil),
    paperProfile: j.paperProfile || null,
    runId: j.runId ? String(j.runId) : null,
    calibrationPrint: !!j.calibrationPrint,
    reprintOf: j.reprintOf ? String(j.reprintOf) : null,
    history: j.history || [],
    // Nội dung đã đóng băng lúc tạo job: client/agent đối chiếu được đúng bản đã xác nhận.
    contentSha256: str(j.contentSha256),
    pages: j.pages === undefined || j.pages === null ? null : Number(j.pages),
    dryRun: !!j.dryRun,
    error: j.error ? str(j.error) : null,
    createdAt: iso(j.createdAt),
    claimedAt: iso(j.claimedAt),
    finishedAt: iso(j.finishedAt),
});
