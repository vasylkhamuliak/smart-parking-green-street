import { sceneSchema } from '@spgs/yard';
const text = { type: 'string' };
const number = { type: 'number' };
const integer = { type: 'integer' };
export const uuid = { ...text, format: 'uuid' };
const instant = { ...text, format: 'date-time' };
const token = { ...text, pattern: '^[A-Za-z0-9_-]{43}$' };
const version = { type: 'integer', enum: [1] };
export const ref = (name: string) => ({ $ref: '#/components/schemas/' + name });
const array = (items: object) => ({ type: 'array', items });
const oneOf = (...values: string[]) => ({ ...text, enum: values });
const shape = (properties: Record<string, object>, optional: string[] = []) => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  additionalProperties: false,
});

export const digest = { ...text, pattern: '^[0-9a-f]{64}$' };
const invitation = { id: digest, createdAt: instant, expiresAt: instant };
const person = { id: uuid, username: text, name: text };
const labeled = { id: text, label: text };
const point = ref('Point');
const points = array(point);
const vehicle = shape({ ...labeled, length: number, width: number }, ['label']);
const position = shape({ vehicleId: text, center: point, headingDeg: number });
const review = oneOf('PENDING', 'APPROVED', 'REJECTED');
const yardSummary = { id: uuid, name: text, revision: integer, updatedAt: instant, review };
const orNull = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });
const place = {
  address: orNull({ ...text, maxLength: 200 }),
  point: orNull(
    shape({ lat: { ...number, minimum: -90, maximum: 90 }, lng: { ...number, minimum: -180, maximum: 180 } }),
  ),
};
const password = { ...text, format: 'password', minLength: 10, maxLength: 128, description: 'At most 128 UTF-8 bytes' };

