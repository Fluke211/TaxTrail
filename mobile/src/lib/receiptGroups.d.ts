export interface MonthGroup<R> { key: string; title: string; total: number; data: R[] }
export function groupByMonth<R extends { date: string; total: number }>(receipts: R[]): MonthGroup<R>[];
export function monthKey(date: string): string | null;
export function monthTitle(key: string): string;
export function money(n: number | null | undefined): string;
