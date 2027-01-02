/** HTTP contract between apps/web and apps/api. All routes start with /api. */
import type { Issue, SpaceState, StandingCar, YardDocument, YardScene, YardSketch } from '@spgs/yard';

/** A yard summary returned in a page from GET /yards. */
export interface YardListItem {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
  review: ReviewState;
}

/** An application administrator approves a new yard before people can be invited into it. */
export type ReviewState = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Where a yard is. Both are optional and are personal data. */
export interface Place {
  address: string | null;
  point: { lat: number; lng: number } | null;
}

export type YardRole = 'ADMIN' | 'RESIDENT';

/** GET /yards/:id, POST /yards (201) and PUT /yards/:id. */
export interface StoredYard {
  id: string;
  role: YardRole;
  review: ReviewState;
  /** Why the yard was rejected, for its administrator. */
  reviewNote: string | null;
  place: Place;
  /** true for an application administrator who is not a member: everything is readable, nothing can change. */
  viewer: boolean;
  /** Starts at 1 and grows by 1 with each save. */
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** document.yard.id always equals id. */
  document: YardDocument;
  /** At most WARNING_LIMIT items from @spgs/yard. A full list can be incomplete. */
  warnings: Issue[];
}

/**
 * POST /yards. The client supplies a UUID creation key in document.yard.id.
 * The server assigns the stored id. Reusing a key in the same account returns 409.
 */
export interface CreateYardRequest {
  document: YardDocument;
}

/** PUT /yards/:id. revision is the one the edit started from. */
export interface UpdateYardRequest {
  revision: number;
  document: YardDocument;
}

export type ApiErrorCode =
  /** 400: malformed JSON, body or id. */
  | 'invalid_request'
  /** 404 */
  | 'not_found'
  | 'unauthorized'
  /** 403: the password that confirms a change of the own account is wrong. */
  | 'wrong_password'
  | 'forbidden'
  /** 409: the account already has as many waiting yards as it may. */
  | 'yard_limit'
  /** 409: the yard is not approved, so it cannot invite. */
  | 'yard_pending'
  /** 409: the request to join was rejected less than a day ago. */
  | 'join_wait'
  /** 409: the account already has as many waiting requests as it may. */
  | 'join_limit'
  | 'rate_limited'
  | 'account_conflict'
  | 'invalid_invitation'
  /**
   * 409: the stored revision is not the one the save started from. currentRevision
   * is set. It can be the client's own save whose response was lost, so compare
   * the stored document with the one sent before reporting a conflict.
   */
  | 'revision_conflict'
  /** 422: the scene or the photo of a yard was refused. */
  | 'invalid_scene'
  | 'invalid_photo'
  /** 409: a fresh mark of another car already covers this place. */
  | 'space_taken'
  /** 422: the car would leave the boundary or cover an obstacle or a barrier. */
  | 'does_not_fit'
  /** 429: too many active marks or cars. */
  | 'limit_reached'
  /** 413 */
  | 'payload_too_large'
  /** 422: the validator found errors. issues is set. */
  | 'invalid_yard'
  /** 500 */
  | 'internal';

export interface ApiError {
  error: {
    code: ApiErrorCode;
    message: string;
    issues?: Issue[];
    currentRevision?: number;
    currentId?: string;
  };
}

/** GET /health: 200 when the database answers, otherwise 503. */
export interface Health {
  status: 'ok' | 'unavailable';
  /** Present only in the throwaway test stack. Tests refuse to write anywhere else. */
  environment?: 'test';
}

/** The approval to create yards. NONE means that no request was sent. */
export interface Account {
  id: string;
  /** The sign-in name: a username, or the email of a registered account. */
  username: string;
  /** What the person is called. An account without a name has its username here. */
  name: string;
  /** Reviews new yards, and may read any yard without changing it. */
  appAdmin: boolean;
  /** The person has not read yet that the administrators of a yard see the phone. */
  phoneNotice?: true;
}

/** A person as the administrators of a yard see them. */
export interface Person {
  id: string;
  name: string;
  username: string;
}

/** An item of GET /admin/yards, and the answer of every change of one yard there. */
export interface AdminYard extends Place {
  id: string;
  name: string;
  status: ReviewState;
  note: string | null;
  members: number;
  /** Empty when nobody is left to administer the yard. */
  admins: Person[];
  /** null when the account that created the yard is gone. */
  creator: Person | null;
  requestedAt: string | null;
  decidedAt: string | null;
  /** null for a yard without a plan, or with a very large one. */
  sketch: YardSketch | null;
}

