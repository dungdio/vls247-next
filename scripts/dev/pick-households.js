// Chọn hộ có dữ liệu khác nhau để làm golden case
// Chạy: mongo.exe --quiet --port 7102 vls scripts/dev/pick-households.js
var kh = db.khachhangs.find({}, { hoCung: 1 }).toArray();
var rows = kh.map(function (k) {
    return {
        id: String(k._id),
        tinchu: db.tinchus.count({ hoGiaDinh: k._id, printable: true, active: true }),
        giaTien: db.giatiens.count({ hoGiaDinh: k._id, printable: true, active: true }),
        chinhTien: db.chinhtiens.count({ hoGiaDinh: k._id, active: true })
    };
});
rows.sort(function (a, b) { return b.tinchu - a.tinchu; });
print('MAXTINCHU ' + JSON.stringify(rows.slice(0, 3)));
print('GIATIEN ' + JSON.stringify(rows.filter(function (r) { return r.giaTien > 2; }).slice(0, 3)));
print('CHINHTIEN ' + JSON.stringify(rows.filter(function (r) { return r.chinhTien > 0; }).slice(0, 3)));
print('FEW ' + JSON.stringify(rows.filter(function (r) { return r.tinchu === 1; }).slice(0, 3)));
