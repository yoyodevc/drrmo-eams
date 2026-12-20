// M-Reports. One job per block: the emergency button, the site report that is due, then what was
// sent today. Reviewer marshals get a My reports / Review switch at the top (?tab=review), and the
// Review side lists what needs them: open emergencies with a quick Acknowledge, then late reports.
// Quiet on purpose: soft white cards with hairline rows, and red only where something is urgent.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { useState, type ReactNode } from 'react';
import { useMe } from '@/app/auth';
import { listMyAssignments } from '@/features/events/api';
import {
    acknowledgeEmergency,
    emergencySource,
    getAttention,
    listReportSlots,
    type ReviewEmergency,
} from '../../api';
import { EmergencySender, MyEmergencyList } from '../../components/EmergencySender';
import { StatusChip, TypeIcon } from '../../components/emergencyUi';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import {
    ago,
    CheckIcon,
    ChevronIcon,
    ClockIcon,
    ReportChip,
    typeName,
    useNow,
} from '../../components/reportsUi';
import { useMyDutySession } from '../../hooks/useMyDutySession';
import { useOpenEmergencies } from '../../hooks/useOpenEmergencies';
import { ME_LIVE } from '@/shared/api/live';

const eyebrow = 'text-[0.8125rem] font-semibold text-stone-500';
const card = 'mt-2 rounded-card bg-white ring-1 ring-stone-200';
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function Skeleton() {
    return <div aria-hidden="true" className="mt-2 h-20 animate-pulse rounded-card bg-stone-200" />;
}

// A square tile for an icon or a time, like the date tile on My duties.
function Tile({ children, tone = 'bg-stone-100' }: { children: ReactNode; tone?: string }) {
    return (
        <span
            aria-hidden="true"
            className={`flex size-11 shrink-0 flex-col items-center justify-center rounded-control ${tone}`}
        >
            {children}
        </span>
    );
}

// The live duty, in the same shape as the "Happening now" card on My duties.
function OnDutyCard({
    title,
    since,
    children,
}: {
    title: string;
    since: string | null;
    children: ReactNode;
}) {
    return (
        <article className="mt-2 overflow-hidden rounded-card bg-white p-4 ring-2 ring-ember-500">
            <div className="flex min-h-6 items-center justify-between gap-2">
                <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-ember-50 px-2.5 text-xs font-semibold text-ember-800 ring-1 ring-ember-200 ring-inset">
                    <span className="size-1.5 rounded-full bg-ember-500" aria-hidden="true" />
                    On duty
                </span>
                {since && (
                    <span className="text-xs font-medium text-stone-500 tabular-nums">
                        Since {clock.format(new Date(since))}
                    </span>
                )}
            </div>
            <h3 className="mt-2.5 text-[1.1875rem] leading-snug font-semibold tracking-[-0.015em] text-balance text-stone-900">
                {title}
            </h3>
            {children}
        </article>
    );
}

function TimeTile({ iso }: { iso: string }) {
    const [time, half] = clock.format(new Date(iso)).split(' ');
    return (
        <Tile>
            <span className="text-[0.8125rem] leading-none font-bold text-stone-900 tabular-nums">
                {time}
            </span>
            {half && (
                <span className="mt-0.5 text-[0.625rem] leading-none font-semibold tracking-[0.06em] text-stone-500 uppercase">
                    {half}
                </span>
            )}
        </Tile>
    );
}