export type YardFilter = ReviewState | 'ALL' | 'NO_ADMIN';

export interface AdminYardPage {
  items: AdminYard[];
  /** The id to continue after. After a change continue after the last item that is still shown. */
  nextAfter: string | null;
  /** How many yards match the filter and the search. */
  total: number;
}

/**
 * PUT /admin/yards/:id. PENDING takes a decision back. A note goes only with a rejection. `from` and `decidedAt` are
 * what the administrator saw: 404 when somebody else decided meanwhile.
 */
export interface YardDecision {
  status: ReviewState;
  note: string | null;
  from: ReviewState;
  decidedAt: string | null;
}

/** POST /admin/yards/:id/admins. A person in sight goes by id, because a sign-in name can pass to somebody else. */
export type Appointment = { userId: string } | { username: string };

/** GET /admin/summary. */
export interface AdminSummary {
  pending: number;
  yards: number;
  withoutAdmin: number;
  accounts: number;
}

/** An item of GET /admin/users, with the stored email, which a sign-in name need not be. */
export interface AdminUser extends Account {
  email: string | null;
  cars: number;
  yards: {
    id: string;
    name: string;
    address: string | null;
    role: YardRole;
    /** Without this account the yard has no administrator. */
    onlyAdmin: boolean;
  }[];
}

export interface AdminUserPage {
  items: AdminUser[];
  nextAfter: string | null;
  total: number;
}

/** POST /admin/users/:id/password. Shown once and stored only as a hash. */
export interface NewPassword {
  password: string;
}

/** GET /yards/:id/members, for its administrators, who reach the owner of a car by the phone. */
export interface YardMembers {
  items: (Person & { role: YardRole; phone: string | null })[];
}

export interface YardPage {
  items: YardListItem[];
  nextAfter: string | null;
}

/** An own car that stands in a yard now. */
export interface OwnMark {
  /** Of the car. */
  id: string;
  label: string | null;
  /** The number of the space under it. */
  space: string | null;
  confirmedAt: string;
  fresh: boolean;
}

/** An item of GET /account/yards: a yard of the signed-in person as it is now. */
export interface OwnYard {
  id: string;
  name: string;
  address: string | null;
  role: YardRole;
  review: ReviewState;
  /** Waiting requests to join, for an administrator. */
  pending: number;
  /** null for a very large plan, which has no states and cars here either. */
  sketch: YardSketch | null;
  /** In the order of the spaces of the sketch. */
  spaces: SpaceState[];
  cars: (StandingCar & { own: boolean })[];
  own: OwnMark[];
}

export interface OwnRequest {
  yardId: string;
  name: string;
  address: string | null;
  state: 'waiting' | 'rejected';
  requestedAt: string;
}

/** GET /account/yards. The yard where an own car stands comes first. */
export interface OwnYards {
  /** The clock of the server, for ages. */
  now: string;
  items: OwnYard[];
  requests: OwnRequest[];
}

/** An item of GET /account/managed: a yard that the signed-in person administers. */
export interface ManagedYard {
  id: string;
  name: string;
  pending: number;
}

export interface OwnCarYard {
  id: string;
  name: string;
  address: string | null;
  cars: (YardCar & { parked: boolean; space: string | null })[];
  /** Neighbours of this yard see the phone. Its administrators see it anyway. */
  share: boolean;
}

/** GET /account/cars. */
export interface OwnCars {
  phone: string | null;
  yards: OwnCarYard[];
}

/** GET and PUT /account/profile. */
export interface Profile {
  name: string;
  username: string;
  email: string | null;
  appAdmin: boolean;
  /** These yards have no other administrator. */
  onlyAdminOf: { id: string; name: string; address: string | null }[];
}

/** PUT /account/profile. The password goes only with another email. */
export interface ProfileChange {
  name: string;
  email: string | null;
  password: string | null;
}

/** Where an account stands with a yard of the search. */
export type JoinState = 'none' | 'waiting' | 'rejected' | 'member';

/** GET /yards/directory. Only what the administrator of the yard shows. */
export interface DirectoryPage {
  items: { id: string; name: string; address: string | null; state: JoinState }[];
  nextAfter: string | null;
}

/** GET /yards/:id/join-requests. */
export interface JoinRequestPage {
  items: { userId: string; name: string; username: string; requestedAt: string }[];
  nextAfter: string | null;
  pending: number;
}

