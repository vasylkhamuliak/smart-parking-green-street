/** Checks of request envelopes. The document itself is checked by @spgs/yard. */
import { isDeepStrictEqual } from 'node:util';
import { parseYardDocument } from '@spgs/yard';
import type { Issue, YardDocument } from '@spgs/yard';
import { RequestError } from './errors.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The column is a 32-bit integer and a save adds one. */
const MAX_REVISION = 2 ** 31 - 2;

export interface ParsedDocument {
  document: YardDocument;
  warnings: Issue[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const invalid = (message: string): RequestError => new RequestError(400, 'invalid_request', message);

function exactBody(body: unknown, keys: string[]): Record<string, unknown> {
  if (isObject(body) && isDeepStrictEqual(Object.keys(body).sort(), [...keys].sort())) return body;
  throw invalid(`Body must be a JSON object with exactly: ${keys.join(', ')}`);
}

function parseDocument(input: unknown): ParsedDocument {
  const result = parseYardDocument(input);
  if (result.ok) return { document: result.document, warnings: result.warnings };
  throw new RequestError(422, 'invalid_yard', 'The yard document has errors', { issues: result.errors });
}

export function readId(raw: string): string {
  if (!UUID.test(raw)) throw invalid('Id must be a UUID');
  return raw.toLowerCase();
}

/** The client chooses the id, so a repeated request cannot create a second yard. */
export function readCreate(body: unknown): ParsedDocument {
  const { document } = exactBody(body, ['document']);
  if (isObject(document) && isObject(document.yard) && typeof document.yard.id === 'string') {
    const { id } = document.yard;
    // The stored document must equal the column, and PostgreSQL returns lower case.
    if (readId(id) !== id) throw invalid('document.yard.id must be a lower case UUID');
  }
  return parseDocument(document);
}

export function readUpdate(body: unknown, id: string): ParsedDocument & { revision: number } {
  const { revision, document } = exactBody(body, ['revision', 'document']);
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1 || revision > MAX_REVISION) {
    throw invalid('revision must be a positive integer');
  }
  if (
    isObject(document) &&
    isObject(document.yard) &&
    typeof document.yard.id === 'string' &&
    document.yard.id !== id
  ) {
    throw invalid('document.yard.id must equal the id in the URL');
  }
  return { revision, ...parseDocument(document) };
}
