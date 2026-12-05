// Period choices for the accomplishment summary, and how a range reads in words.
// Dates are plain "YYYY-MM-DD" days. The server reads them as Asia/Manila days.
import type { Range } from './api';

export type PeriodId = 'month' | 'last-month' | 'quarter' | 'year' | 'custom';

export const MAX_DAYS = 366;

const pad = (n: number) => String(n).padStart(2, '0');

export function isoDay(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Presets stop at the end of the period, so "This month" on Dec 5 still shows Dec 1 to Dec 31.
export function presetRange(id: Exclude<PeriodId, 'custom'>, now = new Date()): Range {
    const y = now.getFullYear();
    const m = now.getMonth();
    switch (id) {
        case 'month':
            return { from: isoDay(new Date(y, m, 1)), to: isoDay(new Date(y, m + 1, 0)) };
        case 'last-month':
            return { from: isoDay(new Date(y, m - 1, 1)), to: isoDay(new Date(y, m, 0)) };
        case 'quarter': {
            const q = Math.floor(m / 3) * 3;
            return { from: isoDay(new Date(y, q, 1)), to: isoDay(new Date(y, q + 3, 0)) };
        }
        case 'year':
            return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
}

function parse(day: string): Date {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y!, m! - 1, d);
}

export function dayCount(range: Range): number {
    return Math.round((parse(range.to).getTime() - parse(range.from).getTime()) / 86_400_000) + 1;
}

export function validRange(range: Range): boolean {
    if (!range.from || !range.to) return false;
    const days = dayCount(range);
    return days >= 1 && days <= MAX_DAYS;
}

const monthLong = new Intl.DateTimeFormat('en-PH', { month: 'long' });
const monthShort = new Intl.DateTimeFormat('en-PH', { month: 'short' });

// "December 1 to 31, 2026", "Oct 1 to Dec 31, 2026" or "Dec 28, 2026 to Jan 3, 2027".
export function rangeLabel(range: Range, long = false): string {
    const a = parse(range.from);
    const b = parse(range.to);
    const fmt = long ? monthLong : monthShort;
    const sameYear = a.getFullYear() === b.getFullYear();
    const sameMonth = sameYear && a.getMonth() === b.getMonth();
    if (a.getTime() === b.getTime()) return `${fmt.format(a)} ${a.getDate()}, ${a.getFullYear()}`;
    if (sameMonth) return `${fmt.format(a)} ${a.getDate()} to ${b.getDate()}, ${b.getFullYear()}`;
    if (sameYear)
        return `${fmt.format(a)} ${a.getDate()} to ${fmt.format(b)} ${b.getDate()}, ${b.getFullYear()}`;
    return `${fmt.format(a)} ${a.getDate()}, ${a.getFullYear()} to ${fmt.format(b)} ${b.getDate()}, ${b.getFullYear()}`;
}

export function hours(n: number): string {
    return n.toFixed(1);
}

export function plural(n: number, one: string, many = `${one}s`): string {
    return `${n} ${n === 1 ? one : many}`;
}

// "Nov 28" from "2026-11-28".
export function shortDay(day: string): string {
    const d = parse(day);
    return `${monthShort.format(d)} ${d.getDate()}`;
}
