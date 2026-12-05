// M-Duties (S1.5). A marshal or volunteer sees their own duties: event, time, place, duty type.
// Mobile first at 360 px. Tabs for Upcoming, Past and Cancelled, and a calendar button. In
// Upcoming, duties that need the person (on duty now, not acknowledged yet, or the next one) are
// full cards with one main button. The rest are short rows that open into the full card.
// Routine duty lives in a dock above the tab bar (RoutineDutyDock), so it never covers duties.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { acknowledgeAssignment, listMyAssignments, type MyAssignment } from '@/features/events/api';
import { PersonalCalendar, useShowCalendar } from '@/features/events/components/PersonalCalendar';
import {
    CalendarIcon,
    CheckIcon,
    ChevronIcon,
    ClipboardIcon,
} from '@/features/events/components/icons';
import { findLinkedDuty, linkedAssignmentId } from '@/features/events/dutyLink';
import { assignmentStatuses, chipClass } from '@/features/events/format';
import { DutyControl } from '@/features/monitoring/components/DutyControl';
import { ReportDueCard } from '@/features/monitoring/components/ReportDueCard';
import {
    RoutineDutyDock,
    useRoutineDockShown,
} from '@/features/monitoring/components/RoutineDutyDock';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ME_LIVE } from '@/shared/api/live';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const todayLine = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
});
const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const monthName = new Intl.DateTimeFormat(undefined, { month: 'short' });
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const stamp = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

function shiftTime(start: Date, end: Date) {
    return start.toDateString() === end.toDateString()
        ? `${clock.format(start)} to ${clock.format(end)}`
        : `${clock.format(start)} to ${shortDay.format(end)}, ${clock.format(end)}`;
}

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// "Today", "Tomorrow" or "Mon, Dec 7", plus "in 3 days" within a week. "Now" while it runs.
function dayLine(start: Date, end: Date, now: number) {
    if (start.getTime() <= now && now < end.getTime()) return 'Happening now';
    const days = Math.round((midnight(start) - midnight(new Date(now))) / 86_400_000);
    if (days === 0) return `Today, ${clock.format(start)}`;
    if (days === 1) return `Tomorrow, ${clock.format(start)}`;
    const label = `${weekday.format(start)}, ${shortDay.format(start)}`;
    return days > 1 && days < 7 ? `${label} · in ${days} days` : label;
}

const isCancelled = (duty: MyAssignment) =>
    duty.event.status === 'cancelled' || duty.status === 'cancelled';

// The short status a row shows. "Needs your OK" for a duty not acknowledged yet.
function rowStatus(duty: MyAssignment): { label: string; dot: string; text: string } {
    if (isCancelled(duty))
        return { label: 'Cancelled', dot: 'bg-stone-400', text: 'text-stone-600' };
    switch (duty.status) {
        case 'assigned':
            return { label: 'Needs your OK', dot: 'bg-ember-500', text: 'text-maroon-700' };
        case 'acknowledged':
            return { label: 'Acknowledged', dot: 'bg-green-600', text: 'text-green-800' };
        case 'on_duty':
            return { label: 'On duty', dot: 'bg-ember-500', text: 'text-ember-700' };
        case 'no_show':
            return { label: 'No show', dot: 'bg-red-600', text: 'text-red-800' };
        default:
            return {
                label: assignmentStatuses[duty.status].label,
                dot: 'bg-stone-400',
                text: 'text-stone-600',
            };
    }
}

// One small label over its value, in the two-column details grid of a duty card.
function Detail({
    label,
    wide = false,
    children,
}: {
    label: string;
    wide?: boolean;
    children: ReactNode;
}) {
    return (
        <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
            <dt className="text-[0.6875rem] font-semibold tracking-[0.06em] text-stone-500 uppercase">
                {label}
            </dt>
            <dd className="mt-0.5 text-[0.9375rem] font-medium text-pretty break-words text-stone-900 tabular-nums">
                {children}
            </dd>
        </div>
    );
}

