// Period choice for the accomplishment screens. Chips on phones, a segmented control on desktop.
// Custom opens a dialog (a bottom sheet on phones) with two dates, up to one year apart.
import { useState } from 'react';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import type { Range } from '../api';
import { MAX_DAYS, dayCount, rangeLabel, validRange, type PeriodId } from '../period';

const baseOptions: { id: PeriodId; label: string }[] = [
    { id: 'month', label: 'This month' },
    { id: 'last-month', label: 'Last month' },
    { id: 'quarter', label: 'Quarter' },
    { id: 'year', label: 'Year' },
    { id: 'custom', label: 'Custom' },
];

const dateField =
    'block min-h-12 w-full min-w-0 rounded-control border border-stone-300 bg-white px-3 text-base text-stone-900 focus:border-maroon-700 focus:ring-3 focus:ring-maroon-700/15 focus:outline-none sm:min-h-10 sm:text-sm';

export function PeriodPicker({
    id,
    range,
    onChange,
    withYear = false,
    desktop = false,
}: {
    id: PeriodId;
    range: Range;
    onChange: (id: PeriodId, range?: Range) => void;
    // The year choice is for the office view. Personnel use the shorter list.
    withYear?: boolean;
    // Segmented control instead of chips.
    desktop?: boolean;
}) {
    const [asking, setAsking] = useState(false);
    const [draft, setDraft] = useState<Range>(range);
    const options = baseOptions.filter((o) => withYear || o.id !== 'year');

    function pick(next: PeriodId) {
        if (next === 'custom') {
            setDraft(range);
            setAsking(true);
        } else {
            onChange(next);
        }
    }

    const tooLong = draft.from && draft.to && dayCount(draft) > MAX_DAYS;
    const backwards = draft.from && draft.to && dayCount(draft) < 1;

    return (
        <div>
            <div className={desktop ? 'hidden md:block' : 'hidden'}>
                <SegmentedControl label="Period" options={options} value={id} onChange={pick} />
            </div>
            <div
                role="group"
                aria-label="Period"
                className={`flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] ${desktop ? 'md:hidden' : ''}`}
            >
                {options.map((option) => (
                    <button
                        key={option.id}
                        type="button"
                        aria-pressed={option.id === id}
                        onClick={() => pick(option.id)}
                        className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap ring-1 ring-inset transition-colors ${option.id === id ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-700 ring-stone-200 hover:bg-stone-50'}`}
                    >
                        {option.label}
                    </button>
                ))}
            </div>

            <ConfirmDialog
                open={asking}
                title="Choose dates"
                description="Pick any range up to one year."
                confirmLabel="Show summary"
                confirmDisabled={!validRange(draft)}
                onCancel={() => setAsking(false)}
                onConfirm={() => {
                    setAsking(false);
                    onChange('custom', draft);
                }}
            >
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-sm font-medium text-stone-800">
                        From
                        <input
                            type="date"
                            className={`${dateField} mt-1.5`}
                            value={draft.from}
                            max={draft.to || undefined}
                            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                        />
                    </label>
                    <label className="block text-sm font-medium text-stone-800">
                        To
                        <input
                            type="date"
                            className={`${dateField} mt-1.5`}
                            value={draft.to}
                            min={draft.from || undefined}
                            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                        />
                    </label>
                </div>
                {(tooLong || backwards) && (
                    <p role="alert" className="mt-2 text-sm text-red-700">
                        {backwards
                            ? 'The end date must come after the start date.'
                            : 'Pick a range of one year or less.'}
                    </p>
                )}
            </ConfirmDialog>
        </div>
    );
}

export function RangeLine({ range }: { range: Range }) {
    return (
        <p className="flex items-center gap-2 text-sm text-stone-600">
            <svg
                viewBox="0 0 24 24"
                className="size-5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
                <path d="M8 3v4M16 3v4M3.5 10h17" />
            </svg>
            {rangeLabel(range)}
        </p>
    );
}
