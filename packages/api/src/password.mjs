/**
 * Mật khẩu: scrypt của node:crypto (không thêm dependency, đúng trên mọi edge case).
 * Format lưu: `scrypt$<saltHex>$<hashHex>`; verify dùng timingSafeEqual.
 */
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const KEYLEN = 64;
const MIN_PASSWORD = 8;

export const passwordPolicy = { minLength: MIN_PASSWORD };

export const hashPassword = (password) => new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password, salt, KEYLEN, (err, dk) => {
        if (err) return reject(err);
        resolve(`scrypt$${salt.toString('hex')}$${dk.toString('hex')}`);
    });
});

export const verifyPassword = (password, stored) => new Promise((resolve, reject) => {
    const parts = typeof stored === 'string' ? stored.split('$') : [];
    if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);
    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    scrypt(password, salt, expected.length, (err, dk) => {
        if (err) return reject(err);
        resolve(dk.length === expected.length && timingSafeEqual(dk, expected));
    });
});