function DutyCard({
    duty,
    now,
    ended = false,
    linked = false,
    inRow = false,
}: {
    duty: MyAssignment;
    now: number;
    ended?: boolean;
    linked?: boolean;
    // Opened from a row: the row already shows the date, title and status.
    inRow?: boolean;
}) {
    const start = new Date(duty.starts_at);
    const end = new Date(duty.ends_at);
    const cancelled = isCancelled(duty);
    const queryClient = useQueryClient();
    const acknowledge = useMutation({
        mutationFn: () => acknowledgeAssignment(duty.id),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-assignments'] }),
    });
    const headingId = `duty-${duty.id}`;
    const happening = !cancelled && !ended && start.getTime() <= now && now < end.getTime();
    const sameDay = start.toDateString() === end.toDateString();
    const status = cancelled
        ? { label: 'Cancelled', chip: 'bg-stone-100 text-stone-600 ring-stone-200' }
        : duty.status === 'assigned' || duty.status === 'acknowledged'
          ? null
          : assignmentStatuses[duty.status];
    const ring = linked
        ? 'ring-2 ring-maroon-600'
        : duty.status === 'on_duty' && !cancelled
          ? 'ring-2 ring-ember-500'
          : 'ring-1 ring-stone-200';

    return (
        <article
            id={`duty-card-${duty.id}`}
            aria-labelledby={inRow ? undefined : headingId}
            aria-label={inRow ? duty.event.title : undefined}
            aria-current={linked ? 'true' : undefined}
            className={`scroll-mt-20 overflow-hidden rounded-card bg-white ${ring}`}
        >
            <div className="p-4">
                {!inRow && (
                    <>
                        <div className="flex min-h-6 items-center justify-between gap-2">
                            {happening ? (
                                <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-ember-50 px-2.5 text-xs font-semibold text-ember-800 ring-1 ring-ember-200 ring-inset">
                                    <span
                                        className="size-1.5 rounded-full bg-ember-500"
                                        aria-hidden="true"
                                    />
                                    Happening now
                                </span>
                            ) : (
                                <p
                                    className={`text-[0.8125rem] font-semibold tabular-nums ${cancelled || ended ? 'text-stone-500' : 'text-maroon-700'}`}
                                >
                                    {ended || cancelled
                                        ? `${weekday.format(start)}, ${shortDay.format(start)}`
                                        : dayLine(start, end, now)}
                                </p>
                            )}
                            {status ? (
                                <span className={`${chipClass} shrink-0 ${status.chip}`}>
                                    {status.label}
                                </span>
                            ) : (
                                happening && (
                                    <span className="text-xs font-medium text-stone-500 tabular-nums">
                                        Ends {clock.format(end)}
                                    </span>
                                )
                            )}
                        </div>
                        <h3
                            id={headingId}
                            className={`mt-2.5 text-[1.1875rem] leading-snug font-semibold tracking-[-0.015em] text-balance ${cancelled ? 'text-stone-500' : 'text-stone-900'}`}
                        >
                            {duty.event.title}
                        </h3>
                    </>
                )}
                <dl className={`grid grid-cols-2 gap-x-4 gap-y-3 ${inRow ? '' : 'mt-3.5'}`}>
                    <Detail label="Time" wide={!sameDay}>
                        <span className="sr-only">
                            {weekday.format(start)}, {shortDay.format(start)},{' '}
                        </span>
                        {shiftTime(start, end)}
                    </Detail>
                    <Detail label="Place">{duty.event.location ?? 'To be confirmed'}</Detail>
                    <Detail label="Duty">{duty.duty_type ?? 'To be confirmed'}</Detail>
                    {duty.team_needed && <Detail label="Team">{duty.team_needed}</Detail>}
                </dl>
            </div>
            {duty.instructions && (
                <div className="border-t border-stone-100 px-4 py-3">
                    <p className="text-[0.6875rem] font-semibold tracking-[0.06em] text-stone-500 uppercase">
                        Instructions
                    </p>
                    <p className="mt-1 text-[0.9375rem] text-pretty whitespace-pre-line text-stone-700">
                        {duty.instructions}
                    </p>
                </div>
            )}
            {!cancelled && !ended && duty.status === 'assigned' && (
                <div className="border-t border-stone-100 px-4 py-3">
                    {acknowledge.isError && (
                        <div className="mb-3">
                            <Alert tone="error">
                                That did not save. Check your connection and try again.
                            </Alert>
                        </div>
                    )}
                    <div className="flex items-center gap-3">
                        <p className="min-w-0 flex-1 text-sm text-pretty text-stone-600">
                            New duty. Confirm you will be there.
                        </p>
                        <Button
                            className="min-h-11! shrink-0 px-4! text-sm!"
                            loading={acknowledge.isPending}
                            onClick={() => acknowledge.mutate()}
                        >
                            {acknowledge.isPending ? 'Saving...' : 'Acknowledge'}
                            <span className="sr-only"> duty</span>
                        </Button>
                    </div>
                </div>
            )}
            {!cancelled &&
                duty.event.status === 'published' &&
                (!ended || duty.status === 'on_duty') && <DutyControl duty={duty} />}
            {!cancelled && duty.status === 'acknowledged' && duty.acknowledged_at && (
                <p className="flex items-center gap-2 border-t border-stone-100 px-4 py-3 text-sm text-stone-600">
                    <CheckIcon className="size-4 shrink-0 text-green-700" />
                    <span className="tabular-nums">
                        You acknowledged this on {stamp.format(new Date(duty.acknowledged_at))}.
                    </span>
                </p>
            )}
        </article>
    );
}