function EmergencySection() {
    const duties = useQuery({
        queryKey: ['my-assignments'],
        queryFn: listMyAssignments,
        ...ME_LIVE,
    });
    const onDuty = (duties.data ?? []).filter((d) => d.status === 'on_duty');
    const routine = useMyDutySession();
    const session = routine.data?.session ?? null;

    return (
        <section aria-labelledby="emergency-heading">
            <h2 id="emergency-heading" className={eyebrow}>
                Emergency
            </h2>
            {duties.isPending ? (
                <Skeleton />
            ) : onDuty.length === 0 && !session ? (
                <Link
                    to="/me"
                    className={`${card} flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-stone-50 active:bg-stone-100`}
                >
                    <Tile>
                        <ClockIcon className="size-5 text-stone-500" />
                    </Tile>
                    <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-stone-900">
                            You are not on duty
                        </span>
                        <span className="block text-sm text-stone-600">
                            Start a duty to send an emergency.
                        </span>
                    </span>
                    <ChevronIcon className="size-5 shrink-0 text-stone-400" />
                </Link>
            ) : (
                <>
                    {session && (
                        <OnDutyCard
                            title={`Routine duty${session.post ? `, ${session.post.name}` : ''}`}
                            since={session.started_at}
                        >
                            <EmergencySender
                                target={{ kind: 'routine', id: session.id }}
                                showList={false}
                            />
                        </OnDutyCard>
                    )}
                    {onDuty.map((duty) => (
                        <OnDutyCard
                            key={duty.id}
                            title={duty.event.title}
                            since={duty.duty_started_at}
                        >
                            <EmergencySender
                                target={{ kind: 'event', id: duty.id }}
                                showList={false}
                            />
                        </OnDutyCard>
                    ))}
                </>
            )}
            <MyEmergencyList />
        </section>
    );
}

