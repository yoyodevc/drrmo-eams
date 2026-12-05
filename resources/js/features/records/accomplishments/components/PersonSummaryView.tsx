// One person's accomplishment summary. Used on the phone page (their own) and by admins (anyone).
// Phones: one column. From 1024 px the events sit on the left and Ready to paste stays in view on the right.
import { useState, type ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import type { PersonSummary } from '../api';
import { hours, plural, rangeLabel, shortDay } from '../period';
import { isEmpty, summaryLines, summaryText } from '../summaryText';
import { PersonPrintSheet } from './PrintSheets';

export function Icon({
    children,
    className = 'size-5',
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <svg
            viewBox="0 0 24 24"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {children}
        </svg>
    );
}

export const CopyIcon = () => (
    <Icon>
        <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
        <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
    </Icon>
);

export const WordIcon = () => (
    <Icon>
        <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />
    </Icon>
);

export const PrintIcon = () => (
    <Icon>
        <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2" />
        <rect x="7" y="14" width="10" height="6" rx="1" />
    </Icon>
);

const card = 'rounded-card bg-white ring-1 ring-stone-200 shadow-[0_1px_2px_rgb(0_0_0/0.04)]';
const sectionTitle = 'text-[0.8125rem] font-semibold text-stone-500';

export function Skeleton() {
    return (
        <div aria-busy="true">
            <p role="status" className="sr-only">
                Loading the summary...
            </p>
            <div aria-hidden="true" className="space-y-4">
                <div className={`${card} p-5`}>
                    <div className="h-3 w-24 animate-pulse rounded bg-stone-200" />
                    <div className="mt-3 h-11 w-40 animate-pulse rounded bg-stone-200" />
                    <div className="mt-4 h-2 w-full animate-pulse rounded bg-stone-200" />
                    <div className="mt-5 grid grid-cols-2 gap-px md:grid-cols-4">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-16 animate-pulse rounded bg-stone-100" />
                        ))}
                    </div>
                </div>
                <div className={`${card} h-48 animate-pulse bg-stone-100`} />
            </div>
        </div>
    );
}

export function EmptyPeriod({ onReset }: { onReset?: () => void }) {
    return (
        <div className={`${card} px-6 py-10 text-center`}>
            <span className="mx-auto flex size-12 items-center justify-center rounded-card bg-stone-100 text-stone-600">
                <Icon className="size-6">
                    <path d="M7 4h8l4 4v12H7z" />
                    <path d="M14.5 4v4.5H19M10 13h6M10 16.5h4" />
                </Icon>
            </span>
            <p className="mt-3.5 text-lg font-semibold text-stone-900">
                No duty recorded in this period
            </p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-pretty text-stone-600">
                Events you finish and routine duty you end show up here. Try another period.
            </p>
            {onReset && (
                <Button variant="secondary" size="md" className="mt-4" onClick={onReset}>
                    Show this month
                </Button>
            )}
        </div>
    );
}

