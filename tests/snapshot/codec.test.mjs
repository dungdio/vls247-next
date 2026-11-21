/*
 * Test offline cho hợp đồng snapshot (không cần MongoDB, không cần font).
 *
 * Vì sao có file này: CI không có DB mẫu nên test parity không chạy được; nhưng phần dễ vỡ nhất
 * của snapshot (codec + khoá record) lại không cần DB — test ở đây chặn regression ngay.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { encode, decode, assertJsonSafe, SnapshotMissingError } from '../../packages/engine/dist/engine.cjs';
import { snapshotLoaders } from '../../packages/engine/dist/engine.cjs';

test('codec: mảng vẫn là mảng, object lồng nhau giữ nguyên sau round-trip', () => {
    const value = {
        cells: [{ qn: 'a' }, { qn: 'b' }],
        placeholders: ['<địa chỉ>', '<tên chủ hộ>'],
        nested: { deep: { list: [1, 2, { x: null }] } },
        empty: [],
    };
    const back = decode(encode(value));
    assert.ok(Array.isArray(back.cells), 'cells phải là mảng');
    assert.ok(Array.isArray(back.placeholders), 'placeholders phải là mảng');
    assert.deepEqual(back, value);
    assert.deepEqual(assertJsonSafe(encode(value)), encode(value));
});

test('codec: Date / RegExp / Buffer / special giữ nguyên kiểu', () => {
    const value = {
        when: new Date('2026-12-02T00:00:00.000Z'),
        rx: /abc/gi,
        buf: Buffer.from('xin chào', 'utf8'),
        nothing: undefined,
        nan: Number.NaN,
        inf: Number.POSITIVE_INFINITY,
    };
    const back = decode(JSON.parse(JSON.stringify(encode(value))));
    assert.equal(back.when.toISOString(), '2026-12-02T00:00:00.000Z');
    assert.equal(back.rx.source, 'abc');
    assert.equal(back.rx.flags, 'gi');
    assert.equal(back.buf.toString('utf8'), 'xin chào');
    assert.ok('nothing' in back && back.nothing === undefined);
    assert.ok(Number.isNaN(back.nan));
    assert.equal(back.inf, Number.POSITIVE_INFINITY);
});

test('codec: materialize virtual của mongoose (properName.fullname) rồi render được trên plain data', () => {
    const personSchema = new mongoose.Schema({
        surname: String,
        midname: String,
        lastname: String,
    });
    personSchema.virtual('fullname')
        .set(function (fullname) { this.surname = fullname; })
        .get(function () {
            return [this.surname, this.midname, this.lastname].filter(Boolean).join(' ');
        });

    const Model = mongoose.model('CodecTestPerson', personSchema);
    const doc = new Model({ surname: 'Trần', midname: 'văn', lastname: 'huân' });

    const plain = decode(encode(doc));
    assert.equal(plain.fullname, 'Trần văn huân');
    assert.equal(plain._doc, undefined, 'không mang ruột mongoose vào snapshot');
    assert.equal(typeof plain.toObject, 'undefined', 'không mang Document method vào snapshot');
});

test('codec: ObjectId -> chuỗi hex, isObjectRef vẫn nhận ra', () => {
    const id = new mongoose.Types.ObjectId();
    const back = decode(encode({ hoGiaDinh: id }));
    assert.equal(typeof back.hoGiaDinh, 'string');
    assert.equal(back.hoGiaDinh, id.toHexString());
    assert.match(back.hoGiaDinh, /^[0-9a-f]{24}$/);
});

test('codec: dữ liệu vòng (circular) bị từ chối thay vì treo', () => {
    const a = { name: 'a' };
    a.self = a;
    assert.throws(() => encode(a), /circular/);
});

test('snapshotLoaders: thiếu khoá -> SnapshotMissingError, có khoá -> trả bản decode', async () => {
    const records = { settings: encode({ dpi: 96 }), 'customer:abc': encode({ hoCung: 'Nguyễn' }) };
    const loaders = snapshotLoaders(records);

    await assert.rejects(() => loaders.longso(1), err => {
        assert.ok(err instanceof SnapshotMissingError);
        assert.equal(err.key, 'longso:1');
        return true;
    });
    assert.deepEqual(await loaders.settings(), { dpi: 96 });
    assert.deepEqual(await loaders.customer({ _id: 'abc' }), { hoCung: 'Nguyễn' });
});
