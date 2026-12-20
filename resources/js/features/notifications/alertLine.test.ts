import { describe, expect, it } from 'vitest';
import { alertLine, alertSummary } from './alertLine';
import type { InAppAlert } from './api';

const alert = (type: string): InAppAlert => ({
    id: 'a1',
    type,
    emergency_report_id: null,
    site_report_id: null,
    event: 'Foundation Week',
    due_at: null,
    about: null,
    created_at: '2026-12-20T00:00:00Z',
    read: false,
});

describe('alertLine', () => {
    it('does not show duty alerts as emergencies', () => {
        for (const type of [
            'assignment.created',
            'assignment.changed',
            'assignment.cancelled',
            'reminder.evening',
            'reminder.hour',
        ]) {
            const line = alertLine(alert(type), '/me/emergencies', '/me/emergencies');
            expect(line.red).toBe(false);
            expect(line.to).toBe('/me');
            expect(line.text).not.toContain('emergency');
        }
    });

    it('keeps emergencies pointing to the inbox', () => {
        const line = alertLine(alert('emergency.reported'), '/me/emergencies', '/me/emergencies');
        expect(line.red).toBe(true);
        expect(line.to).toBe('/me/emergencies');
    });
});

describe('alertSummary', () => {
    const missed = (id: string, about: string): InAppAlert => ({
        ...alert('report.missed'),
        id,
        about,
    });

    it('counts missed reports of one event in one line', () => {
        const s = alertSummary(
            [missed('a1', 'Jessa'), missed('a2', 'Jerome'), missed('a3', 'Jose')],
            '/admin/reports/emergencies',
            '/admin/reports',
        );
        expect(s).toEqual({
            red: false,
            text: '3 missed site reports · Foundation Week',
            to: '/admin/reports',
        });
    });

    it('shows the full line when there is only one alert', () => {
        const s = alertSummary([missed('a1', 'Jessa')], '/me/emergencies', '/me/emergencies');
        expect(s?.text).toBe('Jessa missed a site report for Foundation Week.');
    });

    it('puts emergencies first and makes the strip red', () => {
        const s = alertSummary(
            [missed('a1', 'Jessa'), alert('emergency.reported'), alert('emergency.escalated')],
            '/admin/reports/emergencies',
            '/admin/reports',
        );
        expect(s).toEqual({
            red: true,
            text: '2 emergencies need attention',
            to: '/admin/reports/emergencies',
        });
    });

    it('returns nothing when there are no alerts', () => {
        expect(alertSummary([], '/me/emergencies', '/me/emergencies')).toBeNull();
    });
});
