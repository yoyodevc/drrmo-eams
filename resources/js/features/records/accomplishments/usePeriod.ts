// The chosen period lives in the URL (?period=last-month, or ?period=custom&from=...&to=...),
// so a refresh or the back button keeps it and an admin can share the view.
import { useSearchParams } from 'react-router';
import type { Range } from './api';
import { presetRange, validRange, type PeriodId } from './period';

const ids: PeriodId[] = ['month', 'last-month', 'quarter', 'year', 'custom'];

export function usePeriod(): {
    id: PeriodId;
    range: Range;
    choose: (id: PeriodId, range?: Range) => void;
    // The current period as a query string for a link to another accomplishment screen.
    search: string;
} {
    const [params, setParams] = useSearchParams();
    const asked = params.get('period') as PeriodId | null;
    const custom: Range = { from: params.get('from') ?? '', to: params.get('to') ?? '' };

    let id: PeriodId = asked && ids.includes(asked) ? asked : 'month';
    if (id === 'custom' && !validRange(custom)) id = 'month';
    const range = id === 'custom' ? custom : presetRange(id);

    function choose(next: PeriodId, picked?: Range) {
        const out = new URLSearchParams(params);
        out.set('period', next);
        if (next === 'custom' && picked) {
            out.set('from', picked.from);
            out.set('to', picked.to);
        } else {
            out.delete('from');
            out.delete('to');
        }
        setParams(out, { replace: true });
    }

    const search =
        id === 'custom'
            ? `?period=custom&from=${range.from}&to=${range.to}`
            : id === 'month'
              ? ''
              : `?period=${id}`;

    return { id, range, choose, search };
}
