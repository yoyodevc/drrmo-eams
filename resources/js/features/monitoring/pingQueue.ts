// Points captured on the phone wait here until the server has them. Kept in localStorage so a
// reload or a dead signal does not lose them. Uploads go out in batches of up to 50 (S4.2).
import type { PingPoint, TrackTarget } from './api';

export const BATCH_SIZE = 50;
// Hard cap so a phone offline all day cannot fill its storage. Oldest points go first.
export const MAX_QUEUED = 1000;

const key = (queueId: string) => `drrmo.pings.${queueId}`;

// One queue per duty. Event duty keeps the old key (the assignment code) so points queued before an
// update still go out. Routine duty gets its own prefix, so the two queues never mix.
export function queueId(target: TrackTarget): string {
    return target.kind === 'routine' ? `routine.${target.id}` : target.id;
}

export function readQueue(assignmentId: string): PingPoint[] {
    try {
        const raw = localStorage.getItem(key(assignmentId));
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as PingPoint[]) : [];
    } catch {
        return [];
    }
}

function write(assignmentId: string, points: PingPoint[]): void {
    try {
        if (points.length === 0) localStorage.removeItem(key(assignmentId));
        else localStorage.setItem(key(assignmentId), JSON.stringify(points));
    } catch {
        // Storage full or blocked: tracking continues, only the offline backup is lost.
    }
}

export function enqueue(assignmentId: string, point: PingPoint): number {
    const next = [...readQueue(assignmentId), point].slice(-MAX_QUEUED);
    write(assignmentId, next);
    return next.length;
}

export function nextBatch(assignmentId: string): PingPoint[] {
    return readQueue(assignmentId).slice(0, BATCH_SIZE);
}

/** Drop the first `count` points, which the server has taken (or refused for good). */
export function dropSent(assignmentId: string, count: number): number {
    const rest = readQueue(assignmentId).slice(count);
    write(assignmentId, rest);
    return rest.length;
}

export function clearQueue(assignmentId: string): void {
    write(assignmentId, []);
}
