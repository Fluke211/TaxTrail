import type { PositionedText } from './nativeReceipt';
import type { SelfCheckTier } from './selfCheck';

/** What a scan with the switch on records, for the diagnostics export. */
export interface ReadingRecord {
  v: 1;
  /** Which text the receipt holds: today's, or lines rebuilt from positions. */
  path: 'text' | 'positions';
  /** What became of the positions reading. */
  positions: 'chosen' | 'not chosen' | 'not in this build' | 'unknown module version'
    | 'error' | 'timeout' | 'empty' | 'unreadable';
  error?: string;
  /** Time spent in the module, all pages. */
  ms?: number;
  tiers?: { text: SelfCheckTier; positions: SelfCheckTier } | null;
  /** Degrees, per page. */
  tilt?: number[];
  /** The module's own text equals expo-text-extractor's, on every page. */
  same?: boolean;
  /** Only while developer options are on. */
  pages?: PositionedText[];
  /** The reading that was not kept, only while developer options are on. */
  otherText?: string;
}

export interface PositionsModule {
  version: number;
  recognize(uri: string): Promise<PositionedText>;
}

export const READ_WITH_POSITIONS_DEFAULT: boolean;
export const SETTING_KEY: string;
export const MODULE_VERSION: number;
export const PAGE_TIMEOUT_MS: number;
export const OCR_WIDTH: number;
export const OCR_QUALITY: number;

export function settingFrom(stored: string | null | undefined): boolean;
export function usableModule(m: PositionsModule | null | undefined): PositionsModule | null;
export function usableResult(res: unknown): boolean;
export function readTodayPage(
  uri: string,
  resizeTo: (uri: string, width: number, quality: number) => Promise<string>,
  extract: (uri: string) => Promise<(string | null)[] | null | undefined>,
): Promise<{ ocrUri: string; text: string }>;
export function withReading<S extends object>(snapshot: S, reading: ReadingRecord | undefined): S & { reading?: ReadingRecord };
export function choose(todayText: string, rebuiltText: string | null, opts?: { rate?: number | null }): {
  path: 'text' | 'positions';
  text: string;
  tiers: { text: SelfCheckTier; positions: SelfCheckTier } | null;
};
export function readPages(uris: string[], deps: {
  resizeTo: (uri: string, width: number, quality: number) => Promise<string>;
  extract: (uri: string) => Promise<(string | null)[] | null | undefined>;
  positions: boolean;
  module?: PositionsModule | null;
  keepPositions?: boolean;
  timeoutMs?: number;
  now?: () => number;
}): Promise<{ text: string; reading: ReadingRecord | undefined }>;
