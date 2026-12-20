// A-Reports. One inbox for everything the field sends in. A switch picks the list: Needs action
// (open emergencies, then late site reports), Emergencies, or Site reports. The picked item opens
// on the right (from 1024 px) or in place of the list (on smaller screens).
// Everything sits in the URL (?view, ?open, filters, ?page), so a view can be shared or linked.
// Opening an emergency shows only what the list already has. Its place and photo load on request,
// and the server audits that.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMe } from '@/app/auth';
import { Avatar, ChevronDownIcon, FilterIcon } from '@/features/personnel/components/ui';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { CountUp } from '@/shared/ui/CountUp';
import {
    emergencySource,
    getAttention,
    getReportFeed,
    listEmergencies,
    type Attention,
    type FeedFilters,
    type FeedReport,
    type ReviewEmergency,
} from '../../api';
import { emergencyChip, EmergencyPane } from '../../components/EmergencyPane';
import { StatusChip, TypeIcon, typeTone } from '../../components/emergencyUi';
import { InboxRow, SectionHead } from '../../components/inboxUi';
import {
    ago,
    CheckIcon,
    ChevronIcon,
    clock,
    dayLabel,
    nameParts,
    ReportChip,
    ShieldUserIcon,
    typeName,
    useNow,
} from '../../components/reportsUi';
import { EventHealth, SiteReportPane, type PaneReport } from '../../components/SiteReportPane';
import { useMediaQuery } from '../../hooks/useMediaQuery';

type View = 'action' | 'emergencies' | 'reports';
const VIEWS: View[] = ['action', 'emergencies', 'reports'];
const FILTER_KEYS = ['event_id', 'location_id', 'from', 'to'] as const;
const PER_PAGE = 15;

// Waiting first (escalated before new), then taken on, then resolved. Oldest first while open,
// because the one that has waited longest needs a person most. Resolved ones, newest first.
function urgency(e: ReviewEmergency): number {
    if (e.status === 'sent') return e.escalated ? 0 : 1;
    return e.status === 'acknowledged' ? 2 : 3;
}
function byUrgency(a: ReviewEmergency, b: ReviewEmergency): number {
    const u = urgency(a) - urgency(b);
    if (u !== 0) return u;
    return a.status === 'resolved'
        ? b.sent_at.localeCompare(a.sent_at)
        : a.sent_at.localeCompare(b.sent_at);
}

const fromFeed = (r: FeedReport): PaneReport => ({
    ...r,
    event: r.event.title,
    event_id: r.event.id,
});

function fromLate(r: Attention['reports'][number], events: Attention['events']): PaneReport {
    return {
        ...r,
        submitted_at: null,
        summary: null,
        has_photo: false,
        location: null,
        event_id: events.find((ev) => ev.event === r.event)?.event_id ?? null,
    };
}

type Item =
    | { key: string; kind: 'emergency'; e: ReviewEmergency }
    | { key: string; kind: 'report'; r: PaneReport };

const control =
    'block min-h-12 w-full rounded-control border border-stone-300 bg-white px-3 text-base text-stone-900 transition-colors hover:border-stone-400 focus:border-maroon-700 focus:ring-3 focus:ring-maroon-700/15 focus:outline-none md:min-h-10 md:w-auto md:text-sm';

