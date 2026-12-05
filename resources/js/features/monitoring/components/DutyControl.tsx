// Start and end duty buttons on a duty card (S4.1). Start opens 15 minutes before the shift.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useMe } from '@/app/auth';
import type { MyAssignment } from '@/features/events/api';
import { agreeToLocationConsent } from '@/features/records/api';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { endDuty, startDuty } from '../api';
import { MY_DUTY_SESSION_KEY, useMyDutySession } from '../hooks/useMyDutySession';
import { EmergencySender } from './EmergencySender';
import { LocationConsentPoints } from './LocationConsentPoints';
import { TrackingBanner } from './TrackingBanner';

const EARLY_MINUTES = 15;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function DutyControl({ duty }: { duty: MyAssignment }) {
    const queryClient = useQueryClient();
    // Starting event duty ends routine duty on the server, so both lists refresh.
    const done = () =>
        Promise.all([
            queryClient.invalidateQueries({ queryKey: ['my-assignments'] }),
            queryClient.invalidateQueries({ queryKey: MY_DUTY_SESSION_KEY }),
        ]);
    const onRoutine = useMyDutySession().data?.session != null;
    const start = useMutation({ mutationFn: () => startDuty(duty.id), onSuccess: done });
    const end = useMutation({ mutationFn: () => endDuty(duty.id), onSuccess: done });
    const me = useMe().data;
    const [asking, setAsking] = useState(false);
    // Agree writes the location consent, refreshes /api/me, then carries on with Start duty.
    const agree = useMutation({
        mutationFn: async () => {
            await agreeToLocationConsent();
            await queryClient.invalidateQueries({ queryKey: ['me'] });
            await startDuty(duty.id);
        },
        onSuccess: () => {
            setAsking(false);
            done();
        },
    });
    const onStart = () => (me && !me.consent.location_tracking ? setAsking(true) : start.mutate());

    const [now] = useState(() => Date.now());
    const opensAt = new Date(duty.starts_at).getTime() - EARLY_MINUTES * 60_000;
    const endsAt = new Date(duty.ends_at).getTime();
    const failed = start.error ?? end.error ?? agree.error;

    if (duty.status === 'on_duty') {
        return (
            <div className="rounded-b-card border-t border-ember-200 bg-ember-50 px-4 py-3">
                <p className="text-sm text-pretty text-stone-700">
                    You are on duty
                    {duty.duty_started_at
                        ? ` since ${clock.format(new Date(duty.duty_started_at))}`
                        : ''}
                    .
                </p>
                <div className="mt-2">
                    <TrackingBanner target={{ kind: 'event', id: duty.id }} />
                </div>
                <EmergencySender target={{ kind: 'event', id: duty.id }} />
                {failed && (
                    <div className="mt-3">
                        <Alert tone="error">{failed.message}</Alert>
                    </div>
                )}
                <Button
                    block
                    variant="secondary"
                    className="mt-3"
                    loading={end.isPending}
                    onClick={() => end.mutate()}
                >
                    {end.isPending ? 'Ending...' : 'End duty'}
                </Button>
            </div>
        );
    }

    if (duty.status !== 'assigned' && duty.status !== 'acknowledged') return null;
    if (now >= endsAt) return null;

    const open = now >= opensAt;
    return (
        <div className="rounded-b-card border-t border-stone-100 px-4 py-3">
            {!open && (
                <p className="text-sm text-pretty text-stone-600">
                    You can start duty from {clock.format(new Date(opensAt))}.
                </p>
            )}
            {open && onRoutine && (
                <p className="text-sm text-pretty text-stone-600">This ends your routine duty.</p>
            )}
            {failed && (
                <div className="mt-3">
                    <Alert tone="error">{failed.message}</Alert>
                </div>
            )}
            <Button
                block
                variant="duty"
                className={open && !onRoutine ? '' : 'mt-3'}
                disabled={!open}
                loading={start.isPending}
                onClick={onStart}
            >
                {start.isPending ? 'Starting...' : 'Start duty'}
            </Button>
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
    );
}
