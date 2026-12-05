// M-My accomplishments. The signed-in person's own duty work for a period, with text to copy
// into their accomplishment report and a printable sheet. Phone first, from the Me tab.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BackLink } from '@/shared/ui/BackLink';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { downloadWordReport, getMyAccomplishments } from '../../api';
import { PeriodPicker, RangeLine } from '../../components/PeriodPicker';
import { PersonSummaryView, Skeleton } from '../../components/PersonSummaryView';
import { usePeriod } from '../../usePeriod';

export function MyAccomplishments() {
    const { id, range, choose } = usePeriod();
    const query = useQuery({
        queryKey: ['accomplishments', 'me', range.from, range.to],
        queryFn: () => getMyAccomplishments(range),
        placeholderData: keepPreviousData,
    });

    return (
        <div className="mx-auto max-w-5xl">
            <BackLink to="/me/profile" label="Me" />
            <h1 className="mt-3 text-[1.625rem] leading-tight font-bold tracking-[-0.025em] text-stone-900">
                My accomplishments
            </h1>
            <p className="mt-1.5 text-[0.9375rem] text-pretty text-stone-600">
                Your duty work for the period. Download your weekly Accomplishment Report, or print
                a one-page summary.
            </p>
            <div className="mt-4">
                <PeriodPicker id={id} range={range} onChange={choose} />
            </div>
            <div className="mt-3">
                <RangeLine range={range} />
            </div>

            <div className="mt-4">
                {query.isError && !query.data ? (
                    <div className="space-y-3">
                        <Alert tone="error">
                            Could not load your summary. Check your connection and try again.
                        </Alert>
                        <Button variant="secondary" onClick={() => void query.refetch()}>
                            Retry
                        </Button>
                    </div>
                ) : query.data ? (
                    <div className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
                        <PersonSummaryView
                            data={query.data}
                            onReset={() => choose('month')}
                            onWord={() => downloadWordReport(null, range)}
                        />
                    </div>
                ) : (
                    <Skeleton />
                )}
            </div>
        </div>
    );
}
