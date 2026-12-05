// Typed calls to the accomplishment summary endpoints (Records module).
// Personnel read only their own. Office and other people need `accomplishments.view_all`.
import { api, ApiError } from '@/shared/api/client';

export interface PersonSummary {
    period: { from: string; to: string };
    person: {
        id: string;
        name: string;
        role_name: string | null;
        team_name: string | null;
        department_name: string | null;
    };
    totals: {
        events_served: number;
        event_hours: number;
        routine_sessions: number;
        routine_hours: number;
        total_hours: number;
        site_reports: number;
        emergency_reports: number;
    };
    by_duty_type: { name: string; events: number; hours: number }[];
    events: {
        id: string;
        title: string;
        event_type: string | null;
        duty_type: string | null;
        location: string | null;
        date: string;
        starts_at: string;
        ends_at: string;
        hours: number;
        acknowledged: boolean;
    }[];
    routine: { date: string; sessions: number; hours: number }[];
    reports: {
        id: string;
        kind: 'site' | 'emergency';
        submitted_at: string;
        event_title: string | null;
    }[];
}

export interface OfficeSummary {
    period: { from: string; to: string };
    totals: {
        people_active: number;
        events_held: number;
        event_hours: number;
        routine_hours: number;
        site_reports: number;
        emergency_reports: number;
        memos_published: number;
        assignments: number;
        // 0 to 1, or null when nobody was assigned.
        acknowledged_rate: number | null;
    };
    by_week: { week_start: string; event_hours: number; routine_hours: number }[];
    by_duty_type: { name: string; people: number; hours: number }[];
    by_event_type: { name: string; events: number }[];
    people: {
        id: string;
        name: string;
        role_name: string | null;
        team_name: string | null;
        events_served: number;
        event_hours: number;
        routine_hours: number;
        reports: number;
    }[];
}

export interface Range {
    from: string;
    to: string;
}

function query({ from, to }: Range): string {
    return `?from=${from}&to=${to}`;
}

export async function getMyAccomplishments(range: Range): Promise<PersonSummary> {
    return (await api<{ data: PersonSummary }>(`/api/accomplishments/me${query(range)}`)).data;
}

export async function getPersonAccomplishments(id: string, range: Range): Promise<PersonSummary> {
    return (
        await api<{ data: PersonSummary }>(
            `/api/accomplishments/people/${encodeURIComponent(id)}${query(range)}`,
        )
    ).data;
}

export async function getOfficeAccomplishments(range: Range): Promise<OfficeSummary> {
    return (await api<{ data: OfficeSummary }>(`/api/accomplishments/office${query(range)}`)).data;
}

// Saves the editable Word accomplishment report. Pass null for your own, or a person's id (admin).
export async function downloadWordReport(personId: string | null, range: Range): Promise<void> {
    const path =
        personId === null
            ? '/api/accomplishments/me/report.docx'
            : `/api/accomplishments/people/${encodeURIComponent(personId)}/report.docx`;
    const response = await fetch(`${path}${query(range)}`, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!response.ok) throw new ApiError(response.status, null);
    const named = /filename="?([^";]+)"?/.exec(response.headers.get('content-disposition') ?? '');
    saveBlob(await response.blob(), named?.[1] ?? `accomplishment-report-${range.from}.docx`);
}

function saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

// Saves the people table as a CSV file. Needs the data export permission as well.
export async function downloadOfficeCsv(range: Range): Promise<void> {
    const response = await fetch(`/api/accomplishments/office.csv${query(range)}`, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/csv' },
    });
    if (!response.ok) throw new ApiError(response.status, null);
    saveBlob(await response.blob(), `accomplishments-${range.from}-to-${range.to}.csv`);
}
