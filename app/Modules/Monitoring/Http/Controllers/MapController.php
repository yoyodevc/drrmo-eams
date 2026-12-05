<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Http\Controllers;

use App\Modules\Events\Enums\AssignmentStatus;
use App\Modules\Events\Models\Assignment;
use App\Modules\Events\Models\Event;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Models\LocationPing;
use App\Modules\Personnel\Models\User;
use App\Modules\Records\Contracts\AuditLogger;
use App\Support\PublicCode;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection as SupportCollection;

/** The live map (S4.3) and ping trail (S4.4), for event duty and routine duty. Location data: `location.view` only, every load audited. */
class MapController
{
    /** A person with no ping for this long shows grey and in the "No ping" list. */
    public const STALE_SECONDS = 300;

    public function latest(Request $request, AuditLogger $audit): JsonResponse
    {
        $this->authorizeView($request);
        $f = $request->validate(['event_id' => ['nullable', 'string', 'max:32'], 'kind' => ['nullable', 'in:event,routine']]);
        // An unknown code gives 0, which matches no event. It must never widen to every event.
        $eventId = ! empty($f['event_id']) ? (int) PublicCode::toId(Event::class, $f['event_id']) : null;
        $kind = $eventId !== null ? 'event' : ($f['kind'] ?? null);

        $assignments = $kind === 'routine' ? new Collection : Assignment::query()
            ->with(['user', 'event'])
            ->where('status', AssignmentStatus::OnDuty->value)
            ->when($eventId !== null, fn ($q) => $q->where('event_id', $eventId))
            ->get();
        $sessions = $kind === 'event' ? new Collection : DutySession::query()->with(['user', 'post'])->open()->get();

        $now = now();
        $latestByAssignment = $this->latestPings('assignment_id', $assignments->modelKeys());
        $latestBySession = $this->latestPings('duty_session_id', $sessions->modelKeys());

        $people = $assignments->map(fn (Assignment $a): array => $this->person($latestByAssignment->get($a->id), $now, $a->user, [
            'id' => $a->public_code,
            'kind' => 'event',
            'assignment_id' => $a->public_code,
            'session_id' => null,
            'event_id' => $a->event?->public_code,
            'event_title' => $a->event?->title,
            'post' => null,
            'started_at' => $a->duty_started_at?->toIso8601String(),
        ]))->concat($sessions->map(fn (DutySession $d): array => $this->person($latestBySession->get($d->id), $now, $d->user, [
            'id' => $d->public_code,
            'kind' => 'routine',
            'assignment_id' => null,
            'session_id' => $d->public_code,
            'event_id' => null,
            'event_title' => null,
            'post' => $d->post?->name,
            'started_at' => $d->started_at->toIso8601String(),
        ])))->sortBy('name')->values();

        $audit->log('location.viewed', 'location_ping', null, ['scope' => 'latest', 'event_id' => $eventId, 'kind' => $kind, 'people' => $people->count()]);

        return response()->json(['data' => ['people' => $people, 'stale_after_seconds' => self::STALE_SECONDS, 'generated_at' => $now->toIso8601String()]]);
    }

    public function trail(Request $request, Assignment $assignment, AuditLogger $audit): JsonResponse
    {
        $this->authorizeView($request);
        $points = $this->points('assignment_id', $assignment->id);

        // One audit row per request, not one per pin.
        $audit->log('location.trail_viewed', $assignment, $assignment->id, ['points' => $points->count()]);

        return response()->json(['data' => ['assignment_id' => $assignment->public_code, 'points' => $points]]);
    }

    /** The trail of one routine duty. Audited the same way as an event trail. */
    public function sessionTrail(Request $request, DutySession $dutySession, AuditLogger $audit): JsonResponse
    {
        $this->authorizeView($request);
        $points = $this->points('duty_session_id', $dutySession->id);

        $audit->log('location.trail_viewed', $dutySession, $dutySession->id, ['points' => $points->count(), 'kind' => 'routine']);

        return response()->json(['data' => ['session_id' => $dutySession->public_code, 'points' => $points]]);
    }

    /**
     * Latest ping per parent, served by the (parent, captured_at) indexes (docs/DATABASE.md).
     *
     * @param  'assignment_id'|'duty_session_id'  $column
     * @param  array<int, int>  $ids
     * @return Collection<int, LocationPing>
     */
    private function latestPings(string $column, array $ids): Collection
    {
        if ($ids === []) {
            return new Collection;
        }

        return LocationPing::query()
            ->from('location_pings as p')
            ->joinSub(
                LocationPing::query()->selectRaw("{$column}, MAX(captured_at) as last_at")->whereIn($column, $ids)->groupBy($column),
                'x',
                fn ($j) => $j->on("x.{$column}", '=', "p.{$column}")->on('x.last_at', '=', 'p.captured_at'),
            )
            ->select('p.*')
            ->get()
            ->keyBy($column);
    }

    /**
     * @param  array<string, mixed>  $fields
     * @return array<string, mixed>
     */
    private function person(?LocationPing $ping, CarbonInterface $now, ?User $user, array $fields): array
    {
        return $fields + [
            'name' => $user instanceof User ? $user->name : 'Unknown',
            'state' => $ping === null ? 'none' : ($ping->captured_at->diffInSeconds($now, true) >= self::STALE_SECONDS ? 'stale' : 'live'),
            'ping' => $ping === null ? null : [
                'lat' => $ping->latitude,
                'lng' => $ping->longitude,
                'accuracy_m' => $ping->accuracy_m,
                'captured_at' => $ping->captured_at->toIso8601String(),
            ],
        ];
    }

    /**
     * @param  'assignment_id'|'duty_session_id'  $column
     * @return SupportCollection<int, array{lat: float, lng: float, accuracy_m: int|null, captured_at: string}>
     */
    private function points(string $column, int $id): SupportCollection
    {
        return LocationPing::query()
            ->where($column, $id)
            ->orderBy('captured_at')
            ->get()
            ->map(fn (LocationPing $p): array => [
                'lat' => $p->latitude,
                'lng' => $p->longitude,
                'accuracy_m' => $p->accuracy_m,
                'captured_at' => $p->captured_at->toIso8601String(),
            ]);
    }

    private function authorizeView(Request $request): void
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->hasPermission('location.view'), 403);
    }
}
