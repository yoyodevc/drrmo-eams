// What one in app alert says and where it leads. Used by the banner and the alarm screen.
import type { InAppAlert } from './api';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function alertLine(a: InAppAlert, emergenciesTo: string, reportsTo: string) {
    const who = a.about ?? 'Someone on duty';
    const due = a.due_at ? clock.format(new Date(a.due_at)) : '';
    switch (a.type) {
        case 'emergency.escalated':
        case 'emergency.reminder':
            return {
                red: true,
                text: `${who}'s emergency is not acknowledged.`,
                to: emergenciesTo,
                open: 'Open emergencies',
            };
        case 'report.reminder':
            return {
                red: false,
                text: `Your site report${a.event ? ` for ${a.event}` : ''} is due at ${due}.`,
                to: `/me/reports/${a.site_report_id}`,
                open: 'Write the report',
            };
        case 'report.due':
            return {
                red: false,
                text: `Your site report${a.event ? ` for ${a.event}` : ''} is due now.`,
                to: `/me/reports/${a.site_report_id}`,
                open: 'Write the report',
            };
        case 'report.missed':
            return {
                red: false,
                text: `${who} missed a site report${a.event ? ` for ${a.event}` : ''}.`,
                to: reportsTo,
                open: 'Open the reports',
            };
        case 'assignment.created':
            return duty(`You have a new duty assignment${a.event ? ` for ${a.event}` : ''}.`);
        case 'assignment.changed':
            return duty(`Your duty assignment${a.event ? ` for ${a.event}` : ''} changed.`);
        case 'assignment.cancelled':
            return duty(`Your duty${a.event ? ` for ${a.event}` : ''} was cancelled.`);
        case 'reminder.evening':
        case 'reminder.hour':
            return duty(`Reminder: you have a duty${a.event ? ` for ${a.event}` : ''} soon.`);
        case 'report.overdue':
            return {
                red: false,
                text: `${who}'s site report${a.event ? ` for ${a.event}` : ''} is overdue.`,
                to: reportsTo,
                open: 'Open the reports',
            };
        case 'consent.withdrawn':
            return {
                red: false,
                text: `${who} withdrew location consent.`,
                to: '/admin/events',
                open: 'Open events',
            };
        case 'emergency.reported':
            return {
                red: true,
                text: `${who} sent an emergency.`,
                to: emergenciesTo,
                open: 'Open emergencies',
            };
        default:
            return { red: false, text: 'You have a new alert.', to: '/me', open: 'Open' };
    }
}

// One short line for all unread alerts, for the thin strip on chat screens. Emergencies come first:
// while any is unread the strip is red and only counts those.
export function alertSummary(alerts: InAppAlert[], emergenciesTo: string, reportsTo: string) {
    const all = alerts.map((a) => ({ a, l: alertLine(a, emergenciesTo, reportsTo) }));
    const red = all.filter((x) => x.l.red);
    const shown = red.length > 0 ? red : all;
    const first = shown[0];
    if (!first) return null;
    if (shown.length === 1) return { red: first.l.red, text: first.l.text, to: first.l.to };

    const n = shown.length;
    const sameEvent = first.a.event && shown.every((x) => x.a.event === first.a.event);
    const event = sameEvent ? ` · ${first.a.event}` : '';
    let text = `${n} alerts${event}`;
    if (red.length > 0) text = `${n} emergencies need attention`;
    else if (shown.every((x) => x.a.type === 'report.missed'))
        text = `${n} missed site reports${event}`;
    return { red: first.l.red, text, to: first.l.to };
}

function duty(text: string) {
    return { red: false, text, to: '/me', open: 'Open my duties' };
}
