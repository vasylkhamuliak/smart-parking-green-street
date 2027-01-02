import type { useTranslations } from 'next-intl';
import {
  CAR_SIZES,
  MARK_FRESH_MS,
  MEMBER_CARS,
  carsOverlap,
  displacedMarks,
  fitsYard,
  isFresh,
  marksToClose,
  parkingSpaces,
  spaceState,
  vehicleFootprint,
  type CarSize,
  type YardDocument,
} from '@spgs/yard';
import type { Contact, MoveRequest, ParkingMark, ParkingState, ParkRequest, YardCar } from '@spgs/shared';
import { catalogs } from '../i18n/locale';
import { demoYard, translateDemo } from '../editor/demo';
import { demoScene } from '../scene3d/EditorStage';
import { rememberParking, type Memory } from './memory';
import type { ParkingSource } from './use-parking';

type Text = ReturnType<typeof useTranslations<'demo'>>;

/** A mark as the server stores it: who made it and when, without what is judged on every reading. */
type Row = Pick<ParkingMark, 'id' | 'center' | 'headingDeg' | 'own' | 'carId'> & {
  length: number;
  width: number;
  confirmedAt: number;
};

interface Demo {
  doc: YardDocument;
  revision: number;
  marks: Row[];
  cars: YardCar[];
  contact: Contact;
  /** Instead of the browser storage, so a reload also forgets the usual place. */
  memory: Map<string, string>;
}

const HOUR_MS = 60 * 60 * 1000;
/** Every so many cars was marked too long ago to be trusted, to show what unknown looks like. */
const EVERY_OLD = 7;

/** Where the parking screen keeps what it remembers of a visitor without an account. */
export const DEMO_SCOPE = 'parking:demo:';

/** Lives as long as the tab: moving between the demo map and its editor keeps it, a reload starts over. */
let demo: Demo | undefined;

