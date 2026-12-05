// "Daily duty" on the Duties tab: routine duty without an event, for example a daily gate post.
// Only for roles with `duty.routine`. While on it, the phone shares its location like on event
// duty and the person can send an emergency. One duty at a time: it cannot start during event duty.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useMe } from '@/app/auth';
import { listMyAssignments } from '@/features/events/api';
import { SelectField } from '@/features/events/components/SelectField';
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
    const [postId, setPostId] = useState('');
    const [asking, setAsking] = useState(false);
    const [ending, setEnding] = useState(false);

    const refresh = () => queryClient.invalidateQueries({ queryKey: MY_DUTY_SESSION_KEY });
    const start = useMutation({
        mutationFn: () => startRoutineDuty(postId || null),
        onSuccess: refresh,
    });
    // Agree writes the location consent, refreshes /api/me, then carries on with Start duty.
    const agree = useMutation({
        mutationFn: async () => {
            await agreeToLocationConsent();
            await queryClient.invalidateQueries({ queryKey: ['me'] });
            await startRoutineDuty(postId || null);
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

    const headingId = 'routine-duty-heading';
    const session = routine.data?.session ?? null;
    const onEvent = (duties.data ?? []).find((d) => d.status === 'on_duty') ?? null;
    const failed = start.error ?? agree.error;
    const onStart = () => (me && !me.consent.location_tracking ? setAsking(true) : start.mutate());

    return (
        <section
            aria-labelledby={headingId}
            className={`mt-6 rounded-card bg-white ${session ? 'ring-2 ring-ember-500' : 'ring-1 ring-stone-200'}`}
        >
            <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-[0.14em] text-stone-500 uppercase">
                        Daily duty
                    </p>
                    <h2
                        id={headingId}
                        className="mt-0.5 text-lg leading-snug font-semibold text-balance text-stone-900"
                    >
                        Routine duty
                    </h2>
                    <p className="mt-0.5 text-sm text-pretty text-stone-600">
                        For your regular post on days without an event.
                    </p>
                </div>
                {session && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ember-50 px-2.5 py-1 text-xs font-semibold text-ember-700 ring-1 ring-ember-200 ring-inset">
                        <span className="size-1.5 rounded-full bg-ember-500" aria-hidden="true" />
                        On duty
                    </span>
                )}
            </div>

            {routine.isPending && (
                <div className="border-t border-stone-100 px-4 py-3" aria-busy="true">
                    <div className="h-12 animate-pulse rounded-control bg-stone-200" />
                </div>
            )}

            {routine.isError && routine.data === undefined && (
                <div className="border-t border-stone-100 px-4 py-3">
                    <Alert tone="error">
                        Routine duty did not load. It will try again shortly.
                    </Alert>
                </div>
            )}

            {session && (
                <div className="rounded-b-card border-t border-ember-200 bg-ember-50 px-4 py-3">
                    <p className="text-sm text-pretty text-stone-700">
                        On routine duty since {clock.format(new Date(session.started_at))}
                        {session.post ? ` at ${session.post.name}` : ''}.
                    </p>
                    <div className="mt-2">
                        <TrackingBanner target={{ kind: 'routine', id: session.id }} />
                    </div>
                    <p className="mt-1 text-sm text-pretty text-stone-600">
                        If you forget to end it, it ends by itself at{' '}
                        {clock.format(new Date(session.auto_end_at))}.
                    </p>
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
                        End duty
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
            )}

            {routine.isSuccess && !session && (
                <div className="border-t border-stone-100 px-4 py-3">
                    {onEvent ? (
                        <p className="text-sm text-pretty text-stone-600">
                            You are on duty for {onEvent.event.title}. Routine duty can start after
                            you end it.
                        </p>
                    ) : (
                        <>
                            <p className="text-sm text-pretty text-stone-600">
                                Not on duty. Your location is shared only after you tap Start duty.
                            </p>
                            {routine.data.posts.length > 0 && (
                                <SelectField
                                    label="Where are you posted?"
                                    placeholder="No post"
                                    className="mt-3"
                                    value={postId}
                                    onChange={(e) => setPostId(e.target.value)}
                                >
                                    {routine.data.posts.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </SelectField>
                            )}
                            {failed && (
                                <div className="mt-3">
                                    <Alert tone="error">{failed.message}</Alert>
                                </div>
                            )}
                            <Button
                                block
                                variant="duty"
                                className="mt-3"
                                loading={start.isPending}
                                onClick={onStart}
                            >
                                {start.isPending ? 'Starting...' : 'Start duty'}
                            </Button>
                        </>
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
                </div>
            )}
        </section>
    );
}
