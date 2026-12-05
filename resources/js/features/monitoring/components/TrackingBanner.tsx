// Shows whether location sharing works while on duty (S4.2). Logic only, styling comes later.
import { Alert } from '@/shared/ui/Alert';
import type { TrackTarget } from '../api';
import { useDutyTracker } from '../hooks/useDutyTracker';

// `compact` is one short line with a colored dot, for the routine duty strip.
export function TrackingBanner({
    target,
    compact = false,
}: {
    target: TrackTarget;
    compact?: boolean;
}) {
    const { state, pending, wakeLock } = useDutyTracker(target, true);
    const waiting =
        pending > 0 ? ` ${pending} point${pending === 1 ? '' : 's'} waiting to upload.` : '';

    if (compact) {
        const problem = state === 'gps_off' || state === 'offline';
        const text =
            state === 'gps_off'
                ? 'GPS is off. Turn on location.'
                : state === 'offline'
                  ? 'Offline. Your location uploads later.'
                  : wakeLock === 'active'
                    ? 'Sharing your location. Screen stays on.'
                    : 'Sharing your location. Keep this page open.';
        return (
            <p
                role="status"
                className={`flex items-start gap-2 text-sm text-pretty ${problem ? 'font-medium text-red-800' : 'text-stone-700'}`}
            >
                <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${problem ? 'bg-red-600' : 'bg-green-600'}`}
                    aria-hidden="true"
                />
                <span>
                    {text}
                    {waiting}
                </span>
            </p>
        );
    }

    if (state === 'gps_off') {
        return (
            <Alert tone="error">
                GPS is off or blocked. Turn on location so DRRMO can see you on duty.{waiting}
            </Alert>
        );
    }
    if (state === 'offline') {
        return (
            <Alert tone="error">
                You are offline. Your location is saved and will upload when you reconnect.{waiting}
            </Alert>
        );
    }
    return (
        <>
            <p className="text-sm text-pretty text-stone-700">Sharing your location.{waiting}</p>
            <p className="mt-1 text-sm text-pretty text-stone-600" data-testid="wake-lock">
                {wakeLock === 'active'
                    ? 'Screen stays on.'
                    : wakeLock === 'released'
                      ? 'Screen lock is paused. It comes back when you return to this page.'
                      : 'Screen may turn off (not supported or blocked). Keep this page open.'}
            </p>
        </>
    );
}
