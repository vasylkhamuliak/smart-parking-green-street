import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { exactBody, invalid } from '../envelope.ts';

const derive = (password: string, salt: string): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(password, salt, 32, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
const dummyHash = '00000000000000000000000000000000:' + '00'.repeat(32);

export function credentials(username: unknown, password: unknown) {
  if (typeof username !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
    throw invalid('Invalid username');
  }
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 128) {
    throw invalid('Invalid password length');
  }
  return { username, password };
}

export function readCredentials(body: unknown) {
  const { username, password } = exactBody(body, ['username', 'password']);
  return credentials(username, password);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt);
  return salt + ':' + key.toString('hex');
}

export async function verifyPassword(password: string, hash = dummyHash): Promise<boolean> {
  const [salt, key] = hash.split(':') as [string, string];
  return timingSafeEqual(await derive(password, salt), Buffer.from(key, 'hex'));
}