function Stat({
    label,
    value,
    tone,
    onClick,
}: {
    label: string;
    value: number | undefined;
    tone: string;
    onClick: () => void;
}) {
    const on = (value ?? 0) > 0;
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex flex-col gap-1.5 rounded-card bg-white px-4 py-3.5 text-left ring-1 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maroon-600 md:px-5 ${on && tone.includes('red') ? 'ring-red-200' : 'ring-stone-200'}`}
        >
            <span className="text-sm font-medium text-stone-600">{label}</span>
            <span
                className={`text-3xl leading-none font-semibold tracking-tight tabular-nums ${on ? tone : 'text-stone-300'}`}
            >
                {value === undefined ? '-' : <CountUp value={value} />}
            </span>
        </button>
    );
}

function Tabs({
    view,
    onChange,
    counts,
}: {
    view: View;
    onChange: (v: View) => void;
    counts: { action?: number; emergencies?: number; urgent: boolean };
}) {
    const tabs: { id: View; label: string; short: string; count?: number; urgent?: boolean }[] = [
        { id: 'action', label: 'Needs action', short: 'Action', count: counts.action },
        {
            id: 'emergencies',
            label: 'Emergencies',
            short: 'Emergencies',
            count: counts.emergencies,
            urgent: counts.urgent,
        },
        { id: 'reports', label: 'Site reports', short: 'Reports' },
    ];
    return (
        <div
            role="group"
            aria-label="Show"
            className="grid grid-cols-3 gap-1 rounded-control bg-stone-100 p-1 sm:inline-grid sm:auto-cols-max sm:grid-flow-col"
        >
            {tabs.map((t) => {
                const on = t.id === view;
                return (
                    <button
                        key={t.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(t.id)}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[6px] px-3 text-sm font-semibold whitespace-nowrap transition-colors sm:min-h-9 ${on ? 'bg-white text-stone-900 shadow-xs ring-1 ring-stone-200' : 'text-stone-600 hover:text-stone-900'}`}
                    >
                        <span className="sm:hidden">{t.short}</span>
                        <span className="max-sm:hidden">{t.label}</span>
                        {t.count !== undefined && t.count > 0 && (
                            <span
                                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${t.urgent ? 'bg-red-700 text-white' : on ? 'bg-stone-100 text-stone-700' : 'bg-white text-stone-600'}`}
                            >
                                {t.count}
                                <span className="sr-only">
                                    {t.urgent ? ' open, some not acknowledged' : ' open'}
                                </span>
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

function EmergencyRow({
    e,
    now,
    selected,
    onSelect,
}: {
    e: ReviewEmergency;
    now: number;
    selected: boolean;
    onSelect: () => void;
}) {
    const waiting = e.status === 'sent';
    const chip = emergencyChip(e);
    return (
        <InboxRow
            selected={selected}
            onSelect={onSelect}
            lead={
                <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-control ring-1 ${typeTone(waiting)}`}
                >
                    <TypeIcon type={e.type} className="size-5" />
                </span>
            }
            title={`${typeName(e.type)} emergency`}
            chip={<StatusChip kind={chip.kind} label={chip.label} />}
            sub={`${e.reporter ?? 'Unknown'} · ${emergencySource({ routine: e.routine, event: e.event.title })}`}
            time={
                e.status === 'resolved'
                    ? dayOrClock(e.sent_at, now)
                    : ago(e.sent_at, now).replace(' ago', '')
            }
            urgent={waiting}
        />
    );
}

function dayOrClock(iso: string, now: number): string {
    const day = dayLabel(iso, now);
    return day === 'Today' ? clock.format(new Date(iso)) : day;
}

function ReportRow({
    r,
    now,
    selected,
    onSelect,
}: {
    r: PaneReport;
    now: number;
    selected: boolean;
    onSelect: () => void;
}) {
    const [first, last] = nameParts(r.author);
    const at = r.submitted_at ?? r.due_at;
    return (
        <InboxRow
            selected={selected}
            onSelect={onSelect}
            lead={<Avatar first={first} last={last} dim={!r.summary && r.submitted_at === null} />}
            title={r.author ?? 'Unknown'}
            chip={<ReportChip status={r.status} />}
            sub={`${r.event ?? 'Event'}${r.location ? ` · ${r.location}` : ''}${r.summary ? ` · ${r.summary}` : ''}`}
            time={
                r.submitted_at
                    ? clock.format(new Date(at))
                    : dayLabel(r.due_at, now) === 'Today'
                      ? `Due ${clock.format(new Date(r.due_at))}`
                      : `Due ${dayLabel(r.due_at, now).replace('Yesterday', 'yesterday')}`
            }
        />
    );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-control border border-stone-200 text-green-700">
                <CheckIcon className="size-6" />
            </span>
            <p className="mt-4 font-semibold text-stone-900">{title}</p>
            <p className="mt-1 max-w-sm text-sm text-pretty text-stone-600">{children}</p>
        </div>
    );
}

