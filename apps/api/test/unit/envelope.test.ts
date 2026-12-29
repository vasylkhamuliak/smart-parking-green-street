import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { readCreate, readId, readUpdate } from '../../src/envelope.ts';
import { RequestError, toRequestError } from '../../src/errors.ts';

const ID = '3f2b8c1e-5d4a-4b6f-9c2d-7e1a0b9f8d21';
const fixture = () =>
  JSON.parse(readFileSync(new URL('../../../../packages/yard/fixtures/valid/obstacles.json', import.meta.url), 'utf8'));

const fails = (run: () => unknown, status: number) =>
  assert.throws(run, (error) => error instanceof RequestError && error.status === status);

describe('readId', () => {
  test('accepts a UUID and lowercases it', () => assert.equal(readId(ID.toUpperCase()), ID));
  test('rejects anything else', () => {
    for (const raw of ['', '1', 'yard-1', `${ID}x`]) fails(() => readId(raw), 400);
  });
});

/** A valid document that uses a UUID, as the client sends it. */
const withId = (id = ID) => {
  const input = fixture();
  input.yard.id = id;
  if (input.snapshot) input.snapshot.yardId = id;
  return input;
};

describe('readCreate', () => {
  test('keeps the id chosen by the client', () =>
    assert.deepEqual(readCreate({ document: withId() }).document, withId()));

  test('rejects an id that is not a lower case UUID', () => {
    for (const id of ['draft-yard', '', ID.toUpperCase()]) fails(() => readCreate({ document: withId(id) }), 400);
  });

  test('rejects a snapshot of another yard', () => {
    const input = withId();
    input.snapshot = { schemaVersion: 1, yardId: 'other', vehicles: [], positions: [] };
    fails(() => readCreate({ document: input }), 422);
  });

  test('rejects a wrong envelope', () => {
    for (const body of [undefined, null, [], 'x', {}, { document: withId(), revision: 1 }]) {
      fails(() => readCreate(body), 400);
    }
  });

  test('reports document errors as 422', () => {
    for (const document of [null, 1, {}, { yard: {} }]) fails(() => readCreate({ document }), 422);
  });
});

describe('readUpdate', () => {
  const body = (revision: unknown) => {
    return { revision, document: withId() };
  };

  test('accepts a matching document', () => assert.equal(readUpdate(body(3), ID).revision, 3));
  test('rejects bad revisions', () => {
    for (const revision of [0, -1, 1.5, '1', null, 2 ** 31]) fails(() => readUpdate(body(revision), ID), 400);
  });
  test('rejects another yard id', () => fails(() => readUpdate({ revision: 1, document: fixture() }, ID), 400));
  test('rejects extra fields', () => fails(() => readUpdate({ ...body(1), extra: true }, ID), 400));
});

test('unknown errors become a 500 without details', () => {
  const { status, body } = toRequestError(new Error('secret database message'));
  assert.equal(status, 500);
  assert.deepEqual(body, { error: { code: 'internal', message: 'Internal error' } });
});
