<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Services;

use App\Modules\Events\Enums\AssignmentStatus;
use App\Modules\Events\Models\Assignment;
use App\Modules\Events\Models\CampusLocation;
use App\Modules\Monitoring\Enums\DutySessionEndSource;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Personnel\Enums\AvailabilityStatus;
use App\Modules\Personnel\Models\User;
use App\Modules\Records\Contracts\AuditLogger;
use App\Modules\Records\Contracts\ConsentChecker;
use App\Modules\Records\Enums\ConsentPurpose;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Routine duty: a person on duty without an event. One tracker at a time, so a person is never on
 * routine duty and event duty together. All start rules live in `startBlocker`, so a shift check can
 * slot in later.
 */
class RoutineDuty
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly ConsentChecker $consent,
    ) {}

    /** Whether the person's role lets them start routine duty at all. */
    public static function allowed(User $user): bool
    {
        return $user->hasPermission('duty.routine') && $user->hasPermission('location.send_own');
    }

    public static function maxHours(): int
    {
        return max(1, (int) config('duty.routine_max_hours', 12));
    }

    public function open(User $user): ?DutySession
    {
        return DutySession::query()->with('post')->where('user_id', $user->id)->open()->latest('id')->first();
    }

    /** Why this person cannot start routine duty now, or null when they can. */
    public function startBlocker(User $user): ?string
    {
        if ($user->status !== AvailabilityStatus::Active) {
            return 'Your status is inactive. Set yourself active to start duty.';
        }
        if (! $this->consent->has($user, ConsentPurpose::LocationTracking)) {
            return 'Location consent is needed to start duty.';
        }
        if ($this->open($user) !== null) {
            return 'You are already on routine duty.';
        }

        $event = Assignment::query()->with('event:id,title')
            ->where('user_id', $user->id)->where('status', AssignmentStatus::OnDuty->value)->first();
        if ($event !== null) {
            return 'You are already on duty for '.($event->event->title ?? 'an event').'. End it first.';
        }

        return null;
    }

    /** Starts routine duty. The row lock on the person stops a double tap from opening two sessions. */
    public function start(User $user, ?CampusLocation $post): DutySession
    {
        $session = DB::transaction(function () use ($user, $post): DutySession {
            User::query()->whereKey($user->id)->lockForUpdate()->first();
            $blocker = $this->startBlocker($user);
            abort_if($blocker !== null, 422, (string) $blocker);

            $session = DutySession::query()->create([
                'user_id' => $user->id,
                'campus_location_id' => $post?->id,
                'started_at' => now(),
            ]);
            $this->audit->log('duty_session.started', $session, meta: ['post_id' => $post?->id]);

            return $session;
        });

        return $session->load('post');
    }

    /** Ends an open session. Ending one that is already closed changes nothing. */
    public function end(DutySession $session, DutySessionEndSource $source): DutySession
    {
        DB::transaction(function () use ($session, $source): void {
            $changed = DutySession::query()->whereKey($session->id)->open()
                ->update(['ended_at' => now(), 'end_source' => $source->value, 'updated_at' => now()]);
            if ($changed === 1) {
                $this->audit->log('duty_session.ended', $session, meta: ['source' => $source->value, 'user_id' => $session->user_id]);
            }
        });

        return $session->refresh()->load('post');
    }

    /** Ends the person's open routine duty, if any. Used when they start event duty or withdraw consent. */
    public function endFor(User $user, DutySessionEndSource $source): void
    {
        $open = $this->open($user);
        if ($open !== null) {
            $this->end($open, $source);
        }
    }

    /** @return Collection<int, DutySession> Open sessions older than the time limit. */
    public function dueForAutoEnd(CarbonInterface $now): Collection
    {
        return DutySession::query()->open()
            ->where('started_at', '<=', $now->copy()->subHours(self::maxHours()))
            ->get();
    }

    /** @return array<string, mixed> */
    public static function row(DutySession $session): array
    {
        return [
            'id' => $session->public_code,
            'post' => $session->post === null ? null : ['id' => $session->post->public_code, 'name' => $session->post->name],
            'started_at' => $session->started_at->toIso8601String(),
            'ended_at' => $session->ended_at?->toIso8601String(),
            'end_source' => $session->end_source?->value,
            'auto_end_at' => $session->started_at->copy()->addHours(self::maxHours())->toIso8601String(),
        ];
    }
}
