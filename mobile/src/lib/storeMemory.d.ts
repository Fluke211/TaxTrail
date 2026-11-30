import type { SelfCheckValues } from './selfCheck';

export interface StoreCue { kind: 'label' | 'card-max' | 'repeated-max'; arg?: string }
export interface StoreEntry { fp: string[]; cues: StoreCue[] }

export function offerTotal(
  text: string,
  parsed: { total: number | null; subtotal?: number | null; taxTotal?: number | null },
  cues: StoreCue[] | null,
  opts?: { rate?: number | null },
): { total: number | null; fromStore: boolean };
export function cuesFor(text: string, total: number): StoreCue[];
export function recallTotal(cues: StoreCue[] | null, text: string): { total: number; cue: StoreCue } | null;
export function worthLearning(
  text: string,
  parsedTotal: number | null,
  saved: SelfCheckValues,
  opts?: { rate?: number | null },
): boolean;
export function learn(entries: StoreEntry[], text: string, total: number): StoreEntry[] | null;
export function cuesForStore(entries: StoreEntry[], text: string): StoreCue[] | null;
export const MAX_ENTRIES: number;
