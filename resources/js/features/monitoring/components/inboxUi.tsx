// Shared pieces for the Reports inbox: one list row, a list section heading, label and value facts,
// and the emergency history. The row is a real button, so the list works with a keyboard.
import type { ReactNode } from 'react';
import type { ReviewEmergency } from '../api';
import { stamp } from './reportsUi';

export const eyebrow = 'text-xs font-semibold tracking-[0.08em] text-stone-500 uppercase';

export function SectionHead({ id, children }: { id: string; children: ReactNode }) {
    return (
        <h2
            id={id}
            className="border-b border-stone-200 bg-stone-50 px-4 py-2 text-xs font-semibold tracking-[0.12em] text-stone-500 uppercase md:px-5"
        >
            {children}
        </h2>
    );
}

export function InboxRow({
    selected,
    onSelect,
    lead,
    title,
    chip,
    sub,
    time,
    urgent = false,
}: {
    selected: boolean;
    onSelect: () => void;
    lead: ReactNode;
    title: string;
    chip: ReactNode;
    sub: string;
    time: string;
    urgent?: boolean;
}) {
    return (
        <li>
            <button
                type="button"
                aria-current={selected || undefined}
                onClick={onSelect}
                className={`flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-maroon-600 md:px-5 ${selected ? 'bg-maroon-50' : 'hover:bg-stone-50 active:bg-stone-100'}`}
            >
                {lead}
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-stone-900">{title}</span>
                        {chip}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-stone-600">{sub}</span>
                </span>
                <span
                    className={`shrink-0 self-start pt-0.5 text-sm whitespace-nowrap tabular-nums ${urgent ? 'font-semibold text-red-800' : 'text-stone-500'}`}
                >
                    {time}
                </span>
            </button>
        </li>
    );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className={eyebrow}>{label}</dt>
            <dd className="mt-1 text-stone-900">{children}</dd>
        </div>
    );
}

// What happened so far, oldest first. The newest step is marked in maroon.
export function Timeline({ e }: { e: ReviewEmergency }) {
    const steps = [
        { label: 'Sent', at: e.sent_at, by: e.reporter },
        e.escalated_at && { label: 'Escalated to all reviewers', at: e.escalated_at, by: null },
        e.acknowledged_at && {
            label: 'Acknowledged',
            at: e.acknowledged_at,
            by: e.acknowledged_by,
        },
        e.resolved_at && { label: 'Resolved', at: e.resolved_at, by: e.resolved_by },
    ].filter(Boolean) as { label: string; at: string; by: string | null }[];

    return (
        <ol className="space-y-3">
            {steps.map((s, i) => (
                <li key={s.label} className="relative flex gap-3">
                    {i < steps.length - 1 && (
                        <span
                            aria-hidden="true"
                            className="absolute top-4 bottom-[-12px] left-[4px] w-px bg-stone-200"
                        />
                    )}
                    <span
                        aria-hidden="true"
                        className={`relative mt-1.5 size-2.5 shrink-0 rounded-full ${i === steps.length - 1 ? 'bg-maroon-700' : 'bg-stone-300'}`}
                    />
                    <p className="min-w-0 text-sm text-stone-900">
                        <span className="text-stone-500 tabular-nums">
                            {stamp.format(new Date(s.at))}
                        </span>{' '}
                        · <span className="font-semibold">{s.label}</span>
                        {s.by ? ` by ${s.by}` : ''}
                    </p>
                </li>
            ))}
        </ol>
    );
}
