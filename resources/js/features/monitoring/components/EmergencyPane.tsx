// The open emergency in the Reports inbox. It is drawn from the list row, so picking one loads
// nothing more. The place and the photo stay hidden until the reviewer asks for them, because the
// server audits both (emergency.location_viewed and emergency.photo_viewed).
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import {
    acknowledgeEmergency,
    emergencyPhotoUrl,
    emergencySource,
    getEmergency,
    resolveEmergency,
    type ReviewEmergency,
} from '../api';
import { StatusChip, TypeIcon, typeTone, type ChipKey } from './emergencyUi';
import { eyebrow, Fact, Timeline } from './inboxUi';
import { ago, ExternalIcon, PinIcon, typeName, useNow, when } from './reportsUi';

export function emergencyChip(e: ReviewEmergency): { kind: ChipKey; label: string } {
    if (e.status === 'resolved') return { kind: 'resolved', label: 'Resolved' };
    if (e.status === 'acknowledged') return { kind: 'acknowledged', label: 'Being handled' };
    return e.escalated
        ? { kind: 'escalated', label: 'Escalated' }
        : { kind: 'new', label: 'Not acknowledged' };
}

const LockIcon = ({ className }: { className?: string }) => (
    <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
    >
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
);

function PlaceAndPhoto({ e }: { e: ReviewEmergency }) {
    const now = useNow();
    const [shown, setShown] = useState(false);
    const detail = useQuery({
        queryKey: ['emergency', e.id],
        queryFn: () => getEmergency(e.id),
        enabled: shown,
        staleTime: 0,
        gcTime: 0,
    });

    if (!e.has_location && !e.has_photo)
        return (
            <p className="text-sm text-stone-600">No place or photo came with this emergency.</p>
        );

    const both = e.has_location && e.has_photo;
    const what = both ? 'place and photo' : e.has_location ? 'place' : 'photo';
    const them = both ? 'them' : 'it';

    if (!shown)
        return (
            <div className="flex flex-col gap-3 rounded-control bg-stone-50 p-4 ring-1 ring-stone-200 sm:flex-row sm:items-center">
                <LockIcon className="size-5 shrink-0 text-stone-500 max-sm:hidden" />
                <p className="min-w-0 flex-1 text-sm text-pretty text-stone-700">
                    The {what} {both ? 'stay' : 'stays'} hidden until you open {them}. Opening{' '}
                    {them} is saved in the audit log.
                </p>
                <Button
                    variant="secondary"
                    size="md"
                    className="max-sm:min-h-12 sm:shrink-0"
                    onClick={() => setShown(true)}
                >
                    Show {what}
                </Button>
            </div>
        );

    if (detail.isPending)
        return (
            <div aria-hidden="true" className="h-24 animate-pulse rounded-control bg-stone-100" />
        );
    if (detail.isError) return <Alert tone="error">The {what} did not load. Try again.</Alert>;

    const loc = detail.data.location;
    return (
        <div className="space-y-4">
            {e.has_location && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control px-4 py-3 ring-1 ring-stone-200">
                    <p className="flex min-w-0 items-start gap-2 text-sm text-stone-700">
                        <PinIcon className="mt-0.5 size-4 shrink-0 text-stone-500" />
                        {loc ? (
                            <span>
                                Their last ping,{' '}
                                <span className="tabular-nums">
                                    {loc.captured_at ? when(loc.captured_at, now) : 'time unknown'}
                                </span>
                                {loc.accuracy_m ? `, within ${loc.accuracy_m} m` : ''}
                            </span>
                        ) : (
                            <span>No location was available for this emergency.</span>
                        )}
                    </p>
                    {loc && (
                        <a
                            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-maroon-700 underline-offset-2 hover:underline"
                            href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=18/${loc.lat}/${loc.lng}`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Open the map
                            <ExternalIcon className="size-4" />
                            <span className="sr-only"> (opens a new tab)</span>
                        </a>
                    )}
                </div>
            )}
            {e.has_photo && (
                <img
                    src={emergencyPhotoUrl(e.id)}
                    alt="Photo sent with the emergency"
                    className="max-h-80 max-w-full rounded-control object-contain ring-1 ring-stone-200"
                />
            )}
        </div>
    );
}

export function EmergencyPane({
    e,
    onChanged,
}: {
    e: ReviewEmergency;
    onChanged: () => Promise<unknown> | void;
}) {
    const now = useNow();
    const [resolving, setResolving] = useState(false);
    const [note, setNote] = useState('');
    const ack = useMutation({ mutationFn: () => acknowledgeEmergency(e.id), onSuccess: onChanged });
    const resolve = useMutation({
        mutationFn: () => resolveEmergency(e.id, note.trim()),
        onSuccess: onChanged,
    });
    const chip = emergencyChip(e);
    const waiting = e.status === 'sent';
    const open = e.status !== 'resolved';
    const source = emergencySource({ routine: e.routine, event: e.event.title });

    return (
        <article aria-labelledby={`em-${e.id}`}>
            <header className="flex items-start gap-3.5">
                <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-control ring-1 ${typeTone(waiting)}`}
                >
                    <TypeIcon type={e.type} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h2
                            id={`em-${e.id}`}
                            className="text-xl font-semibold tracking-tight text-stone-900"
                        >
                            {typeName(e.type)} emergency
                        </h2>
                        <StatusChip kind={chip.kind} label={chip.label} />
                    </div>
                    <p className="mt-0.5 text-sm text-stone-600 tabular-nums">
                        Sent by {e.reporter ?? 'someone'} · {when(e.sent_at, now)},{' '}
                        {ago(e.sent_at, now).toLowerCase()}
                    </p>
                </div>
            </header>

            {open && (
                <div className="mt-5 flex flex-wrap gap-2">
                    {waiting && (
                        <Button
                            size="md"
                            className="max-sm:min-h-12 max-sm:flex-1"
                            loading={ack.isPending}
                            onClick={() => ack.mutate()}
                        >
                            {ack.isPending ? 'Acknowledging...' : 'Acknowledge'}
                        </Button>
                    )}
                    {!resolving && (
                        <Button
                            variant={waiting ? 'secondary' : 'primary'}
                            size="md"
                            className="max-sm:min-h-12 max-sm:flex-1"
                            onClick={() => setResolving(true)}
                        >
                            Mark resolved
                        </Button>
                    )}
                </div>
            )}
            {ack.isError && (
                <div className="mt-3">
                    <Alert tone="error">{ack.error.message}</Alert>
                </div>
            )}

            {open && resolving && (
                <form
                    className="mt-4 rounded-control bg-stone-50 p-4 ring-1 ring-stone-200"
                    onSubmit={(ev) => {
                        ev.preventDefault();
                        if (!resolve.isPending) resolve.mutate();
                    }}
                >
                    <label
                        htmlFor={`resolve-${e.id}`}
                        className="block text-sm font-medium text-stone-800"
                    >
                        Resolution note{' '}
                        <span className="font-normal text-stone-500">(optional)</span>
                    </label>
                    <textarea
                        id={`resolve-${e.id}`}
                        value={note}
                        onChange={(ev) => setNote(ev.target.value)}
                        maxLength={500}
                        rows={2}
                        placeholder="For example: Taken to the clinic."
                        className="mt-1.5 block w-full rounded-control border border-stone-300 bg-white px-3.5 py-3 text-base text-stone-900 transition-colors hover:border-stone-400 focus:border-maroon-700 focus:ring-3 focus:ring-maroon-700/15 focus:outline-none"
                    />
                    {resolve.isError && (
                        <div className="mt-3">
                            <Alert tone="error">{resolve.error.message}</Alert>
                        </div>
                    )}
                    <div className="mt-3 flex gap-2">
                        <Button
                            type="submit"
                            size="md"
                            className="max-sm:min-h-12 max-sm:flex-1"
                            loading={resolve.isPending}
                        >
                            {resolve.isPending ? 'Saving...' : 'Save as resolved'}
                        </Button>
                        <Button
                            variant="secondary"
                            size="md"
                            className="max-sm:min-h-12 max-sm:flex-1"
                            onClick={() => setResolving(false)}
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            )}

            <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 border-y border-stone-100 py-5 sm:grid-cols-2">
                <Fact label="Reported by">{e.reporter ?? 'Unknown'}</Fact>
                <Fact label={e.routine ? 'Duty' : 'Event'}>{source}</Fact>
                <Fact label="Sent">
                    <span className="tabular-nums">{when(e.sent_at, now)}</span>
                </Fact>
                {waiting ? (
                    <Fact label="Waiting">
                        <span className="font-semibold text-red-800 tabular-nums">
                            {ago(e.sent_at, now).replace(' ago', '')}, nobody yet
                        </span>
                    </Fact>
                ) : e.status === 'acknowledged' ? (
                    <Fact label="Taken on by">
                        {e.acknowledged_by ?? 'Someone'}
                        {e.acknowledged_at && (
                            <span className="text-stone-500 tabular-nums">
                                , {when(e.acknowledged_at, now)}
                            </span>
                        )}
                    </Fact>
                ) : (
                    <Fact label="Resolved by">
                        {e.resolved_by ?? 'Someone'}
                        {e.resolved_at && (
                            <span className="text-stone-500 tabular-nums">
                                , {when(e.resolved_at, now)}
                            </span>
                        )}
                    </Fact>
                )}
            </dl>

            <section aria-label="What they said" className="mt-5">
                <h3 className={eyebrow}>What they said</h3>
                {e.note ? (
                    <p className="mt-1.5 text-base text-pretty whitespace-pre-wrap text-stone-900">
                        {e.note}
                    </p>
                ) : (
                    <p className="mt-1.5 text-sm text-stone-500">No note was sent.</p>
                )}
            </section>

            <section aria-label="Place and photo" className="mt-5">
                <PlaceAndPhoto e={e} />
            </section>

            <section aria-label="History" className="mt-6">
                <h3 className={eyebrow}>History</h3>
                <div className="mt-2.5">
                    <Timeline e={e} />
                </div>
                {e.resolution_note && (
                    <p className="mt-3 rounded-control bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200">
                        <span className="font-semibold text-stone-900">Resolution note:</span>{' '}
                        {e.resolution_note}
                    </p>
                )}
            </section>
        </article>
    );
}
