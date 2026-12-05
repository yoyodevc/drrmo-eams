// Routine duty on the Duties tab: on duty without an event, for example a daily gate round.
// Only for roles with `duty.routine`. People move around on routine duty, so there is no post to
// pick. It must never push event duties out of view:
// - Off duty, Start routine duty is one button in the page header (RoutineDutyHeader).
// - On duty, a short ember strip (RoutineDutyCard): since when, End, the sharing state in one
//   line, and Report an emergency.
// One duty at a time: it cannot start during event duty, so the button hides then.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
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

/**
 * The page title on the left and, for people who can do routine duty and are off duty,
 * a Start routine duty button on the right. A failed start shows under the title.
 */
export function RoutineDutyHeader({ children }: { children: ReactNode }) {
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

    const onEvent = (duties.data ?? []).some((d) => d.status === 'on_duty');
    const canStart = routine.allowed && routine.isSuccess && !routine.data.session && !onEvent;
    const onStart = () => {
        start.reset();
        if (me && !me.consent.location_tracking) setAsking(true);
        else start.mutate();
    };

    return (
        <>
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">{children}</div>
                {canStart && (
                    <Button
                        variant="secondary"
                        className="shrink-0 px-3.5! text-sm!"
                        loading={start.isPending}
                        onClick={onStart}
                    >
                        {!start.isPending && <PinIcon className="size-5 text-ember-600" />}
                        {start.isPending ? 'Starting...' : 'Start routine duty'}
                    </Button>
                )}
            </div>
            {start.error && (
                <div className="mt-3">
                    <Alert tone="error">{start.error.message}</Alert>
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
        </>
    );
}

/** The on duty strip. Renders nothing while off duty: the header has the Start button then. */
export function RoutineDutyCard() {
    const routine = useMyDutySession();
    const queryClient = useQueryClient();
    const [ending, setEnding] = useState(false);
    const end = useMutation({
        mutationFn: endRoutineDuty,
        onSuccess: async () => {
            setEnding(false);
            await queryClient.invalidateQueries({ queryKey: MY_DUTY_SESSION_KEY });
        },
    });

    if (!routine.allowed) return null;

    if (routine.isError && routine.data === undefined) {
        return (
            <div className="mt-5">
                <Alert tone="error">Routine duty did not load. It will try again shortly.</Alert>
            </div>
        );
    }

    const session = routine.data?.session ?? null;
    if (!session) return null;

    return (
        <section
            aria-labelledby={headingId}
            className="mt-5 rounded-card bg-ember-50 px-4 py-3 ring-1 ring-ember-200 ring-inset"
        >
            <div className="flex items-center gap-3">
                <span className="relative flex size-3 shrink-0" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-ember-400 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex size-3 rounded-full bg-ember-500" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 id={headingId} className="text-base font-semibold text-stone-900">
                        On routine duty
                    </h2>
                    <p className="text-sm text-stone-600 tabular-nums">
                        Since {clock.format(new Date(session.started_at))}. Ends by itself at{' '}
                        {clock.format(new Date(session.auto_end_at))}.
                    </p>
                </div>
                <Button
                    variant="secondary"
                    className="shrink-0 px-4! text-sm!"
                    onClick={() => {
                        end.reset();
                        setEnding(true);
                    }}
                >
                    End
                </Button>
            </div>
            <div className="mt-2 border-t border-ember-200 pt-2">
                <TrackingBanner target={{ kind: 'routine', id: session.id }} compact />
            </div>
            <EmergencySender target={{ kind: 'routine', id: session.id }} />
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
        </section>
    );
}
