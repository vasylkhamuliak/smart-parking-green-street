/** Checks of request envelopes. The document itself is checked by @spgs/yard. */
import { isDeepStrictEqual } from 'node:util';
import { PHOTO_LIMITS } from '@spgs/shared';
import type {
  AddCarRequest,
  ChangeCarRequest,
  Contact,
  ParkRequest,
  PhotoPlacement,
  Place,
  ReviewState,
  YardDecision,
  YardFilter,
  YardSearch,
} from '@spgs/shared';
import {
  CAR_SIZES,
  type CarSize,
  COORDINATE_LIMIT_M,
  SCENE_LIMITS,
  TEXT_LIMIT,
  parseYardDocument,
  parseYardScene,
} from '@spgs/yard';
import type { Issue, Yard, YardDocument, YardScene } from '@spgs/yard';
import { RequestError } from './errors.ts';
import { cleanJpeg, type Jpeg } from './scene/jpeg.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The column is a 32-bit integer and a save adds one. */
const MAX_REVISION = 2 ** 31 - 2;

export interface ParsedDocument {
  document: YardDocument;
  warnings: Issue[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const invalid = (message: string): RequestError => new RequestError(400, 'invalid_request', message);

export function exactBody(body: unknown, keys: string[]): Record<string, unknown> {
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

const ADDRESS_LIMIT = 200;

const within = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Math.abs(value) <= limit;

export function readPlace(body: unknown): Place {
  const { address, point } = exactBody(body, ['address', 'point']);
  if (address !== null && typeof address !== 'string') throw invalid('Invalid address');
  const text = address?.trim() || null;
  // \p{C} refuses control and direction characters, which could disguise an address in the review list.
  if (text && (text.length > ADDRESS_LIMIT || /\p{C}/u.test(text))) throw invalid('Invalid address');
  if (point === null) return { address: text, point: null };
  const { lat, lng } = exactBody(point, ['lat', 'lng']);
  if (!within(lat, 90) || !within(lng, 180)) throw invalid('Invalid point');
  return { address: text, point: { lat, lng } };
}

/** The document UUID is an account-scoped creation key. */
export function readCreate(body: unknown): ParsedDocument & { place: Place } {
  const withPlace = isObject(body) && 'place' in body;
  const { document, place } = exactBody(body, withPlace ? ['document', 'place'] : ['document']);
  if (isObject(document) && isObject(document.yard) && typeof document.yard.id === 'string') {
    const { id } = document.yard;
    // Use the same canonical UUID spelling for documents and creation keys.
    if (readId(id) !== id) throw invalid('document.yard.id must be a lower case UUID');
  }
  return { ...parseDocument(document), place: withPlace ? readPlace(place) : { address: null, point: null } };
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

export function readYardPage(query: unknown): { limit: number; after?: string; recent: boolean } {
  if (!isObject(query) || Object.keys(query).some((key) => key !== 'limit' && key !== 'after' && key !== 'recent')) {
    throw invalid('Invalid page query');
  }
  const { limit = '25', after, recent } = query;
  if (recent !== undefined && (recent !== '1' || after !== undefined)) throw invalid('Invalid recent query');
  if (typeof limit !== 'string' || !/^(?:[1-9][0-9]?|100)$/.test(limit)) throw invalid('Invalid page limit');
  if (after !== undefined && typeof after !== 'string') throw invalid('Invalid page cursor');
  return { recent: recent === '1', limit: Number(limit), ...(after !== undefined && { after: readId(after) }) };
}

function readCursor(query: unknown, names: string[]) {
  if (!isObject(query) || Object.keys(query).some((key) => !names.includes(key))) {
    throw invalid('Invalid page query');
  }
  const { limit = '25', after } = query;
  if (typeof limit !== 'string' || !/^(?:[1-9][0-9]?|100)$/.test(limit)) throw invalid('Invalid page limit');
  if (after !== undefined && typeof after !== 'string') throw invalid('Invalid page cursor');
  return { query, limit: Number(limit), ...(after !== undefined && { after: readId(after) }) };
}

/** At least two characters, so the search cannot list every yard. */
export function readDirectoryQuery(input: unknown): { text: string; after?: string } {
  if (!isObject(input) || Object.keys(input).some((key) => key !== 'query' && key !== 'after')) {
    throw invalid('Invalid search');
  }
  const { query, after } = input;
  const text = typeof query === 'string' ? query.trim() : '';
  if ([...text].length < 2 || text.length > TEXT_LIMIT || /\p{C}/u.test(text)) throw invalid('Invalid search text');
  if (after !== undefined && typeof after !== 'string') throw invalid('Invalid page cursor');
  return { text, ...(after !== undefined && { after: readId(after) }) };
}

export function readJoinPage(query: unknown): { limit: number; after?: string } {
  const { query: _, ...page } = readCursor(query, ['limit', 'after']);
  return page;
}

export function readJoinDecision(body: unknown): { status: 'APPROVED' | 'REJECTED'; requestedAt: Date } {
  const { status, requestedAt } = exactBody(body, ['status', 'requestedAt']);
  if (status !== 'APPROVED' && status !== 'REJECTED') throw invalid('status must be APPROVED or REJECTED');
  const time = new Date(typeof requestedAt === 'string' ? requestedAt : NaN);
  if (Number.isNaN(time.getTime())) throw invalid('Invalid request time');
  return { status, requestedAt: time };
}

export function readSearch(body: unknown): YardSearch {
  const { listed, address } = exactBody(body, ['listed', 'address']);
  if (typeof listed !== 'boolean' || typeof address !== 'boolean') throw invalid('Invalid search settings');
  return { listed, address };
}

const YARD_FILTERS: readonly unknown[] = ['PENDING', 'APPROVED', 'REJECTED', 'ALL', 'NO_ADMIN'] satisfies YardFilter[];

/** An empty text lists everything: only administration reads these pages. */
function readSearchText(value: unknown): string {
  const text = value === undefined ? '' : typeof value === 'string' ? value.trim() : null;
  if (text === null || text.length > TEXT_LIMIT || /\p{C}/u.test(text)) throw invalid('Invalid search text');
  return text;
}

export function readAdminYards(input: unknown): { status: YardFilter; text: string; limit: number; after?: string } {
  const { query, ...page } = readCursor(input, ['status', 'query', 'limit', 'after']);
  const { status = 'PENDING' } = query;
  if (!YARD_FILTERS.includes(status)) throw invalid('Invalid status');
  return { status: status as YardFilter, text: readSearchText(query.query), ...page };
}

export function readAdminUsers(input: unknown): { text: string; limit: number; after?: string } {
  const { query, ...page } = readCursor(input, ['query', 'limit', 'after']);
  return { text: readSearchText(query.query), ...page };
}

const NOTE_LIMIT = 300;

/** A rejection of an approved yard goes through the waiting state. */
const DECIDED_FROM: Record<ReviewState, ReviewState[]> = {
  APPROVED: ['PENDING', 'REJECTED'],
  REJECTED: ['PENDING'],
  PENDING: ['APPROVED', 'REJECTED'],
};
const isReview = (value: unknown): value is ReviewState =>
  typeof value === 'string' && Object.hasOwn(DECIDED_FROM, value);

export function readDecision(body: unknown): Omit<YardDecision, 'decidedAt'> & { decidedAt: Date | null } {
  const { status, note, from, decidedAt } = exactBody(body, ['status', 'note', 'from', 'decidedAt']);
  if (!isReview(status) || !isReview(from) || !DECIDED_FROM[status].includes(from)) throw invalid('Invalid status');
  const time = decidedAt === null ? null : new Date(typeof decidedAt === 'string' ? decidedAt : NaN);
  if (time && Number.isNaN(time.getTime())) throw invalid('Invalid decision time');
  if (note !== null && (status !== 'REJECTED' || typeof note !== 'string')) throw invalid('Invalid note');
  const text = note?.trim() || null;
  // Line breaks are fine in a reason. Other control and direction characters could disguise it.
  if (text && (text.length > NOTE_LIMIT || /[^\P{C}\n]/u.test(text))) throw invalid('Invalid note');
  return { status, note: text, from, decidedAt: time };
}

const CAR_LABEL_LIMIT = 40;

const isCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Math.abs(value) <= COORDINATE_LIMIT_M;

export function readMove(body: unknown): Pick<ParkRequest, 'x' | 'y' | 'headingDeg'> {
  const { x, y, headingDeg } = exactBody(body, ['x', 'y', 'headingDeg']);
  if (!isCoordinate(x) || !isCoordinate(y)) throw invalid('Invalid position');
  if (typeof headingDeg !== 'number' || !(Math.abs(headingDeg) <= 360)) throw invalid('Invalid heading');
  return { x, y, headingDeg };
}

export function readPark(body: unknown): ParkRequest {
  const { id, carId, x, y, headingDeg } = exactBody(body, ['id', 'carId', 'x', 'y', 'headingDeg']);
  if (typeof id !== 'string' || (carId !== null && typeof carId !== 'string')) throw invalid('Invalid id');
  if (!isCoordinate(x) || !isCoordinate(y)) throw invalid('Invalid position');
  if (typeof headingDeg !== 'number' || !(Math.abs(headingDeg) <= 360)) throw invalid('Invalid heading');
  return { id: readId(id), carId: carId === null ? null : readId(carId), x, y, headingDeg };
}

const PLATE = /^(?=.*[\p{L}\p{N}])[\p{L}\p{N} -]{1,16}$/u;
const PHONE = /^\+?[\d ()-]{7,24}$/;

/** An empty value clears the field. */
function optionalText(value: unknown, valid: (text: string) => boolean, message: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw invalid(message);
  const text = value.trim();
  if (text && !valid(text)) throw invalid(message);
  return text || null;
}

const readPlate = (value: unknown) =>
  optionalText(value, (text) => PLATE.test(text), 'Invalid plate')?.toUpperCase() ?? null;

const readPhone = (value: unknown) =>
  optionalText(value, (text) => PHONE.test(text) && /^\D*(\d\D*){7,15}$/.test(text), 'Invalid phone number');

function readLabel(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  // Control characters and lone surrogates cannot be shown or stored.
  if (!text || [...text].length > CAR_LABEL_LIMIT || /[\p{Cc}\p{Cs}]/u.test(text)) throw invalid('Invalid label');
  return text;
}

function readSize(value: unknown): CarSize {
  if (typeof value !== 'string' || !Object.hasOwn(CAR_SIZES, value)) throw invalid('Invalid size');
  return value as CarSize;
}

export function readCar(body: unknown): AddCarRequest {
  const keys = isObject(body) && 'plate' in body ? ['label', 'size', 'plate'] : ['label', 'size'];
  const { label, size, plate } = exactBody(body, keys);
  return { label: readLabel(label), size: readSize(size), plate: readPlate(plate) };
}

/** Only the sent fields change. An unknown field or an empty body is refused. */
export function readCarChange(body: unknown): ChangeCarRequest {
  const keys = ['label', 'size', 'plate'].filter((key) => isObject(body) && key in body);
  const { label, size, plate } = exactBody(body, keys);
  if (!keys.length) throw invalid('Nothing to change');
  return {
    ...(label !== undefined && { label: readLabel(label) }),
    ...(size !== undefined && { size: readSize(size) }),
    ...(plate !== undefined && { plate: readPlate(plate) }),
  };
}

export function readContact(body: unknown): Contact & { told: boolean } {
  const keys = isObject(body) && 'told' in body ? ['phone', 'share', 'told'] : ['phone', 'share'];
  const { phone, share, told = false } = exactBody(body, keys);
  if (typeof told !== 'boolean') throw invalid('Invalid consent');
  if (typeof share !== 'boolean') throw invalid('Invalid consent');
  return { phone: readPhone(phone), share, told };
}

export const readPhoneChange = (body: unknown): string | null => readPhone(exactBody(body, ['phone']).phone);

export function readShare(body: unknown): boolean {
  const { share } = exactBody(body, ['share']);
  if (typeof share !== 'boolean') throw invalid('Invalid consent');
  return share;
}

export function readScene(body: unknown, yard: Yard): { scene: YardScene; warnings: Issue[] } {
  const { scene } = exactBody(body, ['scene']);
  const refused = (issues: Issue[]) => new RequestError(422, 'invalid_scene', 'The yard scene has errors', { issues });
  if (Buffer.byteLength(JSON.stringify(scene) ?? '') > SCENE_LIMITS.bytes) throw refused([]);
  const result = parseYardScene(scene, yard);
  if (!result.ok) throw refused(result.errors);
  return { scene: result.scene, warnings: result.warnings };
}

/** Metres per pixel from one millimetre to ten metres. */
const SCALE = [0.001, 10] as const;

export function readPhoto(body: unknown): { placement: PhotoPlacement; jpeg?: Jpeg } {
  const hasImage = isObject(body) && 'image' in body;
  const { image, placement } = exactBody(body, hasImage ? ['image', 'placement'] : ['placement']);
  const { x, y, metresPerPixel, rotationDeg } = exactBody(placement, ['x', 'y', 'metresPerPixel', 'rotationDeg']);
  const within = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && value >= min && value <= max;
  if (
    !within(x, -COORDINATE_LIMIT_M, COORDINATE_LIMIT_M) ||
    !within(y, -COORDINATE_LIMIT_M, COORDINATE_LIMIT_M) ||
    !within(metresPerPixel, ...SCALE) ||
    !within(rotationDeg, -360, 360)
  ) {
    throw invalid('Invalid photo placement');
  }
  const stored = { x, y, metresPerPixel, rotationDeg };
  if (!hasImage) return { placement: stored };
  const refused = new RequestError(422, 'invalid_photo', 'The photo must be a small JPEG');
  if (typeof image !== 'string' || image.length > Math.ceil(PHOTO_LIMITS.bytes / 3) * 4) throw refused;
  const jpeg = cleanJpeg(Buffer.from(image, 'base64'));
  if (!jpeg || Math.max(jpeg.width, jpeg.height) > PHOTO_LIMITS.side) throw refused;
  return { placement: stored, jpeg };
}