/** GET and PUT /yards/:id/search: whether the yard is found by name, and shown with its address. */
export interface YardSearch {
  listed: boolean;
  address: boolean;
}

/** An invitation that still works. Its id is no secret: the link cannot be made from it. */
export interface ActiveInvitation {
  id: string;
  createdAt: string;
  expiresAt: string;
}

/** POST /yards/:id/invitations. The only answer with the token. */
export interface InvitationLink extends ActiveInvitation {
  token: string;
}

/** GET /yards/:id/invitations: the newest ones, and how many there are. */
export interface ActiveInvitations {
  total: number;
  items: ActiveInvitation[];
}

export interface YardCar {
  id: string;
  label: string | null;
  plate: string | null;
  length: number;
  width: number;
}

/** PUT /yards/:id/contact. The own phone number and the consent to show it to members of this yard. */
export interface Contact {
  phone: string | null;
  share: boolean;
  /** The form said that administrators see the number too. Only in the request. */
  told?: boolean;
}

/** A car that stands in the yard now. It holds nothing about who reported it. */
export interface ParkingMark {
  id: string;
  center: { x: number; y: number };
  headingDeg: number;
  length: number;
  width: number;
  /** The label the owner wrote. null for an unknown car. */
  label: string | null;
  plate: string | null;
  /** Of the owner of the car, only for a fresh mark, someone else's car and with the owner's consent. */
  phone: string | null;
  /** Made by the signed-in account. */
  own: boolean;
  /** Set only on an own mark of a saved car. */
  carId: string | null;
  confirmedAt: string;
  /** false after MARK_FRESH_MS, or when the mark no longer fits the current plan. */
  fresh: boolean;
  /** May end this mark. */
  canEnd: boolean;
  canConfirm: boolean;
  /** May move this car: a yard or an application administrator. */
  canMove: boolean;
}

/** GET /yards/:id/parking, and the answer of every change below it. */
export interface ParkingState {
  /** The clock of the server, for ages. */
  now: string;
  layoutRevision: number;
  marks: ParkingMark[];
  /** The cars of the signed-in account in this yard. */
  cars: YardCar[];
  /** The own phone number and consent of the signed-in account. */
  contact: Contact;
}

export interface StatisticsMetric {
  occupiedMinutes: number;
  unknownMinutes: number;
  coverage: number;
  averageOccupied: number;
}

export interface StatisticsHour {
  start: string;
  localHour: string;
  offsetMinutes: number;
  durationMinutes: number;
  yard: StatisticsMetric;
  spaces: Record<string, StatisticsMetric>;
}

/** GET /yards/:id/statistics. Only a yard administrator may read history. */
export interface YardStatistics {
  status: 'ok' | 'suppressed' | 'unavailable';
  day: string;
  timezone: 'Europe/Kyiv';
  hours: StatisticsHour[];
  meanSessionMinutes: number | null;
}

/** POST /yards/:id/parking. A repeated id changes nothing. */
export interface MoveRequest {
  x: number;
  y: number;
  headingDeg: number;
}

export interface ParkRequest {
  id: string;
  /** null marks an unknown car. */
  carId: string | null;
  x: number;
  y: number;
  headingDeg: number;
}

/** POST /yards/:id/cars. */
export interface AddCarRequest {
  label: string;
  size: 'small' | 'medium' | 'large';
  plate?: string | null;
}

/** PUT /yards/:id/cars/:carId. Only the sent fields change. */
export type ChangeCarRequest = Partial<AddCarRequest>;

/** The largest underlay: the browser scales and compresses a picture to fit these. */
export const PHOTO_LIMITS = { bytes: 700 * 1024, side: 2048 } as const;

/** GET, PUT and DELETE /yards/:id/scene. Warnings come with a stored scene. */
export interface YardSceneState {
  scene: YardScene | null;
  warnings: Issue[];
}

/** Where the underlay lies on the plan: its top left corner, its scale and its turn around that corner. */
export interface PhotoPlacement {
  x: number;
  y: number;
  metresPerPixel: number;
  rotationDeg: number;
}

export interface YardPhoto {
  /** A JPEG in base64, without metadata. */
  image: string;
  width: number;
  height: number;
  placement: PhotoPlacement;
}

/** GET, PUT and DELETE /yards/:id/photo. PUT takes a placement and, to replace the picture, an image. */
export interface YardPhotoState {
  photo: YardPhoto | null;
}