function SiteReportsSection() {
    const slots = useQuery({
        queryKey: ['report-slots'],
        queryFn: listReportSlots,
        refetchInterval: 60_000,
    });
    const all = slots.data ?? [];
    const due = all.filter((s) => s.status === 'pending' || s.status === 'overdue');
    const today = new Date().toDateString();
    const earlier = all
        .filter((s) => s.status !== 'pending' && s.status !== 'overdue')
        .filter((s) => new Date(s.due_at).toDateString() === today)
        .sort((a, b) => b.due_at.localeCompare(a.due_at));

    return (
        <>
            <section aria-labelledby="due-heading" className="mt-8">
                <h2 id="due-heading" className={eyebrow}>
                    Due now
                </h2>
                {slots.isPending ? (
                    <Skeleton />
                ) : due.length === 0 ? (
                    <div className={`${card} flex min-h-16 items-center gap-3 px-4 py-3`}>
                        <Tile tone="bg-green-50">
                            <CheckIcon className="size-5 text-green-700" />
                        </Tile>
                        <div className="min-w-0">
                            <p className="font-semibold text-stone-900">No report due</p>
                            <p className="text-sm text-stone-600">
                                Reports are due every 2 hours on duty.
                            </p>
                        </div>
                    </div>
                ) : (
                    <ul className="enter-each mt-2 space-y-3">
                        {due.map((slot) => {
                            const late = slot.status === 'overdue';
                            return (
                                <li
                                    key={slot.id}
                                    className={`overflow-hidden rounded-card bg-white p-4 ${late ? 'ring-2 ring-ember-500' : 'ring-1 ring-stone-200'}`}
                                >
                                    <div className="flex min-h-6 items-center justify-between gap-2">
                                        <p
                                            className={`text-[0.8125rem] font-semibold tabular-nums ${late ? 'text-ember-700' : 'text-maroon-700'}`}
                                        >
                                            {late ? 'Was due' : 'Due'}{' '}
                                            {clock.format(new Date(slot.due_at))}
                                        </p>
                                        <ReportChip status={slot.status} />
                                    </div>
                                    <h3 className="mt-2.5 text-[1.1875rem] leading-snug font-semibold tracking-[-0.015em] text-balance text-stone-900">
                                        {slot.event ?? 'Site report'}
                                    </h3>
                                    <Link
                                        to={`/me/reports/${slot.id}`}
                                        className="mt-4 flex min-h-12 items-center justify-center rounded-control bg-maroon-700 px-5 text-base font-semibold text-white transition-colors hover:bg-maroon-800 active:bg-maroon-900"
                                    >
                                        Write report
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {earlier.length > 0 && (
                <section aria-labelledby="earlier-heading" className="mt-8">
                    <h2 id="earlier-heading" className={eyebrow}>
                        Sent today
                    </h2>
                    <ul className={`${card} divide-y divide-stone-100 overflow-hidden`}>
                        {earlier.map((slot) => (
                            <li key={slot.id}>
                                <Link
                                    to={`/me/reports/${slot.id}`}
                                    className="flex min-h-16 items-center gap-3 px-3.5 py-3 transition-colors hover:bg-stone-50 active:bg-stone-100"
                                >
                                    <TimeTile iso={slot.submitted_at ?? slot.due_at} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[0.9375rem] font-semibold text-stone-900">
                                            Site report
                                        </span>
                                        <span className="block truncate text-sm text-stone-600">
                                            {slot.event ?? 'Event'}
                                        </span>
                                    </span>
                                    <ReportChip status={slot.status} />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}

function ReviewEmergencyRow({ e, now }: { e: ReviewEmergency; now: number }) {
    const queryClient = useQueryClient();
    const ack = useMutation({
        mutationFn: () => acknowledgeEmergency(e.id),
        onSuccess: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ['emergencies'] }),
                queryClient.invalidateQueries({ queryKey: ['attention'] }),
            ]),
    });
    const waiting = e.status === 'sent';

    return (
        <li className="px-4 py-3.5">
            <div className="flex items-start gap-3">
                <Tile tone={waiting ? 'bg-red-50' : 'bg-stone-100'}>
                    <TypeIcon
                        type={e.type}
                        className={`size-5 ${waiting ? 'text-red-700' : 'text-stone-500'}`}
                    />
                </Tile>
                <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-stone-900">{typeName(e.type)} emergency</p>
                        <span
                            className={`shrink-0 text-sm tabular-nums ${waiting ? 'font-semibold text-red-800' : 'text-stone-500'}`}
                        >
                            {ago(e.sent_at, now).replace(' ago', '')}
                        </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-stone-600">
                        {e.reporter ?? 'Unknown'} ·{' '}
                        {emergencySource({ routine: e.routine, event: e.event.title })}
                    </p>
                    {!waiting && (
                        <p className="mt-1.5">
                            <StatusChip
                                kind="acknowledged"
                                label={`Handled by ${e.acknowledged_by ?? 'someone'}`}
                            />
                        </p>
                    )}
                </div>
            </div>
            <div className="mt-3 flex gap-2">
                {waiting && (
                    <Button
                        size="md"
                        className="min-h-12 flex-1"
                        loading={ack.isPending}
                        onClick={() => ack.mutate()}
                    >
                        {ack.isPending ? 'Acknowledging...' : 'Acknowledge'}
                    </Button>
                )}
                <Link
                    to={`/me/emergencies?open=${e.id}`}
                    className="inline-flex min-h-12 flex-1 items-center justify-center rounded-control border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50"
                >
                    Details
                </Link>
            </div>
            {ack.isError && (
                <div className="mt-3">
                    <Alert tone="error">{ack.error.message}</Alert>
                </div>
            )}
        </li>
    );
}

function ReviewTab() {
    const { open, loaded } = useOpenEmergencies();
    const now = useNow();
    const attention = useQuery({
        queryKey: ['attention'],
        queryFn: getAttention,
        refetchInterval: 30_000,
    });
    const late = attention.data?.reports ?? [];
    const [allLate, setAllLate] = useState(false);
    const shownLate = allLate ? late : late.slice(0, 5);
    const sorted = [...open].sort(
        (a, b) =>
            Number(b.status === 'sent') - Number(a.status === 'sent') ||
            a.sent_at.localeCompare(b.sent_at),
    );

    return (
        <>
            <section aria-labelledby="review-em" className="mt-6">
                <h2 id="review-em" className={eyebrow}>
                    Emergencies{loaded ? ` · ${open.length} open` : ''}
                </h2>
                {!loaded ? (
                    <Skeleton />
                ) : sorted.length === 0 ? (
                    <div className={`${card} flex items-center gap-3 p-4`}>
                        <CheckIcon className="size-5 shrink-0 text-green-700" />
                        <p className="font-medium text-stone-900">No open emergencies</p>
                    </div>
                ) : (
                    <ul className={`enter-each ${card} divide-y divide-stone-100 overflow-hidden`}>
                        {sorted.map((e) => (
                            <ReviewEmergencyRow key={e.id} e={e} now={now} />
                        ))}
                    </ul>
                )}
                <Link
                    to="/me/emergencies"
                    className="mt-1 inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-maroon-700"
                >
                    All emergencies
                    <ChevronIcon className="size-4" />
                </Link>
            </section>

            <section aria-labelledby="review-late" className="mt-6">
                <h2 id="review-late" className={eyebrow}>
                    Late site reports{attention.data ? ` · ${late.length}` : ''}
                </h2>
                {attention.isPending ? (
                    <Skeleton />
                ) : late.length === 0 ? (
                    <div className={`${card} flex items-center gap-3 p-4`}>
                        <CheckIcon className="size-5 shrink-0 text-green-700" />
                        <p className="font-medium text-stone-900">No report is late</p>
                    </div>
                ) : (
                    <ul className={`${card} divide-y divide-stone-100 overflow-hidden`}>
                        {shownLate.map((r) => (
                            <li key={r.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold text-stone-900">
                                        {r.author ?? 'Reporter'}
                                    </span>
                                    <span className="block truncate text-sm text-stone-600 tabular-nums">
                                        Due {clock.format(new Date(r.due_at))} ·{' '}
                                        {r.event ?? 'Event'}
                                    </span>
                                </span>
                                <ReportChip status={r.status} />
                            </li>
                        ))}
                    </ul>
                )}
                {late.length > shownLate.length && (
                    <button
                        type="button"
                        onClick={() => setAllLate(true)}
                        className="mt-1 inline-flex min-h-12 items-center text-sm font-semibold text-maroon-700"
                    >
                        Show all {late.length}
                    </button>
                )}
            </section>
        </>
    );
}

export function MyReports() {
    const me = useMe().data;
    const reviewer = me?.permissions.includes('reports.view') ?? false;
    const { waiting } = useOpenEmergencies();
    const [params, setParams] = useSearchParams();
    const review = reviewer && params.get('tab') === 'review';

    function pick(tab: 'mine' | 'review') {
        const next = new URLSearchParams(params);
        if (tab === 'review') next.set('tab', 'review');
        else next.delete('tab');
        setParams(next, { replace: true });
    }

    return (
        <div className="mx-auto max-w-2xl">
            <h1 className="text-[1.625rem] leading-tight font-bold tracking-[-0.025em] text-stone-900">
                Reports
            </h1>
            <p className="mt-1 text-base text-pretty text-stone-600">
                Emergencies and site reports.
            </p>

            {reviewer && (
                <div
                    role="tablist"
                    aria-label="Which reports"
                    className="mt-5 flex gap-0.5 rounded-[0.75rem] bg-stone-200/70 p-[3px]"
                >
                    {(
                        [
                            ['mine', 'My reports'],
                            ['review', 'Review'],
                        ] as const
                    ).map(([id, label]) => {
                        const on = (id === 'review') === review;
                        return (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={on}
                                onClick={() => pick(id)}
                                className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-[0.5625rem] px-1 text-sm font-semibold transition-colors ${on ? 'bg-white text-stone-900 shadow-[0_1px_2px_rgb(24_24_27/0.1)]' : 'text-stone-600 hover:text-stone-900'}`}
                            >
                                {label}
                                {id === 'review' && waiting > 0 && (
                                    <span className="text-xs font-bold text-red-700 tabular-nums">
                                        {waiting}
                                        <span className="sr-only"> not acknowledged</span>
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}

            {review ? (
                <ReviewTab />
            ) : (
                <>
                    <div className="mt-6">
                        <EmergencySection />
                    </div>
                    <SiteReportsSection />
                </>
            )}
        </div>
    );
}
