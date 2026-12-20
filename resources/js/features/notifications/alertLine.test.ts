import { describe, expect, it } from 'vitest';
import { alertLine } from './alertLine';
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
