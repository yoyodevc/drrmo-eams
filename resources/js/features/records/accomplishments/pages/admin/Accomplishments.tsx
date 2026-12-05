// A-Accomplishments (office). What the office did in a period: totals, hours by week and by duty,
// and a table of people that opens each person's summary. Desktop first at 1280 px.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useMe } from '@/app/auth';
import { ApiError } from '@/shared/api/client';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { MotionGate, stagger, useCountUp, useInView } from '@/shared/ui/motion';
import {
    downloadOfficeCsv,
    downloadWordReport,
    getOfficeAccomplishments,
    type OfficeSummary,
} from '../../api';
import { PeriodPicker, RangeLine } from '../../components/PeriodPicker';
import { DownloadIcon, PrintIcon } from '../../components/PersonSummaryView';
import { OfficePrintSheet } from '../../components/PrintSheets';
import { hours, plural, shortDay } from '../../period';
import { usePeriod } from '../../usePeriod';

const card = 'rounded-card bg-white ring-1 ring-stone-200';

function Kpi({
    label,
    value,
    suffix,
    detail,
    index,
}: {
    label: string;
    value: number;
    suffix?: string;
    detail: string;
    index: number;
}) {
    const shown = useCountUp(value);
    const text = Number.isInteger(value)
        ? Math.round(shown).toLocaleString('en-PH')
        : shown.toLocaleString('en-PH', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return (
        <div className={`${card} enter p-5`} style={stagger(index) as CSSProperties}>
            <p className="text-sm font-medium text-stone-600">{label}</p>
            <p className="mt-1.5 text-[2.125rem] leading-none font-bold tracking-[-0.03em] text-stone-900 tabular-nums">
                <span aria-hidden="true">{text}</span>
                <span className="sr-only">{value}</span>
                {suffix && (
                    <small className="ml-1 text-[0.9375rem] font-semibold tracking-normal text-stone-600">
                        {suffix}
                    </small>
                )}
            </p>
            <p className="mt-2 text-[0.8125rem] text-stone-500">{detail}</p>
        </div>
    );
}

function WeekChart({ weeks }: { weeks: OfficeSummary['by_week'] }) {
    const max = Math.max(1, ...weeks.map((w) => w.event_hours + w.routine_hours));
    // Keep the labels readable when there are many weeks.
    const every = Math.ceil(weeks.length / 10);
    return (
        <div>
            <div
                className="mt-5 flex h-40 items-end gap-[3%] border-b border-stone-200 px-1"
                role="img"
                aria-label={`Duty hours for ${plural(weeks.length, 'week')}. ${hours(weeks.reduce((s, w) => s + w.event_hours + w.routine_hours, 0))} hours in total.`}
            >
                {weeks.map((w, i) => (
                    <div
                        key={w.week_start}
                        className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5"
                        title={`Week of ${shortDay(w.week_start)}: events ${hours(w.event_hours)} h, routine ${hours(w.routine_hours)} h`}
                    >
                        <span
                            className="grow-y block rounded-t-[3px] bg-sky-600"
                            style={{ height: `${(w.routine_hours / max) * 100}%`, ...stagger(i) }}
                        />
                        <span
                            className="grow-y block rounded-t-[3px] bg-maroon-700"
                            style={{ height: `${(w.event_hours / max) * 100}%`, ...stagger(i) }}
                        />
                    </div>
                ))}
            </div>
            <div className="flex gap-[3%] px-1 pt-1.5 text-xs text-stone-500" aria-hidden="true">
                {weeks.map((w, i) => (
                    <span
                        key={w.week_start}
                        className="min-w-0 flex-1 text-center whitespace-nowrap"
                    >
                        {i % every === 0 ? shortDay(w.week_start) : ''}
                    </span>
                ))}
            </div>
            <p className="mt-3.5 flex gap-4 text-[0.8125rem] text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-[2px] bg-maroon-700" />
                    Events
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-[2px] bg-sky-600" />
                    Routine duty
                </span>
            </p>
        </div>
    );
}

type SortKey = 'name' | 'events_served' | 'event_hours' | 'routine_hours' | 'reports';

function PeopleTable({ data, search }: { data: OfficeSummary; search: string }) {
    const [term, setTerm] = useState('');
    const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
        key: 'event_hours',
        dir: -1,
    });

    const rows = useMemo(() => {
        const needle = term.trim().toLowerCase();
        const list = data.people.filter((p) => !needle || p.name.toLowerCase().includes(needle));
        return [...list].sort((a, b) => {
            const diff =
                sort.key === 'name'
                    ? a.name.localeCompare(b.name)
                    : (a[sort.key] as number) - (b[sort.key] as number);
            return diff * sort.dir;
        });
    }, [data.people, term, sort]);

    function head(key: SortKey, label: string, right = true) {
        const on = sort.key === key;
        return (
            <th
                scope="col"
                aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                className={`px-5 py-0 ${right ? 'text-right' : ''}`}
            >
                <button
                    type="button"
                    onClick={() =>
                        setSort({
                            key,
                            dir: on ? (sort.dir === 1 ? -1 : 1) : key === 'name' ? 1 : -1,
                        })
                    }
                    className={`inline-flex h-10 items-center gap-1 text-xs font-semibold tracking-wide uppercase ${on ? 'text-stone-900' : 'text-stone-500 hover:text-stone-800'}`}
                >
                    {label}
                    {on && <span aria-hidden="true">{sort.dir === 1 ? '↑' : '↓'}</span>}
                </button>
            </th>
        );
    }

    return (
        <section aria-labelledby="people-title" className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div>
                    <h2 id="people-title" className="text-lg font-semibold text-stone-900">
                        People
                    </h2>
                    <p className="text-sm text-stone-600">Select a name to open their summary.</p>
                </div>
                <label className="block">
                    <span className="sr-only">Search by name</span>
                    <input
                        type="search"
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        placeholder="Search by name"
                        className="min-h-10 w-64 rounded-control border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-maroon-700 focus:ring-3 focus:ring-maroon-700/15 focus:outline-none"
                    />
                </label>
            </div>
            {data.people.length === 0 ? (
                <p className="border-t border-stone-200 px-6 py-8 text-center text-sm text-stone-600">
                    Nobody was on duty in this period.
                </p>
            ) : rows.length === 0 ? (
                <p className="border-t border-stone-200 px-6 py-8 text-center text-sm text-stone-600">
                    No one matches that name.
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-y border-stone-200">
                                {head('name', 'Name', false)}
                                <th
                                    scope="col"
                                    className="px-5 text-xs font-semibold tracking-wide text-stone-500 uppercase"
                                >
                                    Team
                                </th>
                                {head('events_served', 'Events')}
                                {head('event_hours', 'Event hours')}
                                {head('routine_hours', 'Routine hours')}
                                {head('reports', 'Reports')}
                                <th scope="col" className="w-20 px-5" />
                            </tr>
                        </thead>
                        <tbody className="enter-each divide-y divide-stone-100 text-sm">
                            {rows.map((p) => (
                                <tr key={p.id} className="h-12 hover:bg-stone-50">
                                    <td className="px-5 font-semibold text-stone-900">
                                        <Link
                                            to={`/admin/accomplishments/people/${p.id}${search}`}
                                            className="hover:text-maroon-700 hover:underline"
                                        >
                                            {p.name}
                                        </Link>
                                        {p.role_name && (
                                            <span className="ml-2 text-xs font-normal text-stone-500">
                                                {p.role_name}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 text-stone-700">{p.team_name ?? '-'}</td>
                                    <td className="px-5 text-right tabular-nums">
                                        {p.events_served}
                                    </td>
                                    <td className="px-5 text-right tabular-nums">
                                        {hours(p.event_hours)}
                                    </td>
                                    <td className="px-5 text-right tabular-nums">
                                        {hours(p.routine_hours)}
                                    </td>
                                    <td className="px-5 text-right tabular-nums">{p.reports}</td>
                                    <td className="px-5 text-right">
                                        <Link
                                            to={`/admin/accomplishments/people/${p.id}${search}`}
                                            className="text-sm font-semibold text-maroon-700 hover:underline"
                                            aria-label={`Open ${p.name}`}
                                        >
                                            Open
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

function Loading() {
    return (
        <div aria-busy="true">
            <p role="status" className="sr-only">
                Loading the office summary...
            </p>
            <div aria-hidden="true">
                <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-32 animate-pulse rounded-card bg-stone-200/70" />
                    ))}
                </div>
                <div className="mt-5 h-72 animate-pulse rounded-card bg-stone-200/70" />
            </div>
        </div>
    );
}

function Body({ data, search }: { data: OfficeSummary; search: string }) {
    const t = data.totals;
    const [ref, seen] = useInView<HTMLDivElement>();
    const maxDuty = Math.max(1, ...data.by_duty_type.map((d) => d.hours));
    const rate = t.acknowledged_rate === null ? null : Math.round(t.acknowledged_rate * 100);

    return (
        <>
            <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
                <Kpi
                    index={0}
                    label="Duty hours"
                    value={Math.round((t.event_hours + t.routine_hours) * 10) / 10}
                    suffix="h"
                    detail={`${hours(t.event_hours)} on events, ${hours(t.routine_hours)} routine`}
                />
                <Kpi
                    index={1}
                    label="Events held"
                    value={t.events_held}
                    detail={
                        rate === null
                            ? 'No duty assignments'
                            : `${plural(t.assignments, 'assignment')}, ${rate}% acknowledged`
                    }
                />
                <Kpi
                    index={2}
                    label="Personnel on duty"
                    value={t.people_active}
                    detail="Served an event or did routine duty"
                />
                <Kpi
                    index={3}
                    label="Reports filed"
                    value={t.site_reports + t.emergency_reports}
                    detail={`${t.site_reports} site, ${t.emergency_reports} emergency`}
                />
            </div>

            <div
                ref={ref}
                className={`mt-5 grid gap-5 lg:grid-cols-[1.7fr_1fr] ${seen ? '' : 'motion-paused'}`}
            >
                <MotionGate value={seen}>
                    <section aria-labelledby="week-title" className={`${card} p-6`}>
                        <h2 id="week-title" className="text-lg font-semibold text-stone-900">
                            Duty hours by week
                        </h2>
                        <p className="text-sm text-stone-600">Events and routine duty together.</p>
                        {data.by_week.length > 0 ? (
                            <WeekChart weeks={data.by_week} />
                        ) : (
                            <p className="mt-6 text-sm text-stone-600">No duty in this period.</p>
                        )}
                    </section>
                    <section aria-labelledby="duty-title" className={`${card} p-6`}>
                        <h2 id="duty-title" className="text-lg font-semibold text-stone-900">
                            Hours by duty
                        </h2>
                        <p className="text-sm text-stone-600">Where the time went.</p>
                        {data.by_duty_type.length > 0 ? (
                            <ul className="mt-4 space-y-3.5">
                                {[...data.by_duty_type]
                                    .sort((a, b) => b.hours - a.hours)
                                    .slice(0, 8)
                                    .map((d, i) => (
                                        <li key={d.name}>
                                            <div className="flex justify-between gap-3 text-sm">
                                                <span className="min-w-0 truncate text-stone-800">
                                                    {d.name}
                                                </span>
                                                <span className="font-semibold tabular-nums">
                                                    {hours(d.hours)} h
                                                </span>
                                            </div>
                                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
                                                <div
                                                    className="grow-x h-full rounded-full bg-maroon-700"
                                                    style={{
                                                        width: `${(d.hours / maxDuty) * 100}%`,
                                                        ...stagger(i),
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-1 text-xs text-stone-500">
                                                {plural(d.people, 'person', 'people')}
                                            </p>
                                        </li>
                                    ))}
                            </ul>
                        ) : (
                            <p className="mt-6 text-sm text-stone-600">No duty in this period.</p>
                        )}
                    </section>
                </MotionGate>
            </div>

            <div className="mt-5">
                <PeopleTable data={data} search={search} />
            </div>
        </>
    );
}

export function Accomplishments() {
    const me = useMe().data;
    const { id, range, choose, search } = usePeriod();
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState<string | null>(null);
    const query = useQuery({
        queryKey: ['accomplishments', 'office', range.from, range.to],
        queryFn: () => getOfficeAccomplishments(range),
        placeholderData: keepPreviousData,
    });
    const canExport = me?.permissions.includes('data.export') ?? false;

    const [savingWord, setSavingWord] = useState(false);

    // The admin's own accomplishment report, built from what they did in the system.
    async function myWordReport() {
        setSavingWord(true);
        setExportError(null);
        try {
            await downloadWordReport(null, range);
        } catch {
            setExportError('Could not download your Accomplishment Report. Try again.');
        } finally {
            setSavingWord(false);
        }
    }

    async function exportCsv() {
        setExporting(true);
        setExportError(null);
        try {
            await downloadOfficeCsv(range);
        } catch (failure) {
            setExportError(
                failure instanceof ApiError && failure.status === 403
                    ? 'You do not have permission to export.'
                    : 'Could not export the table. Check your connection and try again.',
            );
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="mx-auto max-w-[90rem]">
            <div
                className="mb-3 h-1 w-12 rounded-full bg-gradient-to-r from-gold-400 to-ember-500"
                aria-hidden="true"
            />
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
                        Accomplishments
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-pretty text-stone-600">
                        What the office and each person did in a period. Print the office summary,
                        or download your own Accomplishment Report in Word.
                    </p>
                </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <PeriodPicker id={id} range={range} onChange={choose} withYear desktop />
                    <RangeLine range={range} />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Personal: the admin's own weekly report, a Word file. */}
                    <Button
                        variant="secondary"
                        size="md"
                        loading={savingWord}
                        onClick={() => void myWordReport()}
                        title="Your weekly Accomplishment Report as a Word file you can edit"
                    >
                        <DownloadIcon />
                        {savingWord ? 'Preparing...' : 'My report (Word)'}
                    </Button>
                    <span className="mx-1 h-6 w-px bg-stone-300" aria-hidden="true" />
                    {/* Office: the table as CSV and the one-page office summary. */}
                    {canExport && (
                        <Button
                            variant="secondary"
                            size="md"
                            loading={exporting}
                            onClick={() => void exportCsv()}
                        >
                            <DownloadIcon />
                            {exporting ? 'Exporting...' : 'Export CSV'}
                        </Button>
                    )}
                    <Button size="md" disabled={!query.data} onClick={() => window.print()}>
                        <PrintIcon />
                        Print office summary
                    </Button>
                </div>
            </div>
            {exportError && (
                <div className="mt-3">
                    <Alert tone="error">{exportError}</Alert>
                </div>
            )}

            <div
                className={`mt-5 ${query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}`}
            >
                {query.isError && !query.data ? (
                    <div className="space-y-3">
                        <Alert tone="error">
                            {query.error instanceof ApiError && query.error.status === 403
                                ? 'You do not have access to the office summary.'
                                : 'Could not load the summary. Check your connection and try again.'}
                        </Alert>
                        <Button variant="secondary" size="md" onClick={() => void query.refetch()}>
                            Retry
                        </Button>
                    </div>
                ) : query.data ? (
                    <>
                        <Body data={query.data} search={search} />
                        <OfficePrintSheet data={query.data} />
                    </>
                ) : (
                    <Loading />
                )}
            </div>
        </div>
    );
}