function start(t: Text): Demo {
  const { yard, snapshot } = demoYard(t);
  const sizes = new Map(snapshot?.vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const marks = (snapshot?.positions ?? []).map(({ vehicleId, center, headingDeg }, index): Row => {
    const { length, width } = sizes.get(vehicleId) ?? CAR_SIZES.medium;
    const age = index % EVERY_OLD === EVERY_OLD - 1 ? MARK_FRESH_MS + HOUR_MS : (index % 5) * HOUR_MS;
    const confirmedAt = Date.now() - age;
    return { id: crypto.randomUUID(), center, headingDeg, length, width, own: false, carId: null, confirmedAt };
  });
  const car = { id: crypto.randomUUID(), label: t('myCar'), plate: null, ...CAR_SIZES.medium };
  const memory = new Map<string, string>();
  // The visitor comes home: a usual place is known, and one tap parks there.
  const standing = marks.map((mark) => ({ ...mark, fresh: true }));
  const usual = parkingSpaces(yard).find((space) => spaceState(space, standing) === 'free');
  if (usual) rememberParking(memoryOf(memory), DEMO_SCOPE, car.id, usual);
  return { doc: { yard }, revision: 1, marks, cars: [car], contact: { phone: null, share: false }, memory };
}

const memoryOf = (map: Map<string, string>): Memory => ({
  read: (key) => map.get(key) ?? null,
  write: (key, value) => void map.set(key, value),
});

const current = (t: Text) => (demo ??= start(t));

/** The plan for the demo editor. */
export function demoPlan(t: Text): YardDocument {
  return translateDemo(current(t).doc, t);
}

/** Keeps what was drawn in the demo editor, so the map shows it. */
export function keepDemoPlan(t: Text, doc: YardDocument): void {
  const store = current(t);
  if (doc === store.doc) return;
  store.doc = doc;
  store.revision++;
}

/** The car of the visitor keeps its original name only in the language of the interface. */
const carName = (t: Text, label: string | null) =>
  label && Object.values(catalogs).some((catalog) => catalog.demo.myCar === label) ? t('myCar') : label;

function judge(row: Row, { yard }: YardDocument, now: number) {
  const shape = vehicleFootprint(row, row);
  const fresh = isFresh(row.confirmedAt, now) && fitsYard(yard, shape);
  return { id: row.id, shape, fresh, confirmedAt: row.confirmedAt };
}

function read(store: Demo, t: Text): ParkingState {
  const now = Date.now();
  const marks = store.marks.map((row): ParkingMark => {
    const car = store.cars.find((item) => item.id === row.carId);
    const { confirmedAt, ...mark } = row;
    return {
      ...mark,
      label: car ? carName(t, car.label) : null,
      plate: car?.plate ?? null,
      phone: null,
      confirmedAt: new Date(confirmedAt).toISOString(),
      fresh: judge(row, store.doc, now).fresh,
      // The visitor administers the invented yard, as in an own cabinet.
      canEnd: true,
      canConfirm: true,
      canMove: false,
    };
  });
  return {
    now: new Date(now).toISOString(),
    layoutRevision: store.revision,
    marks,
    cars: store.cars.map((car) => ({ ...car, label: carName(t, car.label) })),
    contact: store.contact,
  };
}

function refuse(code: 'space_taken' | 'does_not_fit' | 'limit_reached' | 'not_found'): never {
  throw new Error(code);
}

function park(store: Demo, { id, carId, x, y, headingDeg }: ParkRequest): void {
  if (store.marks.some((row) => row.id === id)) return;
  const car = store.cars.find((item) => item.id === carId);
  if (carId && !car) refuse('not_found');
  const { length, width } = car ?? CAR_SIZES.medium;
  const row: Row = { id, carId, center: { x, y }, headingDeg, length, width, own: true, confirmedAt: Date.now() };
  const shape = vehicleFootprint(row, row);
  if (!fitsYard(store.doc.yard, shape)) refuse('does_not_fit');
  // A car stands in one place, so its earlier mark moves here.
  const others = store.marks.filter((other) => !carId || other.carId !== carId);
  const judged = others.map((other) => judge(other, store.doc, row.confirmedAt));
  const displaced = displacedMarks(shape, judged) ?? refuse('space_taken');
  // The visitor administers the yard, so only the limit of the yard applies.
  const closed = marksToClose(judged.filter((other) => !displaced.includes(other.id))) ?? refuse('limit_reached');
  store.marks = [...others.filter((other) => !displaced.includes(other.id) && !closed.includes(other.id)), row];
}

function act(store: Demo, markId: string, action: string): void {
  if (action === 'leave') {
    store.marks = store.marks.filter((row) => row.id !== markId);
    return;
  }
  const row = store.marks.find((item) => item.id === markId) ?? refuse('not_found');
  const now = Date.now();
  const shape = vehicleFootprint(row, row);
  if (!fitsYard(store.doc.yard, shape)) refuse('does_not_fit');
  const taken = store.marks.some((other) => {
    const judged = judge(other, store.doc, now);
    return other.id !== markId && judged.fresh && carsOverlap(shape, judged.shape);
  });
  if (taken) refuse('space_taken');
  row.confirmedAt = now;
}

function move(store: Demo, markId: string, { x, y, headingDeg }: MoveRequest): void {
  const row = store.marks.find((item) => item.id === markId) ?? refuse('not_found');
  const moved = { ...row, center: { x, y }, headingDeg, confirmedAt: Date.now() };
  const shape = vehicleFootprint(moved, moved);
  if (!fitsYard(store.doc.yard, shape)) refuse('does_not_fit');
  const others = store.marks.filter((other) => other.id !== markId);
  const judged = others.map((other) => judge(other, store.doc, moved.confirmedAt));
  const displaced = displacedMarks(shape, judged) ?? refuse('space_taken');
  store.marks = [...others.filter((other) => !displaced.includes(other.id)), moved];
}

type CarBody = { label?: string; size?: CarSize; plate?: string | null };

const plateOf = (plate: string | null | undefined) => plate?.trim().toUpperCase() || null;

function addCar(store: Demo, { label = '', size = 'medium', plate }: CarBody): void {
  if (store.cars.some((car) => car.label === label)) return;
  if (store.cars.length >= MEMBER_CARS) refuse('limit_reached');
  store.cars.push({ id: crypto.randomUUID(), label, plate: plateOf(plate), ...CAR_SIZES[size] });
}

function changeCar(store: Demo, carId: string, { size, plate, ...named }: CarBody): void {
  const car = store.cars.find((item) => item.id === carId) ?? refuse('not_found');
  Object.assign(car, named, size && CAR_SIZES[size], plate !== undefined && { plate: plateOf(plate) });
}

function removeCar(store: Demo, carId: string): void {
  store.cars = store.cars.filter((car) => car.id !== carId);
  store.marks = store.marks.filter((row) => row.carId !== carId);
}

/** The bodies come from the same forms that send them to the server, which checks them there. */
function apply(store: Demo, path: string, body: object, method: string): void {
  const [kind, id, action] = path.split('/');
  if (kind === 'contact') store.contact = body as Contact;
  else if (action === 'move') move(store, id!, body as MoveRequest);
  else if (kind === 'parking') return id ? act(store, id, action!) : park(store, body as ParkRequest);
  else if (!id) addCar(store, body as CarBody);
  else if (method === 'DELETE') removeCar(store, id);
  else changeCar(store, id, body as CarBody);
}

/** The parking screen on an invented yard. Nothing leaves the browser. */
export function demoSource(t: Text): ParkingSource {
  return {
    memory: memoryOf(current(t).memory),
    yard: async () => {
      const store = current(t);
      const document = demoPlan(t);
      const at = new Date().toISOString();
      const { revision } = store;
      return {
        id: document.yard.id,
        revision,
        document,
        role: 'ADMIN',
        review: 'APPROVED',
        reviewNote: null,
        place: { address: null, point: null },
        viewer: false,
        createdAt: at,
        updatedAt: at,
        warnings: [],
      };
    },
    state: async () => read(current(t), t),
    scene: async () => demoScene,
    change: async (path, body, method) => {
      apply(current(t), path, body, method);
      return read(current(t), t);
    },
  };
}
