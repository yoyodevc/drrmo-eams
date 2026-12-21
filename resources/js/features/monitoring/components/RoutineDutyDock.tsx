// Routine duty on the Duties tab: on duty without an event, for example a daily gate round.
// Only for roles with `duty.routine`. It lives in a slim dock that floats above the tab bar, so it
// never pushes event duties out of view (DESIGN_SYSTEM.md section 7, Duty dock).
// It is a dark capsule, like a phone's live activity, so it reads apart from the white cards.
// - Off duty: "Routine duty" and a white Start button. Hidden while on event duty.
// - On duty: a green live dot (amber when GPS is off or offline), the sharing state, a running
//   timer, SOS (opens the emergency form in a sheet) and End (with a confirm).
// People move around on routine duty, so there is no post to pick.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useMe } from '@/app/auth';
import { listMyAssignments } from '@/features/events/api';
import { agreeToLocationConsent } from '@/features/records/api';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ME_LIVE } from '@/shared/api/live';
import { endRoutineDuty, startRoutineDuty, type DutySession } from '../api';
import { useDutyTracker } from '../hooks/useDutyTracker';
import { MY_DUTY_SESSION_KEY, useMyDutySession } from '../hooks/useMyDutySession';
import { EmergencySender } from './EmergencySender';
import { LocationConsentPoints } from './LocationConsentPoints';
import { TypeIcon } from './emergencyUi';

const dockPlace =
    'on-dark fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-xl items-center gap-3 rounded-[1.375rem] bg-stone-900 py-2 pr-2 pl-4 text-white shadow-[0_12px_32px_-12px_rgb(0_0_0/0.5)] md:inset-x-auto md:right-10 md:bottom-8 md:w-[26rem]';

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

// A running timer, 0:42 or 1:12:08, like a stopwatch.
function elapsed(fromIso: string, now: number) {
    const total = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

// Spoken form for screen readers, which should not hear every second tick.
function elapsedWords(fromIso: string, now: number) {
    const minutes = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60_000));
    const h = Math.floor(minutes / 60);
    return h > 0 ? `${h} hours ${minutes % 60} minutes` : `${minutes} minutes`;
}

function useSecondClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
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
            <header className="flex items-start gap-3 px-4 pt-3 sm:pt-5">
                <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-control bg-red-100 text-red-700"
                    aria-hidden="true"
                >
                    <TypeIcon type="other" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-snug font-semibold tracking-[-0.015em] text-stone-900">
                        Report an emergency
                    </h2>
                    <p className="mt-0.5 text-sm text-pretty text-stone-500">
                        DRRMO is alerted right away with your location.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cancel"
                    className="-mt-1 -mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-800"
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
            <div className="px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
    const now = useSecondClock();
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
              ? 'Offline, saving'
              : 'Sharing location';

    return (
        <section aria-labelledby="routine-duty-heading" className={dockPlace}>
            <span
                className={`size-2 shrink-0 rounded-full ${problem ? 'bg-amber-400 shadow-[0_0_0_4px_rgb(251_191_36/0.2)]' : 'bg-green-500 shadow-[0_0_0_4px_rgb(34_197_94/0.2)]'}`}
                aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
                <h2
                    id="routine-duty-heading"
                    className={`truncate text-[0.8125rem] leading-tight font-medium ${problem ? 'text-amber-300' : 'text-stone-400'}`}
                >
                    Routine duty<span aria-hidden="true"> · </span>
                    <span className="sr-only">, </span>
                    <span role="status">{sharing}</span>
                </h2>
                <p className="mt-0.5 text-lg leading-tight font-semibold tracking-[-0.01em] tabular-nums">
                    <span aria-hidden="true">{elapsed(session.started_at, now)}</span>
                    <span className="sr-only">
                        On duty for {elapsedWords(session.started_at, now)}
                    </span>
                </p>
            </div>
            <button
                type="button"
                onClick={() => setSos(true)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-red-600 px-4 text-[0.8125rem] font-bold tracking-[0.04em] text-white hover:bg-red-700 active:bg-red-800"
            >
                SOS<span className="sr-only">, report an emergency</span>
            </button>
            <button
                type="button"
                onClick={() => {
                    end.reset();
                    setEnding(true);
                }}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-white/12 px-4 text-[0.8125rem] font-semibold text-white hover:bg-white/20 active:bg-white/25"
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

// activeOnly: show the dock only while on duty (used on other tabs, where Start does not belong).
export function RoutineDutyDock({ activeOnly = false }: { activeOnly?: boolean }) {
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
    if (activeOnly) return null;

    const onStart = () => {
        start.reset();
        if (me && !me.consent.location_tracking) setAsking(true);
        else start.mutate();
    };

    return (
        <section
            aria-labelledby="routine-duty-heading"
            className={`${dockPlace} ${start.error ? 'flex-wrap' : ''}`}
        >
            <span className="size-2 shrink-0 rounded-full bg-stone-500" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <h2
                    id="routine-duty-heading"
                    className="text-[0.9375rem] leading-tight font-semibold"
                >
                    Routine duty
                </h2>
                <p className="mt-0.5 truncate text-[0.8125rem] text-stone-400">
                    Off. Location not shared.
                </p>
            </div>
            <button
                type="button"
                disabled={start.isPending}
                onClick={onStart}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-white px-5 text-sm font-semibold text-stone-900 hover:bg-stone-100 active:bg-stone-200 disabled:cursor-progress disabled:opacity-80"
            >
                {start.isPending ? 'Starting...' : 'Start'}
                <span className="sr-only"> routine duty</span>
            </button>
            {start.error && (
                <p role="alert" className="w-full pb-1 text-sm text-red-300">
                    {start.error.message}
                </p>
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
