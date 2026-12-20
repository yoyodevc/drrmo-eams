// The open site report in the Reports inbox, and the "On time by event" summary that fills the
// detail side of the Site reports view while nothing is open.
import { Avatar } from '@/features/personnel/components/ui';
import { reportPhotoUrl, type Attention, type ReportStatus } from '../api';
import { eyebrow, Fact } from './inboxUi';
import { ago, ChevronIcon, nameParts, ReportChip, useNow, when } from './reportsUi';

// One shape for a row of the report feed and a late report from the needs attention list.
export type PaneReport = {
    id: string;
    status: ReportStatus;
    due_at: string;
    submitted_at: string | null;
    summary: string | null;
    has_photo: boolean;
    author: string | null;
    event: string | null;
    event_id: string | null;
    location: string | null;
};

export function SiteReportPane({
    r,
    onEvent,
}: {
    r: PaneReport;
    onEvent: (eventId: string) => void;
}) {
    const now = useNow();
    const [first, last] = nameParts(r.author);
    const sent = r.submitted_at !== null;

    return (
        <article aria-labelledby={`rep-${r.id}`}>
            <header className="flex items-start gap-3.5">
                <Avatar first={first} last={last} />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h2
                            id={`rep-${r.id}`}
                            className="text-xl font-semibold tracking-tight text-stone-900"
                        >
                            {r.author ?? 'Unknown'}
                        </h2>
                        <ReportChip status={r.status} />
                    </div>
                    <p className="mt-0.5 text-sm text-stone-600">
                        Site report · {r.event ?? 'Event'}
                        {r.location && ` · ${r.location}`}
                    </p>
                </div>
            </header>

            <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 border-y border-stone-100 py-5 sm:grid-cols-2">
                <Fact label="Event">{r.event ?? 'Event'}</Fact>
                <Fact label="Place">{r.location ?? 'Not set'}</Fact>
                <Fact label="Due">
                    <span className="tabular-nums">{when(r.due_at, now)}</span>
                </Fact>
                <Fact label="Sent">
                    {sent && r.submitted_at ? (
                        <span className="tabular-nums">{when(r.submitted_at, now)}</span>
                    ) : r.status === 'missed' ? (
                        <span className="font-semibold text-red-800">Never sent</span>
                    ) : (
                        <span className="font-semibold text-ember-700 tabular-nums">
                            Not yet, due {ago(r.due_at, now).toLowerCase()}
                        </span>
                    )}
                </Fact>
            </dl>

            <section aria-label="Report" className="mt-5">
                <h3 className={eyebrow}>Report</h3>
                {r.summary ? (
                    <p className="mt-1.5 text-base text-pretty whitespace-pre-wrap text-stone-900">
                        {r.summary}
                    </p>
                ) : (
                    <p className="mt-1.5 text-sm text-stone-600">
                        {r.status === 'overdue'
                            ? 'Not sent yet. They can still send it.'
                            : 'No report was sent for this slot.'}
                    </p>
                )}
                {r.has_photo && (
                    <img
                        src={reportPhotoUrl(r.id)}
                        alt={`Photo from ${r.author ?? 'the reporter'}`}
                        className="mt-4 max-h-80 max-w-full rounded-control object-contain ring-1 ring-stone-200"
                    />
                )}
            </section>

            {r.event_id && (
                <button
                    type="button"
                    onClick={() => onEvent(r.event_id ?? '')}
                    className="mt-6 inline-flex min-h-10 items-center gap-1 rounded-sm text-sm font-semibold text-maroon-700 underline-offset-2 hover:underline max-sm:min-h-12"
                >
                    All site reports for this event
                    <ChevronIcon className="size-4" />
                </button>
            )}
        </article>
    );
}

const parts = [
    { key: 'on_time', label: 'on time', bar: 'bg-green-600' },
    { key: 'late', label: 'late', bar: 'bg-amber-400' },
    { key: 'overdue', label: 'overdue', bar: 'bg-ember-500' },
    { key: 'missed', label: 'missed', bar: 'bg-red-700' },
] as const;

// How the due reports of each event split up. The numbers sit under each bar, so the bar is never
// the only way to read them. Picking an event filters the list to it.
export function EventHealth({
    events,
    onEvent,
}: {
    events: Attention['events'];
    onEvent: (eventId: string) => void;
}) {
    return (
        <section aria-labelledby="by-event">
            <h2 id="by-event" className="text-lg font-semibold text-stone-900">
                On time by event
            </h2>
            <p className="mt-0.5 text-sm text-stone-600">Share of due reports sent on time.</p>
            {events.length === 0 ? (
                <p className="mt-6 text-sm text-stone-600">No site reports have fallen due yet.</p>
            ) : (
                <ul className="mt-4 divide-y divide-stone-100">
                    {events.map((ev, index) => {
                        const due = ev.on_time + ev.late + ev.overdue + ev.missed;
                        const share = due > 0 ? Math.round((ev.on_time / due) * 100) : null;
                        return (
                            <li key={ev.event_id}>
                                <button
                                    type="button"
                                    onClick={() => onEvent(ev.event_id)}
                                    className="group block w-full py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maroon-600"
                                >
                                    <span className="flex items-baseline justify-between gap-3">
                                        <span className="truncate font-semibold text-stone-900 group-hover:text-maroon-700">
                                            {ev.event ?? 'Event'}
                                        </span>
                                        <span className="shrink-0 text-sm font-semibold text-stone-900 tabular-nums">
                                            {share === null ? 'None due' : `${share}%`}
                                        </span>
                                    </span>
                                    {due > 0 && (
                                        <span
                                            aria-hidden="true"
                                            className="mt-2 block h-2 overflow-hidden rounded-full bg-stone-100"
                                        >
                                            <span
                                                className="grow-x flex h-full gap-0.5"
                                                style={{
                                                    animationDelay: `${150 + Math.min(index, 14) * 60}ms`,
                                                }}
                                            >
                                                {parts.map(
                                                    (p) =>
                                                        ev[p.key] > 0 && (
                                                            <span
                                                                key={p.key}
                                                                className={`h-full ${p.bar}`}
                                                                style={{
                                                                    width: `${(ev[p.key] / due) * 100}%`,
                                                                }}
                                                            />
                                                        ),
                                                )}
                                            </span>
                                        </span>
                                    )}
                                    <span className="mt-1.5 block text-xs text-stone-600 tabular-nums">
                                        {parts
                                            .filter((p) => ev[p.key] > 0)
                                            .map((p) => `${ev[p.key]} ${p.label}`)
                                            .join(' · ') || 'No reports due yet'}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
