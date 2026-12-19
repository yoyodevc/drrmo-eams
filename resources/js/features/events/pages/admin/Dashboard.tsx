// A-Dashboard (S3.7). Today at a glance. Four counts on top, then the people who need a nudge,
// today's events and who is on duty, a strip of counts from the other areas and statistics. Refreshes every minute.
// Phones: one column, the "needs attention" lists come first. Desktop: events on the left,
// people lists on the right. Lists switch layout by their own width (container queries).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
    getDashboard,
    markNoShow,
    type Dashboard as DashboardData,
    type DashboardRow,
} from '@/features/events/api';
import {
    AlertIcon,
    CalendarIcon,
    ChatIcon,
    CheckIcon,
    ChevronIcon,
    ClipboardIcon,
    ClockIcon,
    MegaphoneIcon,
    PeopleIcon,
    PinIcon,
    RefreshIcon,
    UserPlusIcon,
} from '@/features/events/components/icons';
import { chipClass } from '@/features/events/format';
import { ApiError } from '@/shared/api/client';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { CountUp } from '@/shared/ui/CountUp';
import { MotionGate, stagger, useInView, useNewIds } from '@/shared/ui/motion';

type TodayEvent = DashboardData['today_events'][number];

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const longDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
});

function initials(name: string) {
    const parts = name.trim().split(/\s+/);
    return (
        (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')
    ).toUpperCase();
}

const weekDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
});

// How many rows a list shows before "Show all". Long lists made the page run on.
const CAP = { onDuty: 5, late: 3, events: 4 } as const;

// A time today reads "8:00 AM". Another day reads "Nov 9, 8:00 AM".
function when(iso: string) {
    const date = new Date(iso);
    return date.toDateString() === new Date().toDateString()
        ? time.format(date)
        : `${day.format(date)}, ${time.format(date)}`;
}

// "Today, 8:00 AM" or "Sun, Dec 20, 8:00 AM".
function shiftDay(iso: string) {
    const date = new Date(iso);
    return date.toDateString() === new Date().toDateString()
        ? `Today, ${time.format(date)}`
        : `${weekDay.format(date)}, ${time.format(date)}`;
}

// "35 min late" or "1 h 10 min late".
function lateBy(iso: string, now: number) {
    const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
    if (minutes < 60) return `${minutes} min late`;
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ''} late`;
}

function isLive(event: TodayEvent, now: number) {
    return new Date(event.starts_at).getTime() <= now && now < new Date(event.ends_at).getTime();
}

function failMessage(failure: unknown): string {
    if (failure instanceof ApiError && failure.status === 422) {
        const body = failure.body as { message?: string } | null;
        return body?.message ?? 'That did not work. Refresh and try again.';
    }
    return 'That did not work. Check your connection and try again.';
}

function LiveDot({ pulse = false }: { pulse?: boolean }) {
    return (
        <span className="relative flex size-1.5 shrink-0" aria-hidden="true">
            {pulse && (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-ember-500 opacity-60" />
            )}
            <span className="relative inline-flex size-1.5 rounded-full bg-ember-500" />
        </span>
    );
}

// Holds the motion of a block lower on the page until it scrolls into view.
function OnView({ children }: { children: ReactNode }) {
    const [ref, seen] = useInView<HTMLDivElement>();
    return (
        <div ref={ref} className={seen ? undefined : 'motion-paused'}>
            <MotionGate value={seen}>{children}</MotionGate>
        </div>
    );
}

// One count in the top row. Two per row on phones, four on desktop.
function Stat({
    icon,
    label,
    value,
    note,
    tone = 'plain',
    index,
}: {
    icon: ReactNode;
    label: string;
    value: number;
    note: string;
    tone?: 'plain' | 'live' | 'urgent';
    index: number;
}) {
    return (
        <div
            style={stagger(index)}
            className={`enter rounded-card bg-white p-4 ring-1 transition-shadow duration-150 hover:shadow-raised sm:p-5 ${tone === 'urgent' ? 'ring-ember-200' : 'ring-stone-200'}`}
        >
            <dt className="flex items-center gap-2 text-sm font-medium text-stone-600">
                <span className={tone === 'urgent' ? 'text-ember-700' : 'text-stone-500'}>
                    {icon}
                </span>
                <span className="leading-tight">{label}</span>
                {tone === 'live' && <LiveDot />}
            </dt>
            <dd
                className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl ${tone === 'urgent' ? 'text-ember-700' : 'text-stone-900'}`}
            >
                <CountUp value={value} />
            </dd>
            <dd className="mt-0.5 text-xs text-pretty text-stone-500 sm:text-sm">{note}</dd>
        </div>
    );
}

function Panel({
    id,
    title,
    intro,
    count,
    action,
    index,
    children,
}: {
    id: string;
    title: string;
    intro: string;
    count?: number;
    action?: ReactNode;
    index: number;
    children: ReactNode;
}) {
    return (
        <section
            aria-labelledby={id}
            style={stagger(index)}
            className="enter @container overflow-hidden rounded-card bg-white ring-1 ring-stone-200"
        >
            <header className="flex items-start justify-between gap-4 px-4 py-4 sm:px-6">
                <div className="min-w-0">
                    <h2
                        id={id}
                        className="flex items-baseline gap-2 text-lg font-semibold text-stone-900"
                    >
                        {title}
                        {count !== undefined && (
                            <span className="text-sm font-normal text-stone-500 tabular-nums">
                                <CountUp value={count} />
                            </span>
                        )}
                    </h2>
                    <p className="mt-0.5 text-sm text-pretty text-stone-600">{intro}</p>
                </div>
                {action}
            </header>
            {children}
        </section>
    );
}