export const schemas = {
  Empty: { type: 'object', additionalProperties: false },
  Point: shape({ x: number, y: number }),
  Issue: shape({ code: text, path: text, message: text, severity: oneOf('warning', 'error') }),
  Yard: shape(
    {
      schemaVersion: version,
      id: uuid,
      name: text,
      boundary: shape({ vertices: points }),
      entrances: array(
        shape({ ...labeled, kind: oneOf('entry', 'exit', 'both'), start: point, end: point }, ['label']),
      ),
      barriers: array(
        shape({ ...labeled, kind: oneOf('fence', 'barrier'), path: points, thickness: number }, ['label', 'thickness']),
      ),
      obstacles: array(
        shape({ ...labeled, kind: oneOf('building', 'tree', 'pole', 'other'), polygon: points }, ['label']),
      ),
      parkingZones: array(shape({ ...labeled, kind: oneOf('allowed', 'forbidden'), polygon: points }, ['label'])),
      parkingSpaces: array(
        shape(
          {
            ...labeled,
            kind: oneOf('standard', 'accessible', 'electric'),
            center: point,
            headingDeg: number,
            length: number,
            width: number,
          },
          ['label'],
        ),
      ),
    },
    ['parkingSpaces'],
  ),
  Snapshot: shape({ schemaVersion: version, yardId: uuid, vehicles: array(vehicle), positions: array(position) }),
  Document: shape({ yard: ref('Yard'), snapshot: ref('Snapshot') }, ['snapshot']),
  Place: shape(place),
  CreateYard: shape({ document: ref('Document'), place: ref('Place') }, ['place']),
  ReviewState: shape({ review }),
  UpdateYard: shape({ revision: { ...integer, minimum: 1, maximum: 2147483646 }, document: ref('Document') }),
  YardSummary: shape(yardSummary),
  YardPage: shape({ items: array(ref('YardSummary')), nextAfter: { anyOf: [uuid, { type: 'null' }] } }),
  StoredYard: shape({
    id: uuid,
    role: oneOf('ADMIN', 'RESIDENT'),
    review,
    reviewNote: orNull(text),
    place: ref('Place'),
    viewer: { type: 'boolean' },
    revision: integer,
    updatedAt: instant,
    createdAt: instant,
    document: ref('Document'),
    warnings: array(ref('Issue')),
  }),
  SceneBody: shape({ scene: sceneSchema() }),
  YardSceneState: shape({ scene: { anyOf: [sceneSchema(), { type: 'null' }] }, warnings: array(ref('Issue')) }),
  PhotoBody: shape({ image: text, placement: ref('PhotoPlacement') }, ['image']),
  PhotoPlacement: shape({ x: number, y: number, metresPerPixel: number, rotationDeg: number }),
  YardPhotoState: shape({
    photo: {
      anyOf: [
        shape({ image: text, width: integer, height: integer, placement: ref('PhotoPlacement') }),
        { type: 'null' },
      ],
    },
  }),
  YardCar: shape({
    id: uuid,
    label: { anyOf: [text, { type: 'null' }] },
    plate: { anyOf: [text, { type: 'null' }] },
    length: number,
    width: number,
  }),
  Contact: shape(
    { phone: { anyOf: [text, { type: 'null' }] }, share: { type: 'boolean' }, told: { type: 'boolean' } },
    ['told'],
  ),
  PhoneNotice: shape({ accountId: uuid }),
  CarChange: {
    ...shape(
      {
        label: { ...text, minLength: 1, maxLength: 40 },
        size: oneOf('small', 'medium', 'large'),
        plate: { anyOf: [text, { type: 'null' }] },
      },
      ['label', 'size', 'plate'],
    ),
    minProperties: 1,
  },
  ParkingMark: shape({
    id: uuid,
    center: point,
    headingDeg: number,
    length: number,
    width: number,
    label: { anyOf: [text, { type: 'null' }] },
    plate: { anyOf: [text, { type: 'null' }] },
    phone: { anyOf: [text, { type: 'null' }] },
    own: { type: 'boolean' },
    carId: { anyOf: [uuid, { type: 'null' }] },
    confirmedAt: instant,
    fresh: { type: 'boolean' },
    canEnd: { type: 'boolean' },
    canConfirm: { type: 'boolean' },
    canMove: { type: 'boolean' },
  }),
  ParkingState: shape({
    now: instant,
    layoutRevision: integer,
    marks: array(ref('ParkingMark')),
    cars: array(ref('YardCar')),
    contact: ref('Contact'),
  }),
  StatisticsMetric: shape({
    occupiedMinutes: number,
    unknownMinutes: number,
    coverage: number,
    averageOccupied: number,
  }),
  StatisticsHour: shape({
    start: instant,
    localHour: text,
    offsetMinutes: integer,
    durationMinutes: number,
    yard: ref('StatisticsMetric'),
    spaces: { type: 'object', additionalProperties: ref('StatisticsMetric') },
  }),
  YardStatistics: shape({
    status: oneOf('ok', 'suppressed', 'unavailable'),
    day: { ...text, format: 'date' },
    timezone: oneOf('Europe/Kyiv'),
    hours: array(ref('StatisticsHour')),
    meanSessionMinutes: { anyOf: [number, { type: 'null' }] },
  }),
  Move: shape({ x: number, y: number, headingDeg: number }),
  Park: shape({ id: uuid, carId: { anyOf: [uuid, { type: 'null' }] }, x: number, y: number, headingDeg: number }),
  AddCar: shape(
    { label: { ...text, minLength: 1, maxLength: 40 }, size: oneOf('small', 'medium', 'large'), plate: text },
    ['plate'],
  ),
  Credentials: shape({
    username: { ...text, maxLength: 254, description: 'A username, or the email of a registered account' },
    password,
  }),
  Registration: shape({
    name: { ...text, minLength: 1, maxLength: 60 },
    email: { ...text, format: 'email', maxLength: 254 },
    password,
  }),
  Account: shape(
    { id: uuid, username: text, name: text, appAdmin: { type: 'boolean' }, phoneNotice: { const: true } },
    ['phoneNotice'],
  ),
  Person: shape(person),
  AdminYard: shape({
    id: uuid,
    name: text,
    status: review,
    note: orNull(text),
    members: integer,
    admins: array(ref('Person')),
    creator: orNull(ref('Person')),
    requestedAt: orNull(instant),
    decidedAt: orNull(instant),
    sketch: orNull(ref('YardSketch')),
    ...place,
  }),
  YardSketch: shape({
    boundary: array(ref('Point')),
    obstacles: array(shape({ tree: { type: 'boolean' }, polygon: array(ref('Point')) })),
    spaces: array(
      shape({ center: ref('Point'), headingDeg: number, length: number, width: number, label: orNull(text) }),
    ),
  }),
  AdminYardPage: shape({ items: array(ref('AdminYard')), nextAfter: orNull(uuid), total: integer }),
  AdminSummary: shape({ pending: integer, yards: integer, withoutAdmin: integer, accounts: integer }),
  AdminUser: shape({
    ...person,
    appAdmin: { type: 'boolean' },
    email: orNull(text),
    cars: integer,
    yards: array(
      shape({
        id: uuid,
        name: text,
        address: orNull(text),
        role: oneOf('ADMIN', 'RESIDENT'),
        onlyAdmin: { type: 'boolean' },
      }),
    ),
  }),
  AdminUserPage: shape({ items: array(ref('AdminUser')), nextAfter: orNull(uuid), total: integer }),
  NewPassword: shape({ password: text }),
  YardMembers: shape({ items: array(shape({ ...person, role: oneOf('ADMIN', 'RESIDENT'), phone: orNull(text) })) }),
  OwnYards: shape({
    now: instant,
    items: array(
      shape({
        id: uuid,
        name: text,
        address: orNull(text),
        role: oneOf('ADMIN', 'RESIDENT'),
        review,
        pending: integer,
        sketch: orNull(ref('YardSketch')),
        spaces: array(oneOf('free', 'taken', 'unknown')),
        cars: array(
          shape({
            center: point,
            headingDeg: number,
            length: number,
            width: number,
            fresh: { type: 'boolean' },
            own: { type: 'boolean' },
          }),
        ),
        own: array(
          shape({
            id: uuid,
            label: orNull(text),
            space: orNull(text),
            confirmedAt: instant,
            fresh: { type: 'boolean' },
          }),
        ),
      }),
    ),
    requests: array(
      shape({
        yardId: uuid,
        name: text,
        address: orNull(text),
        state: oneOf('waiting', 'rejected'),
        requestedAt: instant,
      }),
    ),
  }),
  ManagedYards: shape({ items: array(shape({ id: uuid, name: text, pending: integer })) }),
  OwnCars: shape({
    phone: orNull(text),
    yards: array(
      shape({
        id: uuid,
        name: text,
        address: orNull(text),
        share: { type: 'boolean' },
        cars: array(
          shape({
            id: uuid,
            label: orNull(text),
            plate: orNull(text),
            length: number,
            width: number,
            parked: { type: 'boolean' },
            space: orNull(text),
          }),
        ),
      }),
    ),
  }),
  Phone: shape({ phone: orNull(text) }),
  Share: shape({ share: { type: 'boolean' } }),
  Profile: shape({
    name: text,
    username: text,
    email: orNull(text),
    appAdmin: { type: 'boolean' },
    onlyAdminOf: array(shape({ id: uuid, name: text, address: orNull(text) })),
  }),
  ProfileChange: shape({ name: { ...text, maxLength: 60 }, email: orNull(text), password: orNull(password) }),
  PasswordChange: shape({ password, next: password }),
  PasswordProof: shape({ password }),
  Appointment: { oneOf: [shape({ username: { ...text, maxLength: 254 } }), shape({ userId: uuid })] },
  AccountChange: shape({ name: text, email: orNull(text) }),
  Decision: shape({
    status: review,
    note: orNull({ ...text, maxLength: 300 }),
    from: review,
    decidedAt: orNull(instant),
  }),
  AccountState: shape({ account: { anyOf: [ref('Account'), { type: 'null' }] } }),
  Join: shape({ token, account: { anyOf: [ref('Registration'), { type: 'null' }] } }),
  Joined: shape({ yardId: uuid }),
  Invitation: shape({ ...invitation, token }),
  ActiveInvitations: shape({ total: integer, items: array(shape(invitation)) }),
  JoinState: shape({ state: oneOf('none', 'waiting', 'rejected', 'member') }),
  DirectoryPage: shape({
    items: array(
      shape({ id: uuid, name: text, address: orNull(text), state: oneOf('none', 'waiting', 'rejected', 'member') }),
    ),
    nextAfter: orNull(uuid),
  }),
  JoinRequestPage: shape({
    items: array(shape({ userId: uuid, name: text, username: text, requestedAt: instant })),
    nextAfter: orNull(uuid),
    pending: integer,
  }),
  JoinDecision: shape({ status: oneOf('APPROVED', 'REJECTED'), requestedAt: instant }),
  YardSearch: shape({ listed: { type: 'boolean' }, address: { type: 'boolean' } }),
  Health: shape({ status: oneOf('ok', 'unavailable'), environment: oneOf('test') }, ['environment']),
  Error: shape({
    error: shape(
      {
        code: oneOf(
          'invalid_request',
          'not_found',
          'unauthorized',
          'wrong_password',
          'forbidden',
          'yard_limit',
          'yard_pending',
          'join_wait',
          'join_limit',
          'rate_limited',
          'account_conflict',
          'invalid_invitation',
          'revision_conflict',
          'space_taken',
          'does_not_fit',
          'limit_reached',
          'payload_too_large',
          'invalid_yard',
          'internal',
        ),
        message: text,
        issues: array(ref('Issue')),
        currentRevision: integer,
        currentId: uuid,
      },
      ['issues', 'currentRevision', 'currentId'],
    ),
  }),
};
