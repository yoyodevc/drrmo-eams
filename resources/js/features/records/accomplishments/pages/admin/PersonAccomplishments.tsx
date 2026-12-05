// A-Accomplishments, one person. Same summary the person sees, for an admin. Each read is audited by the server.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { ApiError } from '@/shared/api/client';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { downloadWordReport, getPersonAccomplishments } from '../../api';
import { PeriodPicker, RangeLine } from '../../components/PeriodPicker';
import { PersonSummaryView, Skeleton } from '../../components/PersonSummaryView';
import { usePeriod } from '../../usePeriod';

export function PersonAccomplishments() {
    const { id: personId = '' } = useParams();
    const { id, range, choose, search } = usePeriod();
    const query = useQuery({
        queryKey: ['accomplishments', 'person', personId, range.from, range.to],
        queryFn: () => getPersonAccomplishments(personId, range),
        placeholderData: keepPreviousData,
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    });
    const person = query.data?.person;

    return (
        <div className="mx-auto max-w-6xl">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-stone-600">
                <Link
                    to={`/admin/accomplishments${search}`}
                    className="font-semibold text-maroon-700 hover:underline"
                >
                    Accomplishments
                </Link>
                <span aria-hidden="true">/</span>
                <span>{person?.name ?? 'Person'}</span>
            </nav>

            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
                        {person?.name ?? (
                            <span className="inline-block h-8 w-56 animate-pulse rounded bg-stone-200 align-middle" />
                        )}
                    </h1>
                    {person && (
                        <p className="mt-1 text-sm text-stone-600">
                            {[person.role_name, person.team_name, person.department_name]
                                .filter(Boolean)
                                .join(', ')}
                        </p>
                    )}
                </div>
                <PeriodPicker id={id} range={range} onChange={choose} withYear desktop />
            </div>
            <div className="mt-3 mb-5">
                <RangeLine range={range} />
            </div>

            {query.isError && !query.data ? (
                <div className="space-y-3">
                    <Alert tone="error">
                        {query.error instanceof ApiError && query.error.status === 404
                            ? 'That person was not found.'
                            : query.error instanceof ApiError && query.error.status === 403
                              ? 'You do not have access to this summary.'
                              : 'Could not load this summary. Check your connection and try again.'}
                    </Alert>
                    <Button variant="secondary" size="md" onClick={() => void query.refetch()}>
                        Retry
                    </Button>
                </div>
            ) : query.data ? (
                <div className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
                    <PersonSummaryView
                        data={query.data}
                        onReset={() => choose('month')}
                        onWord={() => downloadWordReport(personId, range)}
                        note="Hours come from the times this person started and ended duty. Viewing this summary is recorded in the audit log."
                    />
                </div>
            ) : (
                <Skeleton />
            )}
        </div>
    );
}
