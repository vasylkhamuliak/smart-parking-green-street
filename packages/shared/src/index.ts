/** HTTP contract between apps/web and apps/api. All routes start with /api. */
import type { Issue, YardDocument } from '@spgs/yard';

/** GET /yards: YardListItem[], the most recently saved first. */
export interface YardListItem {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
}

/** GET /yards/:id, POST /yards (201) and PUT /yards/:id. */
export interface StoredYard {
  id: string;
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
 * POST /yards. The client chooses document.yard.id, which must be a UUID. If the
 * id is already stored, the answer is 409, so a repeated request never creates
 * a second yard.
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
  /**
   * 409: the stored revision is not the one the save started from. currentRevision
   * is set. It can be the client's own save whose response was lost, so compare
   * the stored document with the one sent before reporting a conflict.
   */
  | 'revision_conflict'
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
  };
}

/** GET /health: 200 when the database answers, otherwise 503. */
export interface Health {
  status: 'ok' | 'unavailable';
  /** Present only in the throwaway test stack. Tests refuse to write anywhere else. */
  environment?: 'test';
}