function Figures({ data }: { data: PersonSummary }) {
    const t = data.totals;
    const total = t.event_hours + t.routine_hours;
    const eventShare = total > 0 ? (t.event_hours / total) * 100 : 0;
    const stats: [number, string][] = [
        [t.events_served, 'Events served'],
        [t.routine_sessions, 'Routine sessions'],
        [t.site_reports, 'Site reports'],
        [t.emergency_reports, 'Emergency reports'],
    ];
    return (
        <section aria-label="Totals" className={`${card} p-5`}>
            <p className={sectionTitle}>Time on duty</p>
            <p className="mt-1.5 text-5xl leading-none font-bold tracking-[-0.035em] text-stone-900 tabular-nums">
                {hours(t.total_hours)}
                <span className="ml-1.5 text-lg font-semibold tracking-normal text-stone-600">
                    hours
                </span>
            </p>
            <p className="mt-2 text-sm text-pretty text-stone-600">
                Across {plural(t.events_served, 'event')} and{' '}
                {plural(t.routine_sessions, 'routine duty session')}.
            </p>
            {total > 0 && (
                <>
                    <div
                        className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-stone-200"
                        role="img"
                        aria-label={`Events ${hours(t.event_hours)} hours, routine duty ${hours(t.routine_hours)} hours`}
                    >
                        <span className="bg-maroon-700" style={{ width: `${eventShare}%` }} />
                        <span className="bg-sky-600" style={{ width: `${100 - eventShare}%` }} />
                    </div>
                    <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-stone-600">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-[2px] bg-maroon-700" />
                            Events {hours(t.event_hours)} h
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-[2px] bg-sky-600" />
                            Routine {hours(t.routine_hours)} h
                        </span>
                    </p>
                </>
            )}
            <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-control bg-stone-200 ring-1 ring-stone-200 md:grid-cols-4">
                {stats.map(([value, label]) => (
                    <div key={label} className="bg-white px-3.5 py-3">
                        <dd className="text-[1.625rem] leading-tight font-bold tracking-[-0.02em] text-stone-900 tabular-nums">
                            {value}
                        </dd>
                        <dt className="text-[0.8125rem] text-stone-500">{label}</dt>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function PasteCard({
    data,
    onPrint,
    onWord,
    sticky,
}: {
    data: PersonSummary;
    onPrint: () => void;
    onWord?: () => Promise<void>;
    sticky?: boolean;
}) {
    const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
    const [word, setWord] = useState<'idle' | 'busy' | 'failed'>('idle');

    async function downloadWord() {
        if (!onWord) return;
        setWord('busy');
        try {
            await onWord();
            setWord('idle');
        } catch {
            setWord('failed');
        }
    }
    const { person } = data;
    const who = [person.name, person.role_name, person.team_name].filter(Boolean).join(', ');

    async function copy() {
        try {
            await navigator.clipboard.writeText(summaryText(data));
            setState('copied');
            window.setTimeout(() => setState('idle'), 2500);
        } catch {
            setState('failed');
        }
    }

    return (
        <section aria-labelledby="paste-title" className={sticky ? 'lg:sticky lg:top-6' : ''}>
            <h2 id="paste-title" className={sectionTitle}>
                Ready to paste
            </h2>
            <div className={`${card} mt-2 p-4`}>
                <div className="rounded-control bg-stone-50 p-3.5 text-sm leading-relaxed text-stone-800 ring-1 ring-stone-200">
                    <p className="font-bold">Accomplishment summary</p>
                    <p>{who}</p>
                    <p className="text-stone-500">{rangeLabel(data.period, true)}</p>
                    <ul className="mt-2 space-y-1.5">
                        {summaryLines(data).map((line) => (
                            <li key={line} className="relative pl-4 text-pretty">
                                <span
                                    className="absolute top-[0.6em] left-0.5 size-[5px] rounded-full bg-maroon-700"
                                    aria-hidden="true"
                                />
                                {line}
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="mt-3.5 grid gap-2">
                    <Button block onClick={() => void copy()}>
                        <CopyIcon />
                        {state === 'copied' ? 'Copied' : 'Copy text'}
                    </Button>
                    {onWord && (
                        <Button
                            variant="secondary"
                            block
                            loading={word === 'busy'}
                            onClick={() => void downloadWord()}
                        >
                            <WordIcon />
                            Download Word report
                        </Button>
                    )}
                    <Button variant="secondary" block onClick={onPrint}>
                        <PrintIcon />
                        Print or save as PDF
                    </Button>
                </div>
                <p role="status" className="mt-2 text-sm text-stone-600">
                    {state === 'copied' && 'Copied. Paste it into your report.'}
                    {state === 'failed' &&
                        'Could not copy. Select the text above and copy it yourself.'}
                    {word === 'failed' && 'Could not download the Word report. Try again.'}
                </p>
            </div>
        </section>
    );
}

function dateTile(day: string) {
    const [, m, d] = day.split('-');
    const month = shortDay(day).split(' ')[0]!;
    return (
        <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-[10px] bg-stone-100 leading-none">
            <span className="text-base font-bold text-stone-900 tabular-nums">{Number(d)}</span>
            <span className="mt-0.5 text-[0.625rem] font-semibold text-stone-500 uppercase">
                {month}
            </span>
            <span className="sr-only">{m}</span>
        </span>
    );
}

function Events({ data }: { data: PersonSummary }) {
    const [all, setAll] = useState(false);
    const events = data.events;
    if (events.length === 0) return null;
    const shown = all ? events : events.slice(0, 4);

    return (
        <section aria-labelledby="events-title">
            <h2 id="events-title" className={sectionTitle}>
                Events served, {events.length}
            </h2>

            <ul className={`${card} mt-2 divide-y divide-stone-100 overflow-hidden md:hidden`}>
                {shown.map((e) => (
                    <li
                        key={`${e.id}-${e.starts_at}`}
                        className="flex min-h-16 items-center gap-3 px-3.5 py-3"
                    >
                        {dateTile(e.date)}
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-stone-900">
                                {e.title}
                            </span>
                            <span className="block truncate text-[0.8125rem] text-stone-500">
                                {[e.duty_type, e.location].filter(Boolean).join(' · ') ||
                                    'Event duty'}
                            </span>
                        </span>
                        <span className="text-right font-bold text-stone-900 tabular-nums">
                            {hours(e.hours)}
                            <span className="block text-[0.6875rem] font-medium text-stone-500">
                                hours
                            </span>
                        </span>
                    </li>
                ))}
                {events.length > 4 && (
                    <li>
                        <button
                            type="button"
                            aria-expanded={all}
                            onClick={() => setAll(!all)}
                            className="flex min-h-12 w-full items-center justify-center gap-1.5 text-sm font-semibold text-maroon-700 hover:bg-stone-50"
                        >
                            {all ? 'Show fewer' : `Show all ${events.length}`}
                        </button>
                    </li>
                )}
            </ul>

            <div className={`${card} mt-2 hidden overflow-hidden md:block`}>
                <table className="w-full text-left">
                    <thead>
                        <tr className="border-b border-stone-200 text-xs font-semibold tracking-wide text-stone-500 uppercase">
                            <th className="px-5 py-3">Date</th>
                            <th className="px-3 py-3">Event</th>
                            <th className="px-3 py-3">Duty</th>
                            <th className="px-3 py-3">Place</th>
                            <th className="px-5 py-3 text-right">Hours</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-sm">
                        {events.map((e) => (
                            <tr key={`${e.id}-${e.starts_at}`} className="h-12 hover:bg-stone-50">
                                <td className="px-5 whitespace-nowrap text-stone-700 tabular-nums">
                                    {shortDay(e.date)}
                                </td>
                                <td className="px-3 font-semibold text-stone-900">{e.title}</td>
                                <td className="px-3 text-stone-700">{e.duty_type ?? '-'}</td>
                                <td className="px-3 text-stone-700">{e.location ?? '-'}</td>
                                <td className="px-5 text-right font-semibold tabular-nums">
                                    {hours(e.hours)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

function Routine({ data }: { data: PersonSummary }) {
    const { routine_sessions: sessions, routine_hours: total } = data.totals;
    if (sessions === 0) return null;
    const days = data.routine.length;
    const each = total / sessions;
    return (
        <section aria-labelledby="routine-title">
            <h2 id="routine-title" className={sectionTitle}>
                Routine duty
            </h2>
            <div className={`${card} mt-2 flex min-h-16 items-center gap-3 px-3.5 py-3`}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-sky-50 text-sky-800">
                    <Icon>
                        <circle cx="12" cy="12" r="8.5" />
                        <path d="M12 7.5V12l3 2" />
                    </Icon>
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-stone-900">
                        {plural(sessions, 'session')}
                    </span>
                    <span className="block text-[0.8125rem] text-stone-500">
                        On {plural(days, 'day')}, about {hours(each)} hours each
                    </span>
                </span>
                <span className="text-right font-bold text-stone-900 tabular-nums">
                    {hours(total)}
                    <span className="block text-[0.6875rem] font-medium text-stone-500">hours</span>
                </span>
            </div>
        </section>
    );
}

export function PersonSummaryView({
    data,
    onReset,
    onWord,
    note,
}: {
    data: PersonSummary;
    onReset?: () => void;
    onWord?: () => Promise<void>;
    note?: string;
}) {
    function print() {
        window.print();
    }

    if (isEmpty(data)) return <EmptyPeriod onReset={onReset} />;

    return (
        <>
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
                <div className="space-y-7">
                    <Figures data={data} />
                    <div className="space-y-7 lg:hidden">
                        <PasteCard data={data} onPrint={print} onWord={onWord} />
                    </div>
                    <Events data={data} />
                    <Routine data={data} />
                </div>
                <div className="hidden lg:block">
                    <PasteCard data={data} onPrint={print} onWord={onWord} sticky />
                </div>
            </div>
            <p className="mt-6 text-[0.8125rem] text-pretty text-stone-500">
                {note ??
                    'Hours come from when you started and ended duty. If something looks wrong, tell the office. Only you and DRRMO admins can see this summary.'}
            </p>
            <PersonPrintSheet data={data} />
        </>
    );
}
