/**
 * Kết nối Mongo cho API. Dùng native driver (không schema) — validate ở tầng
 * Fastify JSON-schema, không expose document thô ra ngoài (xem dto.mjs).
 *
 * ponytail: engine có kết nối mongoose riêng (vendor models gắn global mongoose).
 * Hai client cùng trỏ một mongod là chấp nhận được: khác mục đích, khác vòng đời.
 */
import mongoose from 'mongoose';

const { MongoClient } = mongoose.mongo;

export async function connect(uri) {
    const client = await MongoClient.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
    const db = client.db();
    return {
        client,
        db,
        collections: {
            users: db.collection('users'),
            households: db.collection('households'),
            persons: db.collection('persons'),
            templates: db.collection('templates'),
            templateRules: db.collection('templateRules'),
            templateSets: db.collection('templateSets'),
            printJobs: db.collection('printJobs'),
            // Override chữ theo (tenant, template, hộ) — sửa chữ trên MỘT bản sớ.
            soOverrides: db.collection('soOverrides'),
            // Render store do migrate copy từ bản cài gốc; engine đọc theo `_id` nên
            // payload template (≈1,5 MB/doc) không nhân đôi sang collection domain.
            templatePayloads: db.collection('longsos'),
        },
        close: () => client.close(),
    };
}
