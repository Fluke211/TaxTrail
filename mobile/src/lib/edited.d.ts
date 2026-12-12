import type { ReadingRecord } from './positions';

export interface ParsedSnapshot {
  merchant: string;
  date: string;
  total: number | null;
  salesTax: number | null;
  category: string;
  confidence: string;
  /** How the text was read, on a scan made with the positions switch on (D-124). */
  reading?: ReadingRecord;
}

export const COMPARED: string[];
export function changedFields(snapshot: ParsedSnapshot | null, receipt: any): string[] | null;
export function wasEdited(snapshot: ParsedSnapshot | null, receipt: any): boolean | null;
export function readSnapshot(raw: string | ParsedSnapshot | null): ParsedSnapshot | null;
export function snapshotOf(parsed: any): ParsedSnapshot;
