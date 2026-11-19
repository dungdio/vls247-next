// Entry build duy nhất: engine core + access helper trong CÙNG một bundle
// (một bản mongoose duy nhất trong process). Source core vẫn không import DB.
export * from './src/index.js';
export { createModelsAccess } from './src/access/models.js';