function AllClear({ icon, text }: { icon: ReactNode; text: string }) {
    return (
        <p className="flex items-center gap-3 border-t border-stone-200 px-4 py-4 text-sm text-stone-600 sm:px-6">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-stone-200 text-stone-500">
                {icon}
            </span>
            {text}
        </p>
    );
}

// The bar under a capped list: "Show all 8" opens the rest in place, "Show fewer" closes it.
function MoreButton({
    open,
    label,
    onClick,
}: {
    open: boolean;
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-expanded={open}
            onClick={onClick}
            className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-stone-200 bg-stone-50 text-sm font-semibold text-maroon-700 transition-colors duration-150 hover:bg-stone-100 active:bg-stone-200"
        >
            {label}
            <ChevronIcon
                className={`size-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
        </button>
    );
}

// One person per row. In a narrow list the right side drops under the name, so names never
// get cut to a letter. From 448 px of list width it sits on the right.
// Rows enter one after another on the first load. A row that a later refresh adds glows once.
// With a cap, the first rows show and a button opens the rest.
function PeopleRows({
    rows,
    aside,
    start,
    cap,
}: {
    rows: DashboardRow[];
    aside: (row: DashboardRow) => ReactNode;
    start: number;
    cap?: number;
}) {
    const fresh = useNewIds(rows.map((row) => row.id));
    const [all, setAll] = useState(false);
    const capped = cap !== undefined && rows.length > cap;
    const shown = capped && !all ? rows.slice(0, cap) : rows;
    return (
        <>
            <ul className="divide-y divide-stone-100 border-t border-stone-200">
                {shown.map((row, index) => (
                    <li
                        key={row.id}
                        style={stagger(start + index)}
                        className={`${fresh.has(row.id) ? 'row-new' : 'enter'} grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 @md:grid-cols-[auto_minmax(0,1fr)_auto]`}
                    >
                        <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-sm font-semibold text-maroon-800"
                            aria-hidden="true"
                        >
                            {initials(row.person)}
                        </span>
                        <div className="min-w-0">
                            <p className="truncate font-medium text-stone-900">{row.person}</p>
                            <p className="truncate text-sm text-stone-600">
                                <Link
                                    to={`/admin/events/${row.event.id}`}
                                    className="text-maroon-700 hover:underline"
                                >
                                    {row.event.title}
                                </Link>
                                {row.duty && <span className="text-stone-500"> · {row.duty}</span>}
                            </p>
                        </div>
                        <div className="col-start-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @md:col-start-3 @md:flex-col @md:items-end @md:justify-center @md:text-right">
                            {aside(row)}
                        </div>
                    </li>
                ))}
            </ul>
            {capped && (
                <MoreButton
                    open={all}
                    label={all ? 'Show fewer' : `Show all ${rows.length}`}
                    onClick={() => setAll((open) => !open)}
                />
            )}
        </>
    );
}

// The people who have not acknowledged, one line per event, soonest first. The rows come
// sorted by shift start, so an event's first row holds its earliest shift.
type WaitGroup = { event: DashboardRow['event']; startsAt: string | null; rows: DashboardRow[] };

function groupByEvent(rows: DashboardRow[]): WaitGroup[] {
    const groups = new Map<string, WaitGroup>();
    for (const row of rows) {
        const group = groups.get(row.event.id);
        if (group) {
            group.rows.push(row);
            group.startsAt ??= row.starts_at;
        } else {
            groups.set(row.event.id, { event: row.event, startsAt: row.starts_at, rows: [row] });
        }
    }
    return [...groups.values()];
}

// An event line opens to show who has not confirmed. The soonest event starts open.
// Only the first few events show until "Show more events".
function WaitingGroups({ rows, start }: { rows: DashboardRow[]; start: number }) {
    const groups = groupByEvent(rows);
    const fresh = useNewIds(groups.map((group) => group.event.id));
    const [open, setOpen] = useState<ReadonlySet<string>>(
        () => new Set(groups[0] ? [groups[0].event.id] : []),
    );
    const [all, setAll] = useState(false);
    const extra = groups.length - CAP.events;
    const shown = extra > 0 && !all ? groups.slice(0, CAP.events) : groups;
    const toggle = (id: string) =>
        setOpen((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    return (
        <>
            <ul className="divide-y divide-stone-100 border-t border-stone-200">
                {shown.map((group, index) => {
                    const id = group.event.id;
                    const isOpen = open.has(id);
                    const count = group.rows.length;
                    return (
                        <li
                            key={id}
                            style={stagger(start + index)}
                            className={fresh.has(id) ? 'row-new' : 'enter'}
                        >
                            <button
                                type="button"
                                aria-expanded={isOpen}
                                aria-controls={`waiting-${id}`}
                                onClick={() => toggle(id)}
                                className={`grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-stone-50 active:bg-stone-100 sm:px-6 ${isOpen ? 'bg-stone-50' : ''}`}
                            >
                                <span className="min-w-0">
                                    <span className="line-clamp-2 block font-semibold text-pretty text-stone-900">
                                        {group.event.title}
                                    </span>
                                    <span className="block text-sm text-stone-600 tabular-nums">
                                        {group.startsAt
                                            ? `Shift ${shiftDay(group.startsAt)}`
                                            : 'No shift time set'}
                                    </span>
                                </span>
                                <span
                                    className={`${chipClass} bg-sky-50 whitespace-nowrap text-sky-800 ring-sky-200`}
                                >
                                    {count === 1 ? '1 person' : `${count} people`}
                                </span>
                                <ChevronIcon
                                    className={`size-4 text-stone-500 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                                />
                            </button>
                            {isOpen && (
                                <div id={`waiting-${id}`} className="bg-stone-50 px-4 pb-2 sm:px-6">
                                    <ul>
                                        {group.rows.map((row) => (
                                            <li
                                                key={row.id}
                                                className="flex items-center gap-2.5 py-1.5 text-sm"
                                            >
                                                <span
                                                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-xs font-semibold text-maroon-800"
                                                    aria-hidden="true"
                                                >
                                                    {initials(row.person)}
                                                </span>
                                                <span className="min-w-0 truncate">
                                                    <span className="font-medium text-stone-900">
                                                        {row.person}
                                                    </span>
                                                    {row.duty && (
                                                        <span className="text-stone-500">
                                                            {' '}
                                                            · {row.duty}
                                                        </span>
                                                    )}
                                                    {row.starts_at &&
                                                        row.starts_at !== group.startsAt && (
                                                            <span className="text-stone-500 tabular-nums">
                                                                {' '}
                                                                · Shift {when(row.starts_at)}
                                                            </span>
                                                        )}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                    <Link
                                        to={`/admin/events/${id}`}
                                        className="inline-flex min-h-10 items-center gap-1 rounded-control text-sm font-semibold text-maroon-700 hover:underline"
                                    >
                                        Open event
                                        <span className="sr-only">: {group.event.title}</span>
                                        <ChevronIcon className="size-4 -rotate-90" />
                                    </Link>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {extra > 0 && (
                <MoreButton
                    open={all}
                    label={
                        all
                            ? 'Show fewer events'
                            : `Show ${extra} more ${extra === 1 ? 'event' : 'events'}`
                    }
                    onClick={() => setAll((current) => !current)}
                />
            )}
        </>
    );
}

// How full an event is. While it runs, the bar shows who is on duty. Before, who is assigned.
function Staffing({ event, live }: { event: TodayEvent; live: boolean }) {
    const total = event.places_needed > 0 ? event.places_needed : event.people_count;
    const filled = live ? event.on_duty_count : event.people_count;
    const share = total > 0 ? Math.min(1, filled / total) : 0;
    return (
        <div className="col-start-2 @lg:col-start-3 @lg:text-right">
            <p className="flex items-center gap-1.5 text-sm text-stone-600 tabular-nums @lg:justify-end">
                <PeopleIcon className="size-4 shrink-0 text-stone-500" />
                <span className="font-semibold text-stone-900">
                    <CountUp value={filled} />
                </span>
                <span>
                    of {total} {live ? 'on duty' : 'assigned'}
                </span>
            </p>
            <div
                className="mt-1.5 h-1 overflow-hidden rounded-full bg-stone-200"
                aria-hidden="true"
            >
                <div
                    className={`grow-x h-full rounded-full transition-[width] duration-700 ease-out ${live ? 'bg-ember-500' : 'bg-maroon-700'}`}
                    style={{ width: `${share * 100}%` }}
                />
            </div>
        </div>
    );
}

function TodayEvents({ events, now, start }: { events: TodayEvent[]; now: number; start: number }) {
    const fresh = useNewIds(events.map((event) => event.id));
    if (events.length === 0) {
        return (
            <div className="flex flex-col items-center border-t border-stone-200 px-6 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-control border border-stone-200 text-maroon-700">
                    <CalendarIcon className="size-5" />
                </span>
                <p className="mt-3 font-medium text-stone-900">No published events today</p>
                <p className="mt-0.5 text-sm text-pretty text-stone-600">
                    Drafts do not show here until you publish them.
                </p>
            </div>
        );
    }

    return (
        <ul className="divide-y divide-stone-100 border-t border-stone-200">
            {events.map((event, index) => {
                const live = isLive(event, now);
                const over = new Date(event.ends_at).getTime() <= now;
                return (
                    <li
                        key={event.id}
                        style={stagger(start + index)}
                        className={fresh.has(event.id) ? 'row-new' : 'enter'}
                    >
                        <Link
                            to={`/admin/events/${event.id}`}
                            className="group grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors duration-150 hover:bg-stone-50 active:bg-stone-100 sm:px-6 @lg:grid-cols-[5rem_minmax(0,1fr)_9rem] @lg:gap-x-5"
                        >
                            <div className="self-start text-sm tabular-nums">
                                <p className="font-semibold text-stone-900">
                                    {time.format(new Date(event.starts_at))}
                                </p>
                                <p className="text-stone-500">
                                    {time.format(new Date(event.ends_at))}
                                </p>
                            </div>
                            <div className="min-w-0">
                                <p
                                    className={`truncate font-semibold transition-colors duration-150 group-hover:text-maroon-700 ${over ? 'text-stone-500' : 'text-stone-900'}`}
                                >
                                    {event.title}
                                </p>
                                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-stone-600">
                                    <PinIcon className="size-4 shrink-0 text-stone-500" />
                                    <span className="truncate">
                                        {event.location ?? 'No location set'}
                                    </span>
                                </p>
                                {(live || over) && (
                                    <p className="mt-1.5">
                                        {live ? (
                                            <span
                                                className={`${chipClass} gap-1.5 bg-ember-50 text-ember-700 ring-ember-200`}
                                            >
                                                <LiveDot />
                                                Happening now
                                            </span>
                                        ) : (
                                            <span
                                                className={`${chipClass} bg-stone-100 text-stone-600 ring-stone-200`}
                                            >
                                                Ended
                                            </span>
                                        )}
                                    </p>
                                )}
                            </div>
                            <Staffing event={event} live={live} />
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

// A strip of what needs attention in the other modules, then statistics from the finished duties.
type Stats = DashboardData['stats'];

// The title and short intro over the two lower sections.
function SectionHeading({
    id,
    title,
    intro,
    index,
}: {
    id: string;
    title: string;
    intro: string;
    index: number;
}) {
    return (
        <div className="enter" style={stagger(index)}>
            <h2 id={id} className="text-lg font-semibold text-stone-900">
                {title}
            </h2>
            <p className="mt-0.5 text-sm text-pretty text-stone-600">{intro}</p>
        </div>
    );
}

type SystemItem = {
    to: string;
    label: string;
    icon: ReactNode;
    value: number;
    note: string;
    urgent: boolean;
};

// One count that opens its screen. Cells share hairlines, like a table, so the strip reads as one block.
function SystemCell({ item, index }: { item: SystemItem; index: number }) {
    return (
        <li
            style={stagger(index)}
            className="enter border-r border-b border-stone-200 last:odd:col-span-2 @xl:last:odd:col-span-1"
        >
            <Link
                to={item.to}
                className="group flex h-full flex-col p-4 transition-colors duration-150 hover:bg-stone-50 active:bg-stone-100"
            >
                <span className="flex items-center justify-between">
                    <span className={item.urgent ? 'text-ember-700' : 'text-stone-500'}>
                        {item.icon}
                    </span>
                    <ChevronIcon className="size-4 -rotate-90 text-stone-300 transition duration-150 group-hover:translate-x-0.5 group-hover:text-maroon-700" />
                </span>
                <span
                    className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${item.urgent ? 'text-ember-700' : 'text-stone-900'}`}
                >
                    <CountUp value={item.value} />
                </span>
                <span className="mt-1 text-sm leading-snug font-medium text-stone-800 group-hover:text-maroon-700">
                    {item.label}
                </span>
                <span
                    className={`mt-1 flex items-start gap-1.5 text-sm leading-snug text-pretty ${item.urgent ? 'font-medium text-ember-700' : 'text-stone-500'}`}
                >
                    {item.urgent && <AlertIcon className="mt-px size-4 shrink-0" />}
                    {item.note}
                </span>
            </Link>
        </li>
    );
}

function Attention({ data, start }: { data: DashboardData; start: number }) {
    const items: SystemItem[] = [];
    if (data.emergencies) {
        items.push({
            to: '/admin/reports',
            label: 'Open emergencies',
            icon: <AlertIcon className="size-4" />,
            value: data.emergencies.open,
            note:
                data.emergencies.waiting > 0
                    ? `${data.emergencies.waiting} not acknowledged`
                    : 'None waiting',
            urgent: data.emergencies.waiting > 0,
        });
    }
    if (data.reports) {
        const problems = data.reports.overdue + data.reports.missed;
        items.push({
            to: '/admin/reports',
            label: 'Reports needing attention',
            icon: <ClipboardIcon className="size-4" />,
            value: problems,
            note: `${data.reports.overdue} overdue, ${data.reports.missed} missed`,
            urgent: problems > 0,
        });
    }
    if (data.messages) {
        items.push({
            to: '/admin/messages',
            label: 'Unread messages',
            icon: <ChatIcon className="size-4" />,
            value: data.messages.unread,
            note: 'In the DRRMO inbox',
            urgent: false,
        });
    }
    if (data.requests) {
        items.push({
            to: '/admin/requests',
            label: 'Access requests',
            icon: <UserPlusIcon className="size-4" />,
            value: data.requests.pending,
            note: 'Waiting for review',
            urgent: false,
        });
    }
    if (data.people) {
        items.push({
            to: '/admin/people',
            label: 'Active people',
            icon: <PeopleIcon className="size-4" />,
            value: data.people.active,
            note: 'Personnel and volunteers',
            urgent: false,
        });
    }
    if (items.length === 0 && !data.memos) return null;
    const memos = data.memos;
    return (
        <section aria-labelledby="attention-heading" className="mt-10">
            <SectionHeading
                id="attention-heading"
                title="Across the system"
                intro="What is waiting in the other areas. Open a count to deal with it."
                index={start}
            />
            {/* On wide screens the counts and the memos sit side by side, so the page stays short. */}
            <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
                {items.length > 0 && (
                    <div
                        style={stagger(start + 1)}
                        className={`enter @container min-w-0 overflow-hidden rounded-card bg-white ring-1 ring-stone-200 ${memos ? 'lg:col-span-3' : 'lg:col-span-5'}`}
                    >
                        <ul className="-mr-px -mb-px grid grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5">
                            {items.map((item, index) => (
                                <SystemCell
                                    key={item.label}
                                    item={item}
                                    index={start + 2 + index}
                                />
                            ))}
                        </ul>
                    </div>
                )}
                {memos && (
                    <div
                        className={`min-w-0 ${items.length > 0 ? 'lg:col-span-2' : 'lg:col-span-5'}`}
                    >
                        <Panel
                            id="memos-heading"
                            index={start + 2}
                            title="Latest memos"
                            intro={
                                memos.this_week === 1
                                    ? '1 posted this week.'
                                    : `${memos.this_week} posted this week.`
                            }
                            action={
                                <Link
                                    to="/admin/memos"
                                    className="flex min-h-10 shrink-0 items-center gap-1 rounded-control text-sm font-semibold text-maroon-700 hover:underline"
                                >
                                    All memos
                                    <ChevronIcon className="size-4 -rotate-90" />
                                </Link>
                            }
                        >
                            {memos.recent.length === 0 ? (
                                <AllClear
                                    icon={<MegaphoneIcon className="size-5" />}
                                    text="No memos posted yet."
                                />
                            ) : (
                                <ul className="divide-y divide-stone-100 border-t border-stone-200">
                                    {memos.recent.map((memo, index) => (
                                        <li
                                            key={memo.id}
                                            className="enter"
                                            style={stagger(start + 3 + index)}
                                        >
                                            <Link
                                                to={`/admin/memos/${memo.id}`}
                                                className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-stone-50 active:bg-stone-100 sm:px-6"
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate font-medium text-stone-900 group-hover:text-maroon-700">
                                                        {memo.title}
                                                    </span>
                                                    <span className="mt-0.5 block truncate text-sm text-stone-500">
                                                        {memo.category} · {when(memo.posted_at)}
                                                    </span>
                                                </span>
                                                <ChevronIcon className="size-4 shrink-0 -rotate-90 text-stone-300 transition duration-150 group-hover:translate-x-0.5 group-hover:text-maroon-700" />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                )}
            </div>
        </section>
    );
}

// A whole number or a decimal rolls. No value reads "--".
function StatValue({ value, suffix = '' }: { value: number | null; suffix?: string }) {
    if (value === null) return <>--</>;
    return (
        <>
            <CountUp value={value} />
            {suffix}
        </>
    );
}

function StatCard({
    title,
    period,
    value,
    unit,
    index,
    children,
}: {
    title: string;
    period: string;
    value: ReactNode;
    unit: string;
    index: number;
    children: ReactNode;
}) {
    return (
        <article
            style={stagger(index)}
            className="enter flex flex-col rounded-card bg-white p-5 ring-1 ring-stone-200 transition-shadow duration-150 hover:shadow-raised sm:p-6"
        >
            <h3 className="font-semibold text-stone-900">{title}</h3>
            <p className="mt-0.5 text-sm text-stone-500">{period}</p>
            <p className="mt-4 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-3xl font-semibold tracking-tight text-stone-900">
                    {value}
                </span>
                <span className="text-sm font-medium text-stone-500">{unit}</span>
            </p>
            <div className="mt-auto pt-5">{children}</div>
        </article>
    );
}

// The same height as a chart, so the cards stay level when one has no data.
function NoData({ text }: { text: string }) {
    return (
        <p className="flex h-32 items-center justify-center rounded-control border border-dashed border-stone-200 px-4 text-center text-sm text-pretty text-stone-500">
            {text}
        </p>
    );
}

function Split({ stats }: { stats: Stats['attendance'] }) {
    const parts = [
        { label: 'On time', n: stats.on_time, bar: 'bg-green-600' },
        { label: 'Late', n: stats.late, bar: 'bg-amber-500' },
        { label: 'No show', n: stats.no_show, bar: 'bg-red-600' },
    ];
    return (
        <div>
            <div
                className="reveal-x flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-stone-100"
                aria-hidden="true"
            >
                {parts.map(
                    (part) =>
                        part.n > 0 && (
                            <span
                                key={part.label}
                                className={`${part.bar} transition-[width] duration-700 ease-out`}
                                style={{ width: `${(part.n / stats.total) * 100}%` }}
                            />
                        ),
                )}
            </div>
            <ul className="mt-4 divide-y divide-stone-100 text-sm">
                {parts.map((part) => (
                    <li key={part.label} className="flex items-center gap-2 py-1.5">
                        <span className={`size-2.5 shrink-0 rounded-full ${part.bar}`} />
                        <span className="text-stone-700">{part.label}</span>
                        <span className="ml-auto font-medium text-stone-900 tabular-nums">
                            {part.n}
                        </span>
                        <span className="w-10 text-right text-stone-500 tabular-nums">
                            {Math.round((part.n / stats.total) * 100)}%
                        </span>
                    </li>
                ))}
            </ul>
            <p className="mt-1 text-xs text-stone-500 tabular-nums">
                {stats.total} started {stats.total === 1 ? 'duty' : 'duties'}
            </p>
        </div>
    );
}

// One bar per week. The current week is solid maroon, earlier weeks are lighter.
function WeekBars({ weeks }: { weeks: Stats['duty_hours']['weeks'] }) {
    const max = Math.max(...weeks.map((w) => w.hours), 1);
    const label = (iso: string) => day.format(new Date(`${iso}T00:00:00`));
    const current = weeks.at(-1);
    return (
        <figure>
            <div
                className="flex h-32 items-end gap-1.5 border-b border-stone-200"
                role="img"
                aria-label={`Hours per week: ${weeks.map((w) => `week of ${label(w.week)}, ${w.hours}`).join('; ')}.`}
            >
                {weeks.map((w, index) => (
                    <span
                        key={w.week}
                        title={`Week of ${label(w.week)}: ${w.hours} h`}
                        className={`grow-y flex-1 rounded-t-sm transition-[height,background-color] duration-500 ease-out hover:bg-maroon-800 ${index === weeks.length - 1 ? 'bg-maroon-700' : 'bg-maroon-200'}`}
                        style={{
                            ...stagger(index),
                            height: `${Math.max(w.hours > 0 ? 6 : 2, (w.hours / max) * 100)}%`,
                        }}
                    />
                ))}
            </div>
            <figcaption className="mt-1.5 flex justify-between text-xs text-stone-500 tabular-nums">
                <span>{weeks[0] ? label(weeks[0].week) : ''}</span>
                <span>This week{current ? `, ${current.hours} h` : ''}</span>
            </figcaption>
        </figure>
    );
}

// Weekly medians for the last five weeks. Gaps are weeks with no acknowledgements.
function Trend({ points }: { points: (number | null)[] }) {
    const known = points.filter((p): p is number => p !== null);
    if (known.length < 2) {
        return <NoData text="Not enough acknowledgements for a trend yet." />;
    }
    const max = Math.max(...known, 0.1);
    const step = 152 / Math.max(points.length - 1, 1);
    const at = (p: number, i: number) => ({ x: i * step + 4, y: 52 - (p / max) * 44 });
    const dots = points.flatMap((p, i) =>
        p === null ? [] : [{ ...at(p, i), last: i === points.length - 1 }],
    );
    const path = dots.map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x},${d.y}`).join(' ');
    return (
        <figure>
            <div className="reveal-x">
                <svg
                    viewBox="0 0 160 56"
                    preserveAspectRatio="none"
                    className="h-32 w-full overflow-visible border-b border-stone-200"
                    fill="none"
                    role="img"
                    aria-label={`Median hours to acknowledge, by week: ${points.map((p) => (p === null ? 'no data' : `${p} h`)).join(', ')}.`}
                >
                    <path
                        d={path}
                        className="stroke-maroon-700"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>
                <div className="relative -mt-32 h-32" aria-hidden="true">
                    {dots.map((d) => (
                        <span
                            key={d.x}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${d.last ? 'size-2.5 bg-maroon-700' : 'size-2 bg-maroon-300'}`}
                            style={{ left: `${(d.x / 160) * 100}%`, top: `${(d.y / 56) * 100}%` }}
                        />
                    ))}
                </div>
            </div>
            <figcaption className="mt-1.5 flex justify-between text-xs text-stone-500">
                <span>5 weeks ago</span>
                <span>This week</span>
            </figcaption>
        </figure>
    );
}

function TypeRows({ types }: { types: Stats['events_by_type']['types'] }) {
    const max = Math.max(...types.map((t) => t.count), 1);
    return (
        <ul className="space-y-3">
            {types.map((type, index) => (
                <li key={type.name} className="text-sm">
                    <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-stone-700">{type.name}</span>
                        <span className="font-medium text-stone-900 tabular-nums">
                            <CountUp value={type.count} />
                        </span>
                    </span>
                    <span
                        className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-100"
                        aria-hidden="true"
                    >
                        <span
                            className="grow-x block h-full rounded-full bg-maroon-700 transition-[width] duration-700 ease-out"
                            style={{ ...stagger(index), width: `${(type.count / max) * 100}%` }}
                        />
                    </span>
                </li>
            ))}
        </ul>
    );
}

function Statistics({ stats, start }: { stats: Stats; start: number }) {
    const { attendance, duty_hours: hours, acknowledge, events_by_type: types } = stats;
    const pct =
        attendance.total > 0 ? Math.round((attendance.on_time / attendance.total) * 100) : null;
    return (
        <section aria-labelledby="stats-heading" className="mt-10">
            <SectionHeading
                id="stats-heading"
                title="Statistics"
                intro="From finished duties and published events."
                index={start}
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    title="Attendance"
                    period={`${attendance.month}, started duties`}
                    index={start + 1}
                    value={<StatValue value={pct} suffix="%" />}
                    unit="on time"
                >
                    {attendance.total > 0 ? (
                        <Split stats={attendance} />
                    ) : (
                        <NoData text="No duties started this month yet." />
                    )}
                </StatCard>
                <StatCard
                    title="Duty hours"
                    period="Last 8 weeks"
                    index={start + 2}
                    value={<StatValue value={hours.total} />}
                    unit="hours"
                >
                    {hours.total > 0 ? (
                        <WeekBars weeks={hours.weeks} />
                    ) : (
                        <NoData text="No finished duties in the last 8 weeks." />
                    )}
                </StatCard>
                <StatCard
                    title="Time to acknowledge"
                    period="Last 30 days"
                    index={start + 3}
                    value={<StatValue value={acknowledge.median_hours} />}
                    unit="h median"
                >
                    <Trend points={acknowledge.trend} />
                </StatCard>
                <StatCard
                    title="Events by type"
                    period="Last 6 months, top 5"
                    index={start + 4}
                    value={<StatValue value={types.total} />}
                    unit="events"
                >
                    {types.types.length > 0 ? (
                        <TypeRows types={types.types} />
                    ) : (
                        <NoData text="No published events in the last 6 months." />
                    )}
                </StatCard>
            </div>
        </section>
    );
}

function Skeleton() {
    return (
        <div aria-busy="true">
            <p role="status" className="sr-only">
                Loading the dashboard...
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden="true">
                {[0, 1, 2, 3].map((cell) => (
                    <div
                        key={cell}
                        className="space-y-2 rounded-card bg-white p-4 ring-1 ring-stone-200 sm:p-5"
                    >
                        <div className="h-4 w-24 animate-pulse rounded bg-stone-200" />
                        <div className="h-8 w-10 animate-pulse rounded bg-stone-200" />
                    </div>
                ))}
            </div>
            <div
                className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-5"
                aria-hidden="true"
            >
                {[2, 3].map((span) => (
                    <div
                        key={span}
                        className={`space-y-4 rounded-card bg-white p-6 ring-1 ring-stone-200 ${span === 3 ? 'lg:col-span-3 lg:row-start-1' : 'lg:col-span-2 lg:col-start-4'}`}
                    >
                        <div className="h-5 w-36 animate-pulse rounded bg-stone-200" />
                        <div className="h-10 animate-pulse rounded bg-stone-200" />
                        <div className="h-10 animate-pulse rounded bg-stone-200" />
                    </div>
                ))}
            </div>
        </div>
    );
}

export function Dashboard() {
    const queryClient = useQueryClient();
    const data = useQuery({
        queryKey: ['dashboard'],
        queryFn: getDashboard,
        refetchInterval: 60_000,
    });
    const [today] = useState(() => new Date());
    const [pending, setPending] = useState<DashboardRow | null>(null);
    const [dialogError, setDialogError] = useState<string | null>(null);
    const noShow = useMutation({
        mutationFn: (row: DashboardRow) => markNoShow(row.id),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
                queryClient.invalidateQueries({ queryKey: ['event'] }),
            ]);
            setPending(null);
        },
        onError: (failure) => setDialogError(failMessage(failure)),
    });

    // The time of the last refresh, so "Happening now" and "late" move with the data.
    const now = data.dataUpdatedAt;
    const events = data.data?.today_events ?? [];
    const onDuty = data.data?.on_duty ?? [];
    const late = data.data?.not_on_duty ?? [];
    const waiting = data.data?.unacknowledged ?? [];
    const liveEvents = events.filter((event) => isLive(event, now)).length;
    const assignedToday = events.reduce((sum, event) => sum + event.people_count, 0);
    const firstName = pending?.person.split(' ')[0] ?? '';

    return (
        <div className="motion-own mx-auto max-w-[1440px]">
            <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div>
                    <div className="brand-stripe grow-x h-1 w-12 rounded-full" aria-hidden="true" />
                    <h1 className="enter mt-4 text-2xl font-semibold tracking-tight text-stone-900">
                        Dashboard
                    </h1>
                    <p className="enter mt-1 text-stone-600" style={stagger(1)}>
                        {longDay.format(today)}
                    </p>
                </div>
                {data.isSuccess && (
                    <div className="fade-in flex items-center gap-1 text-sm text-stone-500">
                        <p key={now} className="fade-in tabular-nums" aria-live="polite">
                            Updated {time.format(new Date(now))}
                        </p>
                        <button
                            type="button"
                            className="flex size-10 items-center justify-center rounded-control text-stone-600 transition duration-150 hover:bg-stone-100 hover:text-stone-900 active:scale-95 disabled:opacity-50"
                            aria-label="Refresh now"
                            disabled={data.isFetching}
                            onClick={() => void data.refetch()}
                        >
                            <RefreshIcon
                                className={`size-5 ${data.isFetching ? 'animate-spin' : ''}`}
                            />
                        </button>
                    </div>
                )}
            </header>

            {data.isPending && <Skeleton />}

            {data.isError && (
                <div className="mt-6 max-w-xl space-y-3">
                    <Alert tone="error">
                        The dashboard did not load. Check your connection and try again.
                    </Alert>
                    <Button
                        variant="secondary"
                        size="md"
                        loading={data.isFetching}
                        onClick={() => void data.refetch()}
                    >
                        {data.isFetching ? 'Retrying...' : 'Retry'}
                    </Button>
                </div>
            )}

            {data.data && (
                <>
                    <dl className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                        <Stat
                            icon={<CalendarIcon className="size-4" />}
                            label="Events today"
                            index={2}
                            value={events.length}
                            note={liveEvents > 0 ? `${liveEvents} happening now` : 'Published only'}
                        />
                        <Stat
                            icon={<PeopleIcon className="size-4" />}
                            label="On duty now"
                            index={3}
                            value={onDuty.length}
                            note={
                                assignedToday > 0
                                    ? `Of ${assignedToday} assigned today`
                                    : 'Nobody assigned today'
                            }
                            tone={onDuty.length > 0 ? 'live' : 'plain'}
                        />
                        <Stat
                            icon={<AlertIcon className="size-4" />}
                            label="Late to start"
                            index={4}
                            value={late.length}
                            note="30 min past shift start"
                            tone={late.length > 0 ? 'urgent' : 'plain'}
                        />
                        <Stat
                            icon={<ClockIcon className="size-4" />}
                            label="Not acknowledged"
                            index={5}
                            value={waiting.length}
                            note="Assigned, not confirmed"
                        />
                    </dl>

                    {/* The people lists come first in the page, so phones see them first.
                        On desktop they move to the right column. */}
                    <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
                        <div className="min-w-0 space-y-6 lg:col-span-2 lg:col-start-4 lg:row-start-1">
                            <Panel
                                id="late-heading"
                                index={7}
                                title="Late to start"
                                intro="Shift started 30 minutes ago. Duty not started."
                                count={late.length}
                            >
                                {late.length === 0 ? (
                                    <AllClear
                                        icon={<CheckIcon className="size-5" />}
                                        text="Everyone is on time."
                                    />
                                ) : (
                                    <PeopleRows
                                        rows={late}
                                        start={8}
                                        cap={CAP.late}
                                        aside={(row) => (
                                            <>
                                                {row.starts_at && (
                                                    <p className="text-sm font-semibold text-ember-700 tabular-nums">
                                                        {lateBy(row.starts_at, now)}
                                                    </p>
                                                )}
                                                <button
                                                    type="button"
                                                    className="inline-flex min-h-10 items-center rounded-control px-3 text-sm font-semibold text-red-700 ring-1 ring-stone-300 transition-colors ring-inset hover:bg-red-50 hover:ring-red-200 @md:min-h-8 @md:px-2.5 @md:text-xs"
                                                    onClick={() => {
                                                        setDialogError(null);
                                                        setPending(row);
                                                    }}
                                                >
                                                    Mark no show
                                                    <span className="sr-only">: {row.person}</span>
                                                </button>
                                            </>
                                        )}
                                    />
                                )}
                            </Panel>

                            <Panel
                                id="waiting-heading"
                                index={8}
                                title="Not acknowledged"
                                intro="Assigned, not confirmed yet. Grouped by event, soonest first."
                                count={waiting.length}
                            >
                                {waiting.length === 0 ? (
                                    <AllClear
                                        icon={<CheckIcon className="size-5" />}
                                        text="Everyone has acknowledged."
                                    />
                                ) : (
                                    <WaitingGroups rows={waiting} start={9} />
                                )}
                            </Panel>
                        </div>

                        <div className="min-w-0 space-y-6 lg:col-span-3 lg:row-start-1">
                            <Panel
                                id="today-heading"
                                index={6}
                                title="Today's events"
                                intro="Open an event to see its duties and people."
                                count={events.length}
                                action={
                                    <Link
                                        to="/admin/events"
                                        className="flex min-h-10 shrink-0 items-center gap-1 rounded-control text-sm font-semibold text-maroon-700 hover:underline"
                                    >
                                        All events
                                        <ChevronIcon className="size-4 -rotate-90" />
                                    </Link>
                                }
                            >
                                <TodayEvents events={events} now={now} start={7} />
                            </Panel>

                            <Panel
                                id="on-duty-heading"
                                index={7}
                                title="On duty now"
                                intro="Started duty and have not ended it."
                                count={onDuty.length}
                            >
                                {onDuty.length === 0 ? (
                                    <AllClear
                                        icon={<PeopleIcon className="size-5" />}
                                        text="Nobody is on duty right now."
                                    />
                                ) : (
                                    <PeopleRows
                                        rows={onDuty}
                                        start={8}
                                        cap={CAP.onDuty}
                                        aside={(row) => (
                                            <>
                                                <span
                                                    className={`${chipClass} gap-1.5 bg-ember-50 text-ember-700 ring-ember-200`}
                                                >
                                                    <LiveDot pulse />
                                                    On duty
                                                </span>
                                                <p className="text-xs text-stone-500 tabular-nums">
                                                    {row.duty_started_at &&
                                                        `Since ${when(row.duty_started_at)}`}
                                                    {row.ends_at &&
                                                        `${row.duty_started_at ? ', ' : ''}ends ${time.format(new Date(row.ends_at))}`}
                                                </p>
                                            </>
                                        )}
                                    />
                                )}
                            </Panel>
                        </div>
                    </div>

                    <OnView>
                        <Attention data={data.data} start={0} />
                    </OnView>
                    <OnView>
                        <Statistics stats={data.data.stats} start={0} />
                    </OnView>
                </>
            )}

            <ConfirmDialog
                open={pending !== null}
                title={`Mark ${pending?.person ?? ''} as no show?`}
                description={`${firstName} did not report for ${pending?.duty ?? 'this duty'} at ${pending?.event.title ?? 'this event'}. Their spot opens so you can fill it. This stays on their record.`}
                confirmLabel="Mark no show"
                loadingLabel="Saving..."
                cancelLabel="Keep"
                tone="danger"
                loading={noShow.isPending}
                error={dialogError}
                onConfirm={() => {
                    if (pending) noShow.mutate(pending);
                }}
                onCancel={() => setPending(null)}
            />
        </div>
    );
}