// One short row. Tapping it opens the full card in place.
function DutyRow({
    duty,
    now,
    ended,
    open,
    onToggle,
    linkedId,
}: {
    duty: MyAssignment;
    now: number;
    ended: boolean;
    open: boolean;
    onToggle: () => void;
    linkedId: string | null;
}) {
    const start = new Date(duty.starts_at);
    const end = new Date(duty.ends_at);
    const status = rowStatus(duty);
    const panelId = `duty-row-${duty.id}`;
    return (
        <li>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={onToggle}
                className="flex min-h-16 w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-stone-50 active:bg-stone-100"
            >
                <span
                    className="flex size-11 shrink-0 flex-col items-center justify-center rounded-control bg-stone-100"
                    aria-hidden="true"
                >
                    <span
                        className={`text-[0.625rem] leading-none font-semibold tracking-[0.06em] uppercase ${ended || isCancelled(duty) ? 'text-stone-500' : 'text-maroon-700'}`}
                    >
                        {monthName.format(start)}
                    </span>
                    <span className="mt-0.5 text-base leading-none font-bold text-stone-900 tabular-nums">
                        {start.getDate()}
                    </span>
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-semibold text-stone-900">
                        {duty.event.title}
                    </span>
                    <span className="block truncate text-[0.8125rem] text-stone-500 tabular-nums">
                        <span className="sr-only">{shortDay.format(start)}, </span>
                        {shiftTime(start, end)}
                        {duty.event.location ? `, ${duty.event.location}` : ''}
                    </span>
                    <span
                        className={`mt-0.5 flex items-center gap-1.5 text-xs font-semibold ${status.text}`}
                    >
                        <span
                            className={`size-1.5 rounded-full ${status.dot}`}
                            aria-hidden="true"
                        />
                        {status.label}
                    </span>
                </span>
                <ChevronIcon
                    className={`size-5 shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && (
                <div id={panelId} className="px-3 pb-3">
                    <DutyCard
                        duty={duty}
                        now={now}
                        ended={ended}
                        linked={duty.id === linkedId}
                        inRow
                    />
                </div>
            )}
        </li>
    );
}

function RowList({
    duties,
    now,
    ended,
    openIds,
    toggle,
    linkedId,
}: {
    duties: MyAssignment[];
    now: number;
    ended: (duty: MyAssignment) => boolean;
    openIds: Set<string>;
    toggle: (id: string) => void;
    linkedId: string | null;
}) {
    return (
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-card bg-white ring-1 ring-stone-200">
            {duties.map((duty) => (
                <DutyRow
                    key={duty.id}
                    duty={duty}
                    now={now}
                    ended={ended(duty)}
                    open={openIds.has(duty.id)}
                    onToggle={() => toggle(duty.id)}
                    linkedId={linkedId}
                />
            ))}
        </ul>
    );
}

function Skeleton() {
    return (
        <div className="mt-5 space-y-3" aria-busy="true">
            <p role="status" className="sr-only">
                Loading your duties...
            </p>
            <div
                className="space-y-3 rounded-card bg-white p-4 ring-1 ring-stone-200"
                aria-hidden="true"
            >
                <div className="h-4 w-32 animate-pulse rounded bg-stone-200" />
                <div className="h-6 w-4/5 animate-pulse rounded bg-stone-200" />
                <div className="h-4 w-3/5 animate-pulse rounded bg-stone-200" />
                <div className="h-4 w-2/5 animate-pulse rounded bg-stone-200" />
            </div>
            <div className="h-16 animate-pulse rounded-card bg-stone-200/70" aria-hidden="true" />
        </div>
    );
}

// Dot on the calendar: gray when over or called off, then by where the person stands.
function dutyDot(duty: MyAssignment, now: number) {
    if (isCancelled(duty)) return 'bg-stone-300';
    if (new Date(duty.ends_at).getTime() < now) return 'bg-stone-400';
    if (duty.status === 'on_duty') return 'bg-ember-500';
    if (duty.status === 'assigned') return 'bg-sky-600';
    if (duty.status === 'acknowledged') return 'bg-green-600';
    return 'bg-maroon-700';
}

type Tab = 'upcoming' | 'past' | 'cancelled';

export function MyAssignments() {
    const duties = useQuery({
        queryKey: ['my-assignments'],
        queryFn: listMyAssignments,
        ...ME_LIVE,
    });
    const dockShown = useRoutineDockShown();
    const [params, setParams] = useSearchParams();
    const linkedId = linkedAssignmentId(params.get('assignment'));
    // A link from an email always shows the list, because the card is found there.
    const showCalendar = useShowCalendar() && linkedId === null;

    const [now] = useState(() => Date.now());
    const all = duties.data ?? [];
    const live = all.filter((duty) => duty.event.status !== 'cancelled');
    const cancelled = all.filter((duty) => duty.event.status === 'cancelled');
    const upcoming = live.filter((duty) => new Date(duty.ends_at).getTime() >= now);
    const past = live.filter((duty) => new Date(duty.ends_at).getTime() < now).reverse();
    const linked = findLinkedDuty(all, linkedId);
    const hasEnded = (duty: MyAssignment) => new Date(duty.ends_at).getTime() < now;

    // Upcoming: what needs the person now gets a full card, the rest waits in rows.
    const featured = upcoming.filter(
        (duty, i) => i === 0 || duty.status === 'on_duty' || duty.status === 'assigned',
    );
    const later = upcoming.filter((duty) => !featured.includes(duty));
    // An ended duty still running (forgot to end) shows as a full card on Past.
    const pastOpen = past.filter((duty) => duty.status === 'on_duty');
    const pastRows = past.filter((duty) => duty.status !== 'on_duty');

    // The tab follows a linked duty, otherwise it starts on Upcoming.
    const linkedTab: Tab | null = !linked
        ? null
        : linked.cancelled
          ? 'cancelled'
          : hasEnded(linked.duty)
            ? 'past'
            : 'upcoming';
    const [picked, setPicked] = useState<Tab | null>(null);
    const tab: Tab = picked ?? linkedTab ?? 'upcoming';

    const [opened, setOpened] = useState<Set<string>>(() => new Set());
    const openIds = new Set(opened);
    if (linked) openIds.add(linked.duty.id);
    const toggle = (id: string) =>
        setOpened((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const setCalendar = (on: boolean) =>
        setParams(
            (p) => {
                if (on) p.set('show', 'calendar');
                else p.delete('show');
                return p;
            },
            { replace: true },
        );

    // Scroll once per linked duty, not on every refetch.
    const linkedDutyId = linked?.duty.id ?? null;
    useEffect(() => {
        if (linkedDutyId === null) return;
        document.getElementById(`duty-card-${linkedDutyId}`)?.scrollIntoView({ block: 'center' });
    }, [linkedDutyId]);

    const tabs: { id: Tab; label: string; count: number }[] = [
        { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
        { id: 'past', label: 'Past', count: past.length },
        ...(cancelled.length > 0
            ? [{ id: 'cancelled' as const, label: 'Cancelled', count: cancelled.length }]
            : []),
    ];

    return (
        <div>
            <p className="text-[0.8125rem] font-medium text-stone-500">{todayLine.format(now)}</p>
            <h1 className="mt-0.5 text-[1.625rem] leading-tight font-bold tracking-[-0.025em] text-stone-900">
                My duties
            </h1>

            <ReportDueCard />

            {duties.isPending && <Skeleton />}

            {duties.isError && duties.data === undefined && (
                <div className="mt-6 space-y-3">
                    <Alert tone="error">
                        Your duties did not load. Check your connection and try again.
                    </Alert>
                    <Button
                        variant="secondary"
                        block
                        loading={duties.isFetching}
                        onClick={() => void duties.refetch()}
                    >
                        {duties.isFetching ? 'Retrying...' : 'Retry'}
                    </Button>
                </div>
            )}

            {duties.isSuccess && linkedId !== null && !linked && (
                <p
                    className="mt-4 rounded-control bg-stone-100 px-3 py-2.5 text-sm text-stone-700"
                    role="status"
                >
                    That duty is not in your list. It may have been removed.
                </p>
            )}

            {duties.isSuccess && all.length === 0 && (
                <div className="mt-6 flex max-w-2xl flex-col items-center rounded-card bg-white px-6 py-10 text-center ring-1 ring-stone-200 md:py-14">
                    <span className="flex size-11 items-center justify-center rounded-control border border-stone-200 text-maroon-700">
                        <ClipboardIcon className="size-5" />
                    </span>
                    <p className="mt-4 text-lg font-semibold text-stone-900">No duties yet</p>
                    <p className="mt-1 max-w-xs text-base text-pretty text-stone-600">
                        When DRRMO assigns you to an event, it shows up here.
                    </p>
                </div>
            )}

            {duties.isSuccess && all.length > 0 && (
                <div className="mt-5 flex items-center gap-2">
                    {!showCalendar && (
                        <div
                            role="tablist"
                            aria-label="Which duties"
                            className="flex min-w-0 flex-1 gap-0.5 rounded-[0.75rem] bg-stone-200/70 p-[3px]"
                        >
                            {tabs.map((t) => {
                                const selected = t.id === tab;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        role="tab"
                                        id={`tab-${t.id}`}
                                        aria-selected={selected}
                                        aria-controls="duties-panel"
                                        onClick={() => setPicked(t.id)}
                                        className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-[0.5625rem] px-1 text-sm font-semibold transition-colors ${selected ? 'bg-white text-stone-900 shadow-[0_1px_2px_rgb(24_24_27/0.1)]' : 'text-stone-600 hover:text-stone-900'}`}
                                    >
                                        {t.label}
                                        <span
                                            className={`text-xs tabular-nums ${'text-stone-500'}`}
                                        >
                                            {t.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {showCalendar && (
                        <p className="flex min-h-[2.875rem] flex-1 items-center text-base font-semibold text-stone-900">
                            Calendar
                        </p>
                    )}
                    <button
                        type="button"
                        aria-pressed={showCalendar}
                        aria-label={showCalendar ? 'Show the list' : 'Show the calendar'}
                        onClick={() => setCalendar(!showCalendar)}
                        className={`flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.75rem] transition-colors ${showCalendar ? 'bg-maroon-700 text-white' : 'bg-stone-200/70 text-stone-700 hover:bg-stone-200 hover:text-stone-900'}`}
                    >
                        <CalendarIcon className="size-5" />
                    </button>
                </div>
            )}

            {duties.isSuccess && all.length > 0 && showCalendar && (
                <PersonalCalendar
                    items={all}
                    noun="duty"
                    nouns="duties"
                    dotTone={(duty) => dutyDot(duty, now)}
                    renderDay={(onDay) => (
                        <div className="mt-3 grid gap-3">
                            {onDay.map((duty) => (
                                <DutyCard
                                    key={duty.id}
                                    duty={duty}
                                    now={now}
                                    ended={hasEnded(duty)}
                                />
                            ))}
                        </div>
                    )}
                />
            )}

            {duties.isSuccess && all.length > 0 && !showCalendar && (
                <div
                    id="duties-panel"
                    role="tabpanel"
                    aria-labelledby={`tab-${tab}`}
                    className="mt-5"
                >
                    {tab === 'upcoming' &&
                        (upcoming.length === 0 ? (
                            <p className="rounded-card bg-white px-4 py-4 text-base text-stone-600 ring-1 ring-stone-200">
                                No upcoming duties. New ones show up here.
                            </p>
                        ) : (
                            <>
                                <div className="grid gap-3 lg:grid-cols-2">
                                    {featured.map((duty) => (
                                        <DutyCard
                                            key={duty.id}
                                            duty={duty}
                                            now={now}
                                            linked={duty.id === linkedId}
                                        />
                                    ))}
                                </div>
                                {later.length > 0 && (
                                    <section aria-labelledby="later-heading" className="mt-6">
                                        <h2
                                            id="later-heading"
                                            className="mb-2 text-[0.8125rem] font-semibold text-stone-500"
                                        >
                                            Later
                                        </h2>
                                        <RowList
                                            duties={later}
                                            now={now}
                                            ended={() => false}
                                            openIds={openIds}
                                            toggle={toggle}
                                            linkedId={linkedId}
                                        />
                                    </section>
                                )}
                            </>
                        ))}

                    {tab === 'past' &&
                        (past.length === 0 ? (
                            <p className="rounded-card bg-white px-4 py-4 text-base text-stone-600 ring-1 ring-stone-200">
                                No past duties yet.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {pastOpen.map((duty) => (
                                    <DutyCard
                                        key={duty.id}
                                        duty={duty}
                                        now={now}
                                        ended
                                        linked={duty.id === linkedId}
                                    />
                                ))}
                                {pastRows.length > 0 && (
                                    <RowList
                                        duties={pastRows}
                                        now={now}
                                        ended={() => true}
                                        openIds={openIds}
                                        toggle={toggle}
                                        linkedId={linkedId}
                                    />
                                )}
                            </div>
                        ))}

                    {tab === 'cancelled' && (
                        <>
                            <p className="mb-3 text-sm text-pretty text-stone-600">
                                These events were called off. You do not need to report for them.
                            </p>
                            <RowList
                                duties={cancelled}
                                now={now}
                                ended={hasEnded}
                                openIds={openIds}
                                toggle={toggle}
                                linkedId={linkedId}
                            />
                        </>
                    )}
                </div>
            )}

            {/* Room for the routine duty dock, so it never covers the last duty. */}
            {dockShown && <div className="h-20 md:h-16" aria-hidden="true" />}
            <RoutineDutyDock />
        </div>
    );
}
