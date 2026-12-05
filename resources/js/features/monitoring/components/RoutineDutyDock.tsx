// Routine duty on the Duties tab: on duty without an event, for example a daily gate round.
// Only for roles with `duty.routine`. It lives in a slim dock that floats above the tab bar, so it
// never pushes event duties out of view (DESIGN_SYSTEM.md section 7, Duty dock).
// - Off duty: "Off duty" and a Start button. Hidden while on event duty (one duty at a time).
// - On duty: a green live dot (amber when GPS is off or offline), how long, the sharing state,
//   SOS (opens the emergency form in a sheet) and End (with a confirm). Red is kept for SOS only.
// People move around on routine duty, so there is no post to pick.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useMe } from '@/app/auth';
import { listMyAssignments } from '@/features/events/api';
import { PinIcon } from '@/features/events/components/icons';
import { agreeToLocationConsent } from '@/features/records/api';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ME_LIVE } from '@/shared/api/live';
import { endRoutineDuty, startRoutineDuty, type DutySession } from '../api';
import { useDutyTracker } from '../hooks/useDutyTracker';
import { MY_DUTY_SESSION_KEY, useMyDutySession } from '../hooks/useMyDutySession';
import { EmergencySender } from './EmergencySender';
import { LocationConsentPoints } from './LocationConsentPoints';

const dockPlace =
    'fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-xl rounded-card bg-white ring-1 ring-stone-200 shadow-raised md:inset-x-auto md:right-10 md:bottom-8 md:w-[26rem]';

/** True while the dock shows, so the page can leave room for it at the bottom. */
export function useRoutineDockShown(): boolean {
    const routine = useMyDutySession();
    const duties = useQuery({
        queryKey: ['my-assignments'],
        queryFn: listMyAssignments,
        enabled: routine.allowed,
        ...ME_LIVE,
    });
    if (!routine.allowed || !routine.isSuccess) return false;
    if (routine.data.session) return true;
    return !(duties.data ?? []).some((d) => d.status === 'on_duty');
}

function elapsed(fromIso: string, now: number) {
    const minutes = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60_000));
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function useMinuteClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
}

// A bottom sheet on phones, centered on desktop, holding the emergency form.
function EmergencySheet({ session, onClose }: { session: DutySession; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);
    return (
        <dialog
            ref={ref}
            aria-label="Report an emergency"
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            className="animate-dialog-in m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-sheet bg-white p-0 text-stone-700 shadow-raised outline-none backdrop:animate-backdrop-in backdrop:bg-stone-950/40 sm:m-auto sm:max-w-md sm:rounded-card"
        >
            <div
                className="mx-auto mt-2 h-1 w-9 rounded-full bg-stone-300 sm:hidden"
                aria-hidden="true"
            />
            <header className="flex items-start gap-3 border-b border-stone-200 px-4 pt-3 pb-3.5 sm:pt-4">
                <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-snug font-semibold text-stone-900">
                        Report an emergency
                    </h2>
                    <p className="mt-0.5 text-sm text-pretty text-stone-500">
                        DRRMO is alerted right away. Your last location goes with it.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cancel"
                    className="-mt-1 -mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-stone-500 hover:bg-stone-100 hover:text-stone-800 focus-visible:outline-2 focus-visible:outline-maroon-600"
                >
                    <svg viewBox="0 0 20 20" className="size-5" fill="none" aria-hidden="true">
                        <path
                            d="M5 5l10 10M15 5L5 15"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>
            </header>
            <div className="px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <EmergencySender
                    target={{ kind: 'routine', id: session.id }}
                    showList={false}
                    variant="sheet"
                    onClose={onClose}
                />
            </div>
        </dialog>
    );
}

