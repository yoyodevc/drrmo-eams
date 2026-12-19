import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard as DashboardData, DashboardRow } from '@/features/events/api';
import { Dashboard } from './Dashboard';

const later = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const row = (id: string, person: string, event: number, over: Partial<DashboardRow> = {}) => ({
    id,
    person,
    status: 'assigned' as const,
    event: { id: `e${event}`, title: `Event ${event}` },
    duty: 'Crowd control',
    starts_at: later(event),
    ends_at: null,
    duty_started_at: null,
    ...over,
});

const waiting = [1, 1, 2, 2, 2, 3, 4, 4, 5, 5, 6, 6, 6].map((event, i) =>
    row(`w${i}`, `Waiting Person${i}`, event),
);
const onDuty = Array.from({ length: 8 }, (_, i) =>
    row(`d${i}`, `Duty Person${i}`, 0, { status: 'on_duty' }),
);
const late = Array.from({ length: 4 }, (_, i) => row(`l${i}`, `Late Person${i}`, 0));

const data: DashboardData = {
    today_events: [],
    on_duty: onDuty,
    unacknowledged: waiting,
    not_on_duty: late,
    stats: {
        attendance: { month: 'December', total: 0, on_time: 0, late: 0, no_show: 0 },
        duty_hours: { weeks: [], total: 0 },
        acknowledge: { median_hours: null, trend: [] },
        events_by_type: { total: 0, types: [] },
    },
    messages: { unread: 2 },
    memos: { recent: [], this_week: 0 },
};

vi.mock('@/features/events/api', () => ({
    getDashboard: () => Promise.resolve(data),
    markNoShow: () => Promise.resolve(),
}));

afterEach(cleanup);

async function renderDashboard() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>
        </QueryClientProvider>,
    );
    return screen.findByRole('region', { name: /Not acknowledged/ });
}

describe('Dashboard', () => {
    it('groups people who have not acknowledged by event and caps the events', async () => {
        const panel = within(await renderDashboard());
        // 4 of 6 events show. The soonest is open.
        expect(panel.getAllByRole('button', { name: /^Event \d/ })).toHaveLength(4);
        expect(panel.getByRole('button', { name: /Event 1/, expanded: true })).toBeVisible();
        expect(panel.getByText('Waiting Person0')).toBeInTheDocument();
        expect(panel.queryByText('Waiting Person2')).not.toBeInTheDocument();
        expect(panel.queryByRole('button', { name: /Event 5/ })).not.toBeInTheDocument();

        fireEvent.click(panel.getByRole('button', { name: /Event 2/ }));
        expect(panel.getByText('Waiting Person2')).toBeInTheDocument();
        expect(panel.getByRole('link', { name: /Open event: Event 2/ })).toHaveAttribute(
            'href',
            '/admin/events/e2',
        );

        fireEvent.click(panel.getByRole('button', { name: 'Show 2 more events' }));
        expect(panel.getByRole('button', { name: /Event 6/ })).toBeInTheDocument();
        fireEvent.click(panel.getByRole('button', { name: 'Show fewer events' }));
        expect(panel.queryByRole('button', { name: /Event 6/ })).not.toBeInTheDocument();
    });

    it('shows the first people on duty and late, and opens the rest on request', async () => {
        await renderDashboard();
        const duty = within(screen.getByRole('region', { name: /On duty now/ }));
        expect(duty.getAllByText(/^Duty Person/)).toHaveLength(5);
        fireEvent.click(duty.getByRole('button', { name: 'Show all 8' }));
        expect(duty.getAllByText(/^Duty Person/)).toHaveLength(8);
        fireEvent.click(duty.getByRole('button', { name: 'Show fewer' }));
        expect(duty.getAllByText(/^Duty Person/)).toHaveLength(5);

        const lateList = within(screen.getByRole('region', { name: /Late to start/ }));
        expect(lateList.getAllByRole('button', { name: /Mark no show/ })).toHaveLength(3);
        fireEvent.click(lateList.getByRole('button', { name: 'Show all 4' }));
        expect(lateList.getAllByRole('button', { name: /Mark no show/ })).toHaveLength(4);
    });
});
