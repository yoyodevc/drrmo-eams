// The plain text a person pastes into their accomplishment report. No markdown, no em dashes.
import type { PersonSummary } from './api';
import { hours, plural, rangeLabel } from './period';

export function summaryLines(data: PersonSummary): string[] {
    const { totals, by_duty_type: duties, person } = data;
    const lines: string[] = [];

    if (totals.events_served > 0) {
        const role = person.role_name ? ` as a ${person.role_name.toLowerCase()}` : '';
        const split = duties
            .filter((d) => d.events > 0)
            .sort((a, b) => b.events - a.events || a.name.localeCompare(b.name))
            .map((d) => `${d.name.toLowerCase()} ${d.events}`)
            .join(', ');
        lines.push(
            `Served${role} in ${plural(totals.events_served, 'DRRMO event')} for ${hours(totals.event_hours)} hours${split ? ` (${split})` : ''}.`,
        );
    }
    if (totals.routine_sessions > 0) {
        lines.push(
            `Completed ${plural(totals.routine_sessions, 'routine duty session')} for ${hours(totals.routine_hours)} hours.`,
        );
    }
    if (totals.site_reports + totals.emergency_reports > 0) {
        const parts = [
            totals.site_reports > 0 ? plural(totals.site_reports, 'site report') : null,
            totals.emergency_reports > 0
                ? plural(totals.emergency_reports, 'emergency report')
                : null,
        ].filter(Boolean);
        lines.push(`Filed ${parts.join(' and ')}.`);
    }
    return lines;
}

export function isEmpty(data: PersonSummary): boolean {
    return summaryLines(data).length === 0;
}

export function summaryText(data: PersonSummary): string {
    const { person } = data;
    const who = [person.name, person.role_name, person.team_name].filter(Boolean).join(', ');
    const lines = summaryLines(data);
    return [
        'Accomplishment summary',
        who,
        rangeLabel(data.period, true),
        '',
        ...(lines.length > 0 ? lines.map((l) => `- ${l}`) : ['No duty recorded in this period.']),
    ].join('\n');
}
