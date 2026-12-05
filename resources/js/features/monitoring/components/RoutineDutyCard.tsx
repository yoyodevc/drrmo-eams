// Routine duty on the Duties tab: on duty without an event, for example a daily gate round.
// Only for roles with `duty.routine`. Off duty it is one short row with a Start button, so the
// event duties below stay in view. People move around on routine duty, so there is no post to pick.
// While on it, the phone shares its location like on event duty and the person can send an
// emergency. One duty at a time: it cannot start during event duty.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useMe } from '@/app/auth';
import { listMyAssignments } from '@/features/events/api';
import { PinIcon } from '@/features/events/components/icons';
import { agreeToLocationConsent } from '@/features/records/api';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ME_LIVE } from '@/shared/api/live';
import { endRoutineDuty, startRoutineDuty } from '../api';
import { MY_DUTY_SESSION_KEY, useMyDutySession } from '../hooks/useMyDutySession';
import { EmergencySender } from './EmergencySender';
import { LocationConsentPoints } from './LocationConsentPoints';
import { TrackingBanner } from './TrackingBanner';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const headingId = 'routine-duty-heading';

function Mark({ on }: { on: boolean }) {
    return (
        <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-control ring-1 ring-inset ${on ? 'bg-ember-50 text-ember-700 ring-ember-200' : 'bg-sky-50 text-sky-700 ring-sky-200'}`}
            aria-hidden="true"
        >
            <PinIcon className="size-5" />
        </span>
    );
}

export function RoutineDutyCard() {
    const routine = useMyDutySession();
    const queryClient = useQueryClient();
    const me = useMe().data;
    const duties = useQuery({
        queryKey: ['my-assignments'],
        queryFn: listMyAssignments,
        enabled: routine.allowed,
        ...ME_LIVE,
    });
    const [asking, setAsking] = useState(false);
    const [ending, setEnding] = useState(false);

    const refresh = () => queryClient.invalidateQueries({ queryKey: MY_DUTY_SESSION_KEY });
    const start = useMutation({ mutationFn: startRoutineDuty, onSuccess: refresh });
    // Agree writes the location consent, refreshes /api/me, then carries on with Start.
    const agree = useMutation({
        mutationFn: async () => {
            await agreeToLocationConsent();
            await queryClient.invalidateQueries({ queryKey: ['me'] });
            await startRoutineDuty();
        },
        onSuccess: async () => {
            setAsking(false);
            await refresh();
        },
    });
    const end = useMutation({
        mutationFn: endRoutineDuty,
        onSuccess: async () => {
            setEnding(false);
            await refresh();
        },
    });

    if (!routine.allowed) return null;

    if (routine.isPending) {
        return (
            <div
                className="mt-6 flex items-center gap-3 rounded-card bg-white p-4 ring-1 ring-stone-200"
                aria-busy="true"
            >
                <div className="size-10 shrink-0 animate-pulse rounded-control bg-stone-200" />
                <div className="flex-1 space-y-2">
                    <div className="h-4 w-28 animate-pulse rounded bg-stone-200" />
                    <div className="h-3.5 w-40 animate-pulse rounded bg-stone-200" />
                </div>
            </div>
        );
    }

    if (routine.data === undefined) {
        return (
            <div className="mt-6">
                <Alert tone="error">Routine duty did not load. It will try again shortly.</Alert>
            </div>
        );
    }

    const session = routine.data.session;

    if (session) {
        return (
            <section
                aria-labelledby={headingId}
                className="mt-6 rounded-card bg-white ring-2 ring-ember-500"
            >
                <div className="flex items-start gap-3 p-4">
                    <Mark on />
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                            <h2 id={headingId} className="text-base font-semibold text-stone-900">
                                Routine duty
                            </h2>
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ember-50 px-2.5 py-1 text-xs font-semibold text-ember-700 ring-1 ring-ember-200 ring-inset">
                                <span
                                    className="size-1.5 rounded-full bg-ember-500"
                                    aria-hidden="true"
                                />
                                On duty
                            </span>
                        </div>
                        <p className="mt-0.5 text-sm text-pretty text-stone-600 tabular-nums">
                            Since {clock.format(new Date(session.started_at))}. Ends by itself at{' '}
                            {clock.format(new Date(session.auto_end_at))}.
                        </p>
                    </div>
                </div>
                <div className="rounded-b-card border-t border-ember-200 bg-ember-50 px-4 py-3">
                    <TrackingBanner target={{ kind: 'routine', id: session.id }} />
                    <EmergencySender target={{ kind: 'routine', id: session.id }} />
                    <Button
                        block
                        variant="secondary"
                        className="mt-3"
                        onClick={() => {
                            end.reset();
                            setEnding(true);
                        }}
                    >
                        End routine duty
                    </Button>
                    <ConfirmDialog
                        open={ending}
                        title="End routine duty?"
                        description="Your phone stops sharing your location."
                        confirmLabel="End duty"
                        loading={end.isPending}
                        loadingLabel="Ending..."
                        error={end.error?.message ?? null}
                        onConfirm={() => end.mutate()}
                        onCancel={() => setEnding(false)}
                    />
                </div>
            </section>
        );
    }

    const onEvent = (duties.data ?? []).find((d) => d.status === 'on_duty') ?? null;
    const failed = start.error ?? null;
    const onStart = () => {
        start.reset();
        if (me && !me.consent.location_tracking) setAsking(true);
        else start.mutate();
    };

    return (
        <section
            aria-labelledby={headingId}
            className="mt-6 rounded-card bg-white ring-1 ring-stone-200"
        >
            <div className="flex items-center gap-3 p-4">
                <Mark on={false} />
                <div className="min-w-0 flex-1">
                    <h2 id={headingId} className="text-base font-semibold text-stone-900">
                        Routine duty
                    </h2>
                    <p className="mt-0.5 text-sm text-pretty text-stone-600">
                        {onEvent
                            ? 'You can start it after your event duty ends.'
                            : 'Not on duty. Location sharing is off.'}
                    </p>
                </div>
                {!onEvent && (
                    <Button
                        variant="duty"
                        className="shrink-0"
                        loading={start.isPending}
                        onClick={onStart}
                    >
                        {start.isPending ? 'Starting...' : 'Start'}
                    </Button>
                )}
            </div>
            {failed && (
                <div className="px-4 pb-4">
                    <Alert tone="error">{failed.message}</Alert>
                </div>
            )}
            <ConfirmDialog
                open={asking}
                title="Share your location on duty?"
                description="DRRMO needs your location to keep you safe and see where help is needed."
                confirmLabel="Agree and start duty"
                cancelLabel="Not now"
                loading={agree.isPending}
                loadingLabel="Starting..."
                error={agree.error?.message ?? null}
                onConfirm={() => agree.mutate()}
                onCancel={() => {
                    agree.reset();
                    setAsking(false);
                }}
            >
                <LocationConsentPoints />
            </ConfirmDialog>
        </section>
    );
}
