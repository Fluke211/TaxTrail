export type SelfCheckTier = 'adds-up' | 'check' | 'unconfirmed';

export interface SelfCheckResult {
  tier: SelfCheckTier;
  /** Which figure to look at, when tier is 'check'. */
  field: 'total' | 'tax' | null;
  /** One plain sentence for the receipt screen. */
  message: string;
  proofs: string[];
}

export interface SelfCheckValues {
  total: number | string | null | undefined;
  subtotal?: number | string | null;
  taxTotal?: number | string | null;
}

export function selfCheck(text: string, values: SelfCheckValues, opts?: { rate?: number | null }): SelfCheckResult;
export const ADDS_UP: 'adds-up';
export const CHECK: 'check';
export const UNCONFIRMED: 'unconfirmed';
export function amountsIn(text: string): { v: number; line: number; text: string }[];
