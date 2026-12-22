export interface ReviewState {
  /** Clean saves in a row since the last misread or the last ask. */
  streak: number;
  /** ISO time of the last ask, or null if never asked. */
  lastAskedAt: string | null;
  /** The running binary's marketing version at the last ask, or null if never asked. */
  lastAskedVersion: string | null;
  asks: number;
}

export const REVIEW: {
  STREAK: number;
  FIRST_USE_DAYS: number;
  DAYS_BETWEEN_ASKS: number;
  CORRECTIONS: number;
  PAUSE_MS: number;
  LEGACY_VERSION: string;
};

export function freshReviewState(): ReviewState;
export function readReviewState(raw: string | null, legacyAsked: boolean, now: number | string): ReviewState;
export function isRoughScan(opts: { checkShown?: boolean; changed?: string[] | null }): boolean;
export function afterSave(state: ReviewState | null, opts: { rough: boolean }): ReviewState;
export function shouldAskForReview(opts: {
  state: ReviewState | null;
  now: number | string;
  firstUsedAt: number | string | null;
  version: string;
}): boolean;
export function afterAsk(state: ReviewState | null, opts: { now: number | string; version: string }): ReviewState;
export function firstUsedAt(createdAts: (string | null | undefined)[]): string | null;

export const APP_STORE_URL: string;
export const WRITE_REVIEW_URL: string;
export const SHARE_LINE: string;
export function shareMessage(): string;
export const TAX_EXPORTS: string[];
export function shouldOfferShare(opts: { offered?: boolean; succeeded?: boolean; exportKey?: string }): boolean;
