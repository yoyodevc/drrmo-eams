// M-Reports. One job per block: the emergency button, the site report that is due, then what was
// sent today. Reviewer marshals get a My reports / Review switch at the top (?tab=review), and the
// Review side lists what needs them: open emergencies with a quick Acknowledge, then late reports.
// Quiet on purpose: soft white cards with hairline rows, and red only where something is urgent.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { useState } from 'react';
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
                <div className={`${card} flex items-start gap-3 p-4`}>
                    <ClockIcon className="mt-0.5 size-5 shrink-0 text-stone-400" />
                    <div className="min-w-0">
                        <p className="font-medium text-stone-900">You are not on duty</p>
                        <Link
                            to="/me"
                            className="mt-1 inline-flex min-h-12 items-center text-sm font-semibold text-maroon-700"
                        >
                            Go to my duties
                        </Link>
                    </div>
                </div>
            ) : (
                <>
                    {session && (
                        <div className={`${card} p-4`}>
                            <p className="flex items-center gap-2 text-sm text-stone-600">
                                <span
                                    aria-hidden="true"
                                    className="size-2 rounded-full bg-ember-600"
                                />
                                <span className="min-w-0 truncate">
                                    On duty since {clock.format(new Date(session.started_at))}
                                </span>
                            </p>
                            <p className="mt-1 font-semibold text-stone-900">
                                Routine duty{session.post ? `, ${session.post.name}` : ''}
                            </p>
                            <EmergencySender
                                target={{ kind: 'routine', id: session.id }}
                                showList={false}
                            />
                        </div>
                    )}
                    {onDuty.map((duty) => (
                        <div key={duty.id} className={`${card} p-4`}>
                            <p className="flex items-center gap-2 text-sm text-stone-600">
                                <span
                                    aria-hidden="true"
                                    className="size-2 rounded-full bg-ember-600"
                                />
                                <span className="min-w-0 truncate">
                                    On duty
                                    {duty.duty_started_at
                                        ? ` since ${clock.format(new Date(duty.duty_started_at))}`
                                        : ''}
                                </span>
                            </p>
                            <p className="mt-1 font-semibold text-stone-900">{duty.event.title}</p>
                            <EmergencySender
                                target={{ kind: 'event', id: duty.id }}
                                showList={false}
                            />
                        </div>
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
                    <div className={`${card} p-4`}>
                        <p className="font-medium text-stone-900">No report due</p>
                        <p className="mt-0.5 text-sm text-stone-600">
                            Reports are due every 2 hours on duty.
                        </p>
                    </div>
                ) : (
                    <ul className="enter-each mt-2 space-y-3">
                        {due.map((slot) => {
                            const late = slot.status === 'overdue';
                            return (
                                <li key={slot.id} className={`${card} mt-0 p-4`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-stone-900">
                                                Site report
                                            </p>
                                            <p className="mt-0.5 truncate text-sm text-stone-600">
                                                {slot.event ?? 'Event'}
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="font-semibold text-stone-900 tabular-nums">
                                                {clock.format(new Date(slot.due_at))}
                                            </p>
                                            <p
                                                className={`mt-0.5 text-sm font-semibold ${late ? 'text-ember-700' : 'text-stone-600'}`}
                                            >
                                                {late ? 'Overdue' : 'Due'}
                                            </p>
                                        </div>
                                    </div>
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
                                    className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-stone-50 active:bg-stone-100"
                                >
                                    <span className="w-[4.5rem] shrink-0 text-sm font-semibold text-stone-900 tabular-nums">
                                        {clock.format(new Date(slot.due_at))}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-sm text-stone-600">
                                        {slot.event ?? 'Site report'}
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
                <TypeIcon
                    type={e.type}
                    className={`mt-0.5 size-5 shrink-0 ${waiting ? 'text-red-700' : 'text-stone-400'}`}
                />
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
                    role="group"
                    aria-label="Show"
                    className="mt-4 grid grid-cols-2 gap-1 rounded-control bg-stone-100 p-1"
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
                                aria-pressed={on}
                                onClick={() => pick(id)}
                                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[8px] text-[0.9375rem] font-semibold transition-colors ${on ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'}`}
                            >
                                {label}
                                {id === 'review' && waiting > 0 && (
                                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-700 px-1.5 text-xs text-white tabular-nums">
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