function OnDuty({ session }: { session: DutySession }) {
    const queryClient = useQueryClient();
    const now = useMinuteClock();
    const tracker = useDutyTracker({ kind: 'routine', id: session.id }, true);
    const [ending, setEnding] = useState(false);
    const [sos, setSos] = useState(false);
    const end = useMutation({
        mutationFn: endRoutineDuty,
        onSuccess: async () => {
            setEnding(false);
            await queryClient.invalidateQueries({ queryKey: MY_DUTY_SESSION_KEY });
        },
    });
    const problem = tracker.state === 'gps_off' || tracker.state === 'offline';
    // Short enough for a 360 px phone. The Reports tab and the map explain more.
    const sharing =
        tracker.state === 'gps_off'
            ? 'GPS is off'
            : tracker.state === 'offline'
              ? 'Offline, saving points'
              : 'Sharing location';

    return (
        <section
            aria-labelledby="routine-duty-heading"
            className={`${dockPlace} flex items-center gap-3 py-2 pr-2 pl-4`}
        >
            <span className="relative flex size-2 shrink-0" aria-hidden="true">
                {!problem && (
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-60 motion-reduce:hidden" />
                )}
                <span
                    className={`relative inline-flex size-2 rounded-full ${problem ? 'bg-amber-500' : 'bg-green-600'}`}
                />
            </span>
            <div className="min-w-0 flex-1">
                <h2
                    id="routine-duty-heading"
                    className="text-sm leading-tight font-semibold text-stone-900"
                >
                    On routine duty
                </h2>
                <p
                    role="status"
                    className={`mt-0.5 truncate text-[0.8125rem] ${problem ? 'font-medium text-amber-800' : 'text-stone-500'}`}
                >
                    <span className="tabular-nums">{elapsed(session.started_at, now)}</span>
                    {' · '}
                    {sharing}
                </p>
            </div>
            <button
                type="button"
                onClick={() => setSos(true)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-control bg-red-700 px-3.5 text-sm font-semibold tracking-wide text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 active:bg-red-900"
            >
                SOS<span className="sr-only">, report an emergency</span>
            </button>
            <button
                type="button"
                onClick={() => {
                    end.reset();
                    setEnding(true);
                }}
                className="inline-flex min-h-11 shrink-0 items-center rounded-control px-3.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 ring-inset hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maroon-600 active:bg-stone-100"
            >
                End<span className="sr-only"> routine duty</span>
            </button>
            {sos && <EmergencySheet session={session} onClose={() => setSos(false)} />}
            <ConfirmDialog
                open={ending}
                title="End routine duty?"
                description={`Your phone stops sharing your location. You were on duty since ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(session.started_at))}.`}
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

export function RoutineDutyDock() {
    const routine = useMyDutySession();
    const queryClient = useQueryClient();
    const me = useMe().data;
    const shown = useRoutineDockShown();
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

    if (!shown || !routine.data) return null;
    if (routine.data.session) return <OnDuty session={routine.data.session} />;

    const onStart = () => {
        start.reset();
        if (me && !me.consent.location_tracking) setAsking(true);
        else start.mutate();
    };

    return (
        <section aria-labelledby="routine-duty-heading" className={`${dockPlace} py-2 pr-2 pl-4`}>
            <div className="flex items-center gap-3">
                <span className="size-2 shrink-0 rounded-full bg-stone-300" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                    <h2
                        id="routine-duty-heading"
                        className="text-sm leading-tight font-semibold text-stone-900"
                    >
                        Routine duty
                    </h2>
                    <p className="mt-0.5 truncate text-[0.8125rem] text-stone-500">
                        Off duty. Location not shared.
                    </p>
                </div>
                <Button
                    variant="duty"
                    className="min-h-11! shrink-0 px-4! text-sm!"
                    loading={start.isPending}
                    onClick={onStart}
                >
                    {!start.isPending && <PinIcon className="size-4" />}
                    {start.isPending ? 'Starting...' : 'Start'}
                    <span className="sr-only"> routine duty</span>
                </Button>
            </div>
            {start.error && (
                <div className="mt-2.5">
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
        </section>
    );
}
