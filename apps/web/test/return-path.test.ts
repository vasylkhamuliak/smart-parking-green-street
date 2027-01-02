import { expect, it } from 'vitest';
import { returnPath } from '../src/editor/return-path';

const id = '00000000-0000-4000-8000-000000000001';

it.each([
  '/admin',
  '/admin/yards',
  '/admin/users?id=' + id,
  '/yards',
  '/yards/find',
  '/yards/new',
  '/cars',
  '/profile',
  `/yards/${id}`,
  `/yards/${id}/edit`,
  `/yards/${id}/manage`,
  `/yards/${id}/manage/invitations`,
  `/yards/${id}/manage/address`,
  `/yards/${id}/statistics`,
])('returns to %s', (path) => expect(returnPath(path)).toBe(path));

it.each([
  'https://example.test/admin',
  '//example.test/admin',
  '/\\example.test',
  '/admin/../api/auth/sign-out',
  '/admin?id=1',
  '/yards/1/manage',
  `/yards/${id}/../../api/auth/sign-out`,
  '/admin?next=//example.test',
  '/admin\n//example.test',
  'javascript:alert(1)',
  '',
  undefined,
  ['/admin'],
])('never follows %j', (path) => expect(returnPath(path)).toBeNull());