function Skeleton() {
    return (
        <ul aria-hidden="true" className="divide-y divide-stone-100">
            {[0, 1, 2, 3].map((i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-4 md:px-5">
                    <div className="size-10 animate-pulse rounded-control bg-stone-200" />
                    <div className="flex-1">
                        <div className="h-4 w-40 animate-pulse rounded bg-stone-200" />
                        <div className="mt-2 h-3 w-56 animate-pulse rounded bg-stone-200" />
                    </div>
                </li>
            ))}
        </ul>
    );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
    return (
        <div className="space-y-3 p-4 md:p-5">
            <Alert tone="error">This list did not load. Check your connection.</Alert>
            <Button variant="secondary" size="md" onClick={onRetry}>
                Retry
            </Button>
        </div>
    );
}

export function ReportsInbox() {
    const me = useMe().data;
    const now = useNow();
    const queryClient = useQueryClient();
    const wide = useMediaQuery('(min-width: 1024px)');
    const [params, setParams] = useSearchParams();
    const [showFilters, setShowFilters] = useState(false);

    const raw = params.get('view') as View | null;
    const view: View = raw && VIEWS.includes(raw) ? raw : 'action';
    const openKey = params.get('open');
    const filters: FeedFilters = {
        event_id: params.get('event_id') ?? '',
        location_id: params.get('location_id') ?? '',
        from: params.get('from') ?? '',
        to: params.get('to') ?? '',
    };
    const page = Math.max(1, Number(params.get('page')) || 1);
    const active = FILTER_KEYS.filter((k) => filters[k] !== '').length;

    function update(changes: Record<string, string | null>, replace = true) {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v);
            else next.delete(k);
        }
        setParams(next, { replace });
    }
    const goView = (v: View) => update({ view: v === 'action' ? null : v, open: null, page: null });
    const select = (key: string | null) => update({ open: key }, wide);
    const showEvent = (eventId: string) =>
        update({ view: 'reports', event_id: eventId, open: null, page: null });

    // Same caches as the sidebar badge, the alert banner and the phone, so the numbers agree.
    const attention = useQuery({
        queryKey: ['attention'],
        queryFn: getAttention,
        refetchInterval: 30_000,
    });
    const openList = useQuery({
        queryKey: ['emergencies', 'open'],
        queryFn: () => listEmergencies('open'),
        refetchInterval: 15_000,
    });
    const allList = useQuery({
        queryKey: ['emergencies', 'all'],
        queryFn: () => listEmergencies(''),
        refetchInterval: 15_000,
        enabled: view === 'emergencies',
    });
    const feed = useQuery({
        queryKey: ['report-feed', filters, page],
        queryFn: () => getReportFeed(filters, page),
        placeholderData: keepPreviousData,
        enabled: view === 'reports',
    });

    const changed = () =>
        Promise.all([
            queryClient.invalidateQueries({ queryKey: ['emergencies'] }),
            queryClient.invalidateQueries({ queryKey: ['emergency'] }),
            queryClient.invalidateQueries({ queryKey: ['attention'] }),
        ]);

    const open = [...(openList.data ?? [])].sort(byUrgency);
    const waiting = open.filter((e) => e.status === 'sent').length;
    const late = attention.data
        ? attention.data.reports.map((r) => fromLate(r, attention.data.events))
        : [];
    const overdue = late.filter((r) => r.status === 'overdue').length;
    const missed = late.filter((r) => r.status === 'missed').length;

    // What the current view lists, in the order it shows them.
    const emergencies =
        view === 'action'
            ? open
            : view === 'emergencies'
              ? [...(allList.data ?? [])].sort(byUrgency)
              : [];
    const reports =
        view === 'action' ? late : view === 'reports' ? (feed.data?.data ?? []).map(fromFeed) : [];
    const items: Item[] = [
        ...emergencies.map((e) => ({ key: `e:${e.id}`, kind: 'emergency' as const, e })),
        ...reports.map((r) => ({ key: `r:${r.id}`, kind: 'report' as const, r })),
    ];
    // On a wide screen the first item opens by itself, except in Site reports, where the side
    // shows how each event is doing until a report is picked.
    const selected =
        items.find((i) => i.key === openKey) ??
        (wide && view !== 'reports' ? (items[0] ?? null) : null);

    const pending =
        view === 'action'
            ? openList.isPending || attention.isPending
            : view === 'emergencies'
              ? allList.isPending
              : feed.isPending;
    const failed =
        view === 'action'
            ? openList.isError || attention.isError
            : view === 'emergencies'
              ? allList.isError
              : feed.isError;
    const retry = () => {
        if (view === 'action') {
            void openList.refetch();
            void attention.refetch();
        } else if (view === 'emergencies') void allList.refetch();
        else void feed.refetch();
    };

    const openEmergencies = emergencies.filter((e) => e.status !== 'resolved');
    const resolved = emergencies.filter((e) => e.status === 'resolved');
    const lastPage = feed.data?.meta.last_page ?? 1;
    const total = feed.data?.meta.total ?? 0;

    const emergencyRows = (list: ReviewEmergency[]) => (
        <ul className="divide-y divide-stone-100">
            {list.map((e) => (
                <EmergencyRow
                    key={e.id}
                    e={e}
                    now={now}
                    selected={selected?.key === `e:${e.id}`}
                    onSelect={() => select(`e:${e.id}`)}
                />
            ))}
        </ul>
    );
    const reportRows = (list: PaneReport[]) => (
        <ul className="divide-y divide-stone-100">
            {list.map((r) => (
                <ReportRow
                    key={r.id}
                    r={r}
                    now={now}
                    selected={selected?.key === `r:${r.id}`}
                    onSelect={() => select(`r:${r.id}`)}
                />
            ))}
        </ul>
    );

    // Site reports come split into days, newest first, like a log.
    const days: { day: string; rows: PaneReport[] }[] = [];
    if (view === 'reports')
        for (const r of reports) {
            const day = dayLabel(r.submitted_at ?? r.due_at, now);
            const lastDay = days[days.length - 1];
            if (lastDay && lastDay.day === day) lastDay.rows.push(r);
            else days.push({ day, rows: [r] });
        }

    const list = (
        <section
            aria-label="List"
            className="overflow-hidden rounded-card bg-white ring-1 ring-stone-200"
        >
            {pending ? (
                <Skeleton />
            ) : failed ? (
                <LoadError onRetry={retry} />
            ) : items.length === 0 ? (
                view === 'action' ? (
                    <Empty title="All clear">No open emergencies and no late site reports.</Empty>
                ) : view === 'emergencies' ? (
                    <Empty title="No emergencies yet">New ones show up here by themselves.</Empty>
                ) : (
                    <Empty title={active > 0 ? 'No reports match these filters' : 'No reports yet'}>
                        {active > 0
                            ? 'Try another event or a wider date range.'
                            : 'Site reports from people on duty show up here once they fall due.'}
                    </Empty>
                )
            ) : (
                <>
                    {openEmergencies.length > 0 && (
                        <section aria-labelledby="sec-open">
                            <SectionHead id="sec-open">
                                {view === 'action' ? 'Emergencies' : 'Open'} ·{' '}
                                {openEmergencies.length}
                            </SectionHead>
                            {emergencyRows(openEmergencies)}
                        </section>
                    )}
                    {resolved.length > 0 && (
                        <section aria-labelledby="sec-resolved">
                            <SectionHead id="sec-resolved">
                                Resolved · {resolved.length}
                            </SectionHead>
                            {emergencyRows(resolved)}
                        </section>
                    )}
                    {view === 'action' && late.length > 0 && (
                        <section aria-labelledby="sec-late">
                            <SectionHead id="sec-late">
                                Late site reports · {late.length}
                            </SectionHead>
                            {reportRows(late)}
                        </section>
                    )}
                    {days.map((d, i) => (
                        <section key={d.day} aria-labelledby={`sec-day-${i}`}>
                            <SectionHead id={`sec-day-${i}`}>{d.day}</SectionHead>
                            {reportRows(d.rows)}
                        </section>
                    ))}
                </>
            )}

            {view === 'reports' && !pending && total > 0 && (
                <nav
                    aria-label="Pages"
                    className="flex items-center justify-between gap-3 border-t border-stone-200 px-4 py-3 md:px-5"
                >
                    <span className="text-sm text-stone-600 tabular-nums" aria-live="polite">
                        {(page - 1) * PER_PAGE + 1} to {(page - 1) * PER_PAGE + reports.length} of{' '}
                        {total}
                    </span>
                    {lastPage > 1 && (
                        <span className="flex gap-2">
                            <Button
                                variant="secondary"
                                size="md"
                                className="max-md:min-h-12"
                                disabled={page <= 1}
                                onClick={() =>
                                    update({ page: String(page - 1), open: null }, false)
                                }
                            >
                                Previous
                            </Button>
                            <Button
                                variant="secondary"
                                size="md"
                                className="max-md:min-h-12"
                                disabled={page >= lastPage}
                                onClick={() =>
                                    update({ page: String(page + 1), open: null }, false)
                                }
                            >
                                Next
                            </Button>
                        </span>
                    )}
                </nav>
            )}
        </section>
    );

    const detail = selected ? (
        selected.kind === 'emergency' ? (
            <EmergencyPane key={selected.key} e={selected.e} onChanged={changed} />
        ) : (
            <SiteReportPane key={selected.key} r={selected.r} onEvent={showEvent} />
        )
    ) : view === 'reports' ? (
        <EventHealth events={attention.data?.events ?? []} onEvent={showEvent} />
    ) : (
        <p className="py-16 text-center text-sm text-stone-600">Pick an item to open it.</p>
    );

    // Under 1024 px an open item takes the place of the list, with a way back.
    const narrowOpen = !wide && selected !== null;

    return (
        <div className="mx-auto max-w-[1440px]">
            <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                <div className="min-w-0">
                    <div className="brand-stripe h-1 w-12 rounded-full" aria-hidden="true" />
                    <h1 className="mt-4 text-2xl font-semibold tracking-tight text-stone-900">
                        Reports
                    </h1>
                    <p className="mt-1 max-w-2xl text-pretty text-stone-600">
                        Emergencies and site reports from people on duty, in one list.
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <p className="flex items-center gap-2 text-sm text-stone-600">
                        <span aria-hidden="true" className="size-2 rounded-full bg-ember-500" />
                        Updates by itself
                    </p>
                    {me?.permissions.includes('access.manage') && (
                        <Link
                            to="/admin/access/reviewers"
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-control border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 max-sm:hidden"
                        >
                            <ShieldUserIcon className="size-4 text-stone-500" />
                            Report reviewers
                        </Link>
                    )}
                </div>
            </header>

            {!narrowOpen && (
                <>
                    <div
                        role="group"
                        aria-label="Summary"
                        className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
                    >
                        <Stat
                            label="Not acknowledged"
                            value={openList.data ? waiting : undefined}
                            tone="text-red-700"
                            onClick={() => goView('emergencies')}
                        />
                        <Stat
                            label="Being handled"
                            value={openList.data ? open.length - waiting : undefined}
                            tone="text-stone-900"
                            onClick={() => goView('emergencies')}
                        />
                        <Stat
                            label="Overdue reports"
                            value={attention.data ? overdue : undefined}
                            tone="text-ember-700"
                            onClick={() => goView('action')}
                        />
                        <Stat
                            label="Missed reports"
                            value={attention.data ? missed : undefined}
                            tone="text-red-800"
                            onClick={() => goView('action')}
                        />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <Tabs
                            view={view}
                            onChange={goView}
                            counts={{
                                action:
                                    openList.data && attention.data
                                        ? open.length + late.length
                                        : undefined,
                                emergencies: openList.data ? open.length : undefined,
                                urgent: waiting > 0,
                            }}
                        />
                        {view === 'reports' && (
                            <button
                                type="button"
                                aria-expanded={showFilters}
                                aria-controls="report-filters"
                                onClick={() => setShowFilters((s) => !s)}
                                className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control border px-4 text-base font-semibold transition-colors md:hidden ${showFilters || active > 0 ? 'border-maroon-700 bg-maroon-50 text-maroon-800' : 'border-stone-300 bg-white text-stone-800'}`}
                            >
                                <FilterIcon className="size-5" />
                                Filters{active > 0 ? ` (${active})` : ''}
                            </button>
                        )}
                        {view === 'reports' && (
                            <form
                                id="report-filters"
                                role="search"
                                aria-label="Filter site reports"
                                onSubmit={(e) => e.preventDefault()}
                                className={`${showFilters ? 'grid' : 'hidden'} w-full grid-cols-2 gap-3 md:ml-auto md:flex md:w-auto md:flex-wrap md:items-center md:gap-2`}
                            >
                                <label className="relative col-span-2 block md:col-span-1">
                                    <span className="sr-only">Event</span>
                                    <select
                                        className={`${control} cursor-pointer appearance-none pr-9 md:max-w-56`}
                                        value={filters.event_id}
                                        onChange={(e) =>
                                            update({
                                                event_id: e.target.value,
                                                page: null,
                                                open: null,
                                            })
                                        }
                                    >
                                        <option value="">All events</option>
                                        {feed.data?.filters.events.map((o) => (
                                            <option key={o.id} value={o.id}>
                                                {o.title}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-500" />
                                </label>
                                <label className="relative col-span-2 block md:col-span-1">
                                    <span className="sr-only">Place</span>
                                    <select
                                        className={`${control} cursor-pointer appearance-none pr-9 md:max-w-48`}
                                        value={filters.location_id}
                                        onChange={(e) =>
                                            update({
                                                location_id: e.target.value,
                                                page: null,
                                                open: null,
                                            })
                                        }
                                    >
                                        <option value="">All places</option>
                                        {feed.data?.filters.locations.map((o) => (
                                            <option key={o.id} value={o.id}>
                                                {o.name}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-500" />
                                </label>
                                <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
                                    <span className="shrink-0">From</span>
                                    <input
                                        type="date"
                                        className={control}
                                        value={filters.from}
                                        max={filters.to || undefined}
                                        onChange={(e) =>
                                            update({ from: e.target.value, page: null, open: null })
                                        }
                                    />
                                </label>
                                <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
                                    <span className="shrink-0">To</span>
                                    <input
                                        type="date"
                                        className={control}
                                        value={filters.to}
                                        min={filters.from || undefined}
                                        onChange={(e) =>
                                            update({ to: e.target.value, page: null, open: null })
                                        }
                                    />
                                </label>
                                {active > 0 && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            update({
                                                event_id: null,
                                                location_id: null,
                                                from: null,
                                                to: null,
                                                page: null,
                                                open: null,
                                            })
                                        }
                                        className="col-span-2 inline-flex min-h-12 items-center justify-center rounded-sm px-2 text-sm font-semibold text-maroon-700 underline-offset-2 hover:underline md:min-h-10"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </form>
                        )}
                    </div>
                </>
            )}

            {narrowOpen ? (
                <div className="mt-4">
                    <button
                        type="button"
                        onClick={() => select(null)}
                        className="inline-flex min-h-12 items-center gap-1 rounded-sm text-sm font-semibold text-maroon-700"
                    >
                        <ChevronIcon className="size-4 rotate-180" />
                        Back to the list
                    </button>
                    <div className="mt-2 rounded-card bg-white p-4 ring-1 ring-stone-200 sm:p-6">
                        {detail}
                    </div>
                </div>
            ) : (
                <div className="mt-4 items-start gap-5 lg:grid lg:grid-cols-[minmax(340px,5fr)_minmax(0,7fr)]">
                    {list}
                    {wide && (
                        <aside
                            aria-label="Details"
                            className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-card bg-white p-6 ring-1 ring-stone-200"
                        >
                            {detail}
                        </aside>
                    )}
                </div>
            )}
        </div>
    );
}
