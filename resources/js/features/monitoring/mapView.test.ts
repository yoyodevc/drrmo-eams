import { describe, expect, it } from 'vitest';
import type { MapPerson } from './api';
import {
    dutyLabel,
    eventOptions,
    formatCoord,
    insideCampus,
    lastSeen,
    MAP_HOME,
    matchesSearch,
    parseCoords,
    pinColor,
    pinColors,
    ROUTINE_LIVE,
    splitPeople,
} from './mapView';

const now = Date.parse('2026-11-13T01:00:00Z');
const person = (id: number, state: MapPerson['state'], event = 1): MapPerson => ({
    id: `a${id}`,
    kind: 'event',
    assignment_id: `a${id}`,
    session_id: null,
    event_id: `e${event}`,
    event_title: `Event ${event}`,
    post: null,
    started_at: null,
    name: `P${id}`,
    state,
    ping:
        state === 'none'
            ? null
            : { lat: 6.9, lng: 122, accuracy_m: 5, captured_at: '2026-11-13T00:59:00Z' },
});

describe('lastSeen', () => {
    it('reads in plain words', () => {
        expect(lastSeen('2026-11-13T00:59:40Z', now)).toBe('just now');
        expect(lastSeen('2026-11-13T00:57:00Z', now)).toBe('3 min ago');
        expect(lastSeen('2026-11-13T00:00:00Z', now)).toBe('1 h ago');
        expect(lastSeen('2026-11-13T01:05:00Z', now)).toBe('just now');
    });
});

describe('splitPeople', () => {
    it('puts stale and no-location people in their own lists', () => {
        const people = [person(1, 'live'), person(2, 'stale'), person(3, 'none')];
        const { onMap, live, stale, none } = splitPeople(people);
        expect(onMap.map((p) => p.assignment_id)).toEqual(['a1', 'a2']);
        expect(live.map((p) => p.assignment_id)).toEqual(['a1']);
        expect(stale.map((p) => p.assignment_id)).toEqual(['a2']);
        expect(none.map((p) => p.assignment_id)).toEqual(['a3']);
    });
});

describe('eventOptions', () => {
    it('lists each event once, sorted by title', () => {
        const opts = eventOptions([
            person(1, 'live', 2),
            person(2, 'live', 1),
            person(3, 'none', 2),
        ]);
        expect(opts).toEqual([
            { id: 'e1', title: 'Event 1' },
            { id: 'e2', title: 'Event 2' },
        ]);
    });
});

describe('matchesSearch', () => {
    it('matches the name or the event, ignoring case and spaces', () => {
        const p = person(7, 'live', 3);
        expect(matchesSearch(p, '')).toBe(true);
        expect(matchesSearch(p, ' p7 ')).toBe(true);
        expect(matchesSearch(p, 'event 3')).toBe(true);
        expect(matchesSearch(p, 'nobody')).toBe(false);
    });
});

describe('insideCampus', () => {
    it('knows the oval is on campus and the sea is not', () => {
        expect(insideCampus(MAP_HOME[0], MAP_HOME[1])).toBe(true);
        expect(insideCampus(6.9, 122.05)).toBe(false);
    });
});

describe('parseCoords', () => {
    it('accepts numbers in range only', () => {
        expect(parseCoords('6.91371', '122.05938')).toEqual([6.91371, 122.05938]);
        expect(parseCoords('', '122')).toBeNull();
        expect(parseCoords('abc', '122')).toBeNull();
        expect(parseCoords('91', '122')).toBeNull();
        expect(formatCoord(6.9137123456)).toBe('6.913712');
    });
});

describe('routine duty on the map', () => {
    const routine = (state: MapPerson['state'], post: string | null): MapPerson => ({
        ...person(9, state),
        id: 's9',
        kind: 'routine',
        assignment_id: null,
        session_id: 's9',
        event_id: null,
        event_title: null,
        post,
    });

    it('colors live routine pins apart and keeps stale ones grey', () => {
        expect(pinColor(routine('live', null))).toBe(ROUTINE_LIVE);
        expect(pinColor(routine('stale', null))).toBe(pinColors.stale);
        expect(pinColor(person(1, 'live'))).toBe(pinColors.live);
    });

    it('labels routine duty with the post and keeps it out of the event filter', () => {
        expect(dutyLabel(routine('live', 'Main gate'))).toBe('Routine duty, Main gate');
        expect(dutyLabel(routine('live', null))).toBe('Routine duty');
        expect(eventOptions([routine('live', null), person(1, 'live')])).toEqual([
            { id: 'e1', title: 'Event 1' },
        ]);
        expect(matchesSearch(routine('live', 'Main gate'), 'gate')).toBe(true);
    });
});
