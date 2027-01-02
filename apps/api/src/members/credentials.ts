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

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const EMAIL = /^[^\s@\p{C}]+@[^\s@\p{C}]+\.[^\s@\p{C}]+$/u;
const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);

function readPassword(password: unknown): string {
  if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password) > 128) {
    throw invalid('Invalid password length');
  }
  return password;
}

/** A sign-in name is a username, or the email of a registered account. */
export function credentials(username: unknown, password: unknown) {
  if (typeof username !== 'string' || !(USERNAME.test(username) || isEmail(username))) {
    throw invalid('Invalid username');
  }
  return { username, password: readPassword(password) };
}

export function readCredentials(body: unknown) {
  const { username, password } = exactBody(body, ['username', 'password']);
  return credentials(username, password);
}

function readName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  // \p{C} refuses control and direction characters, which could disguise a name in the request list.
  if (!name || name.length > 60 || /\p{C}/u.test(name)) throw invalid('Invalid name');
  return name;
}

function readEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!isEmail(email)) throw invalid('Invalid email');
  return email;
}

export function readRegistration(body: unknown) {
  const fields = exactBody(body, ['name', 'email', 'password']);
  const name = readName(fields.name);
  const email = readEmail(fields.email);
  return { name, email, username: email, password: readPassword(fields.password) };
}

/** What an application administrator changes in an account. A null email stays as it is. */
export function readAccountChange(body: unknown) {
  const { name, email } = exactBody(body, ['name', 'email']);
  return { name: readName(name), email: email === null ? null : readEmail(email) };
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
