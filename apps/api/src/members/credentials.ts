import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { exactBody, invalid, readId } from '../envelope.ts';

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
function signInName(value: unknown): string {
  if (typeof value !== 'string' || !(USERNAME.test(value) || isEmail(value))) throw invalid('Invalid username');
  return value;
}

/** Somebody by id, or by a typed sign-in name. */
export function readAppointee(body: unknown): { id: string } | { username: string } {
  if (typeof body === 'object' && body && 'userId' in body) {
    const { userId } = exactBody(body, ['userId']);
    return { id: readId(typeof userId === 'string' ? userId : '') };
  }
  return { username: signInName(exactBody(body, ['username']).username) };
}

export function credentials(username: unknown, password: unknown) {
  return { username: signInName(username), password: readPassword(password) };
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

/** What an application administrator changes in an account. null is for an account that has no email. */
export function readAccountChange(body: unknown) {
  const { name, email } = exactBody(body, ['name', 'email']);
  return { name: readName(name), email: email === null ? null : readEmail(email) };
}

/** What a person changes in the own account. The password is null while the email stays. */
export function readProfileChange(body: unknown) {
  const { password, ...change } = exactBody(body, ['name', 'email', 'password']);
  return { ...readAccountChange(change), password: password === null ? null : readPassword(password) };
}

export function readPasswordChange(body: unknown) {
  const { password, next } = exactBody(body, ['password', 'next']);
  return { password: readPassword(password), next: readPassword(next) };
}

export const readPasswordProof = (body: unknown) => readPassword(exactBody(body, ['password']).password);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt);
  return salt + ':' + key.toString('hex');
}

export async function verifyPassword(password: string, hash = dummyHash): Promise<boolean> {
  const [salt, key] = hash.split(':') as [string, string];
  return timingSafeEqual(await derive(password, salt), Buffer.from(key, 'hex'));
}

/** Easy to dictate: four groups without letters that look alike. About 78 bits. */
export function generatePassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(''),
  ).join('-');
}
