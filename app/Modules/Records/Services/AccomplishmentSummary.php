<?php

declare(strict_types=1);

namespace App\Modules\Records\Services;

use App\Modules\Events\Enums\AssignmentStatus;
use App\Modules\Events\Enums\EventStatus;
use App\Modules\Events\Models\Assignment;
use App\Modules\Events\Models\Event;
use App\Modules\Information\Models\Memo;
use App\Modules\Monitoring\Enums\ReportStatus;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Models\EmergencyReport;
use App\Modules\Monitoring\Models\SiteReport;
use App\Modules\Personnel\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Builds the accomplishment summary of one person or of the whole office for a period. It only
 * reads other modules' tables. Hours come from the real duty start and end where both exist, and
 * from the shift length for a completed assignment that has none. Cancelled and no show rows
 * never count. Open duty sessions count once they end.
 */
class AccomplishmentSummary
{
    /** Cap for counted hours when there is no planned shift. */
    public const MAX_HOURS_WITHOUT_SHIFT = 12.0;

    public const TIMEZONE = 'Asia/Manila';

    public const MAX_DAYS = 366;

    /** @return array{0: CarbonImmutable, 1: CarbonImmutable} The period as UTC bounds, end exclusive. */
    public function bounds(string $from, string $to): array
    {
        return [
            CarbonImmutable::parse($from, self::TIMEZONE)->startOfDay()->utc(),
            CarbonImmutable::parse($to, self::TIMEZONE)->addDay()->startOfDay()->utc(),
        ];
    }

    /** @return array<string, mixed> */
    public function forPerson(User $person, string $from, string $to): array
    {
        [$start, $end] = $this->bounds($from, $to);
        $person->loadMissing(['role', 'department']);
        $data = $this->load([$person->id], $start, $end);

        $events = $data['assignments']->map(fn (Assignment $a) => [
            'id' => $a->event->public_code,
            'title' => $a->event->title,
            'event_type' => $a->event->typeLabel(),
            'duty_type' => $a->dutyType->name,
            'location' => $a->event->location?->name,
            'date' => $a->event->starts_at->setTimezone(self::TIMEZONE)->toDateString(),
            'starts_at' => $a->event->starts_at->toIso8601String(),
            'ends_at' => $a->event->ends_at->toIso8601String(),
            'hours' => $this->round($this->assignmentHours($a)),
            'acknowledged' => $a->acknowledged_at !== null,
        ])->sortBy('starts_at')->values()->all();

        $byDuty = $data['assignments']->groupBy(fn (Assignment $a) => $a->dutyType->name ?? 'Other')
            ->map(fn (Collection $rows, string $name) => [
                'name' => $name,
                'events' => $rows->pluck('event_id')->unique()->count(),
                'hours' => $this->round($rows->sum(fn (Assignment $a) => $this->assignmentHours($a))),
            ])->sortByDesc('hours')->values()->all();

        $routine = $data['sessions']->groupBy(fn (DutySession $s) => $s->started_at->setTimezone(self::TIMEZONE)->toDateString())
            ->map(fn (Collection $rows, string $date) => [
                'date' => $date,
                'sessions' => $rows->count(),
                'hours' => $this->round($rows->sum(fn (DutySession $s) => $this->sessionHours($s))),
            ])->sortKeys()->values()->all();

        $reports = $data['site']->map(fn (SiteReport $r) => [
            'id' => $r->public_code, 'kind' => 'site', 'submitted_at' => $r->submitted_at->toIso8601String(),
            'event_title' => $r->assignment->event->title,
        ])->concat($data['emergencies']->map(fn (EmergencyReport $r) => [
            'id' => $r->public_code, 'kind' => 'emergency', 'submitted_at' => $r->created_at->toIso8601String(),
            'event_title' => $r->event?->title,
        ]))->sortBy('submitted_at')->values()->all();

        $eventHours = $data['assignments']->sum(fn (Assignment $a) => $this->assignmentHours($a));
        $routineHours = $data['sessions']->sum(fn (DutySession $s) => $this->sessionHours($s));

        return [
            'period' => ['from' => $from, 'to' => $to],
            'person' => [
                'id' => $person->public_code, 'name' => $person->name, 'role_name' => $person->role?->name,
                'team_name' => $person->teamName(), 'department_name' => $person->department?->name,
            ],
            'totals' => [
                'events_served' => $data['assignments']->pluck('event_id')->unique()->count(),
                'event_hours' => $this->round($eventHours),
                'routine_sessions' => $data['sessions']->count(),
                'routine_hours' => $this->round($routineHours),
                'total_hours' => $this->round($eventHours + $routineHours),
                'site_reports' => $data['site']->count(),
                'emergency_reports' => $data['emergencies']->count(),
            ],
            'by_duty_type' => $byDuty,
            'events' => $events,
            'routine' => $routine,
            'reports' => $reports,
            'office_work' => $this->officeWork($person, $start, $end),
        ];
    }

    /**
     * Office work done in the system, mostly by admins: events set up, personnel assigned,
     * memos posted, emergencies resolved and access requests reviewed. One line for each.
     *
     * @return list<array{date: string, kind: string, text: string}>
     */
    private function officeWork(User $person, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $day = fn (CarbonInterface $t): string => $t->setTimezone(self::TIMEZONE)->toDateString();
        $items = collect();

        Event::query()->where('created_by', $person->id)->where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->get(['id', 'title', 'created_at'])
            ->each(fn (Event $e) => $items->push(['date' => $day($e->created_at), 'kind' => 'event', 'text' => "Set up the event {$e->title}."]));

        Assignment::query()->where('assigned_by', $person->id)->where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->with('event:id,title')->get(['id', 'event_id', 'created_at'])
            ->groupBy(fn (Assignment $a) => $a->event_id.'|'.$day($a->created_at))
            ->each(function (Collection $rows) use ($items, $day) {
                $first = $rows->first();
                $n = $rows->count();
                $items->push(['date' => $day($first->created_at), 'kind' => 'assignment',
                    'text' => 'Assigned '.$n.' '.($n === 1 ? 'person' : 'personnel')." to {$first->event->title}."]);
            });

        Memo::query()->where('posted_by', $person->id)->where('posted_at', '>=', $start)->where('posted_at', '<', $end)
            ->get(['id', 'title', 'posted_at'])
            ->each(fn (Memo $m) => $items->push(['date' => $day($m->posted_at), 'kind' => 'memo', 'text' => "Posted the memo {$m->title}."]));

        EmergencyReport::query()->where('resolved_by', $person->id)->where('resolved_at', '>=', $start)->where('resolved_at', '<', $end)
            ->get(['id', 'type', 'resolved_at'])
            ->each(fn (EmergencyReport $r) => $items->push(['date' => $day($r->resolved_at), 'kind' => 'emergency',
                'text' => 'Resolved a '.$r->type->value.' emergency report.']));

        User::query()->where('reviewed_by', $person->id)->where('reviewed_at', '>=', $start)->where('reviewed_at', '<', $end)
            ->get(['id', 'reviewed_at'])->groupBy(fn (User $u) => $day($u->reviewed_at))
            ->each(fn (Collection $rows, string $date) => $items->push(['date' => $date, 'kind' => 'access',
                'text' => 'Reviewed '.$rows->count().' access '.($rows->count() === 1 ? 'request' : 'requests').'.']));

        return $items->sortBy('date')->values()->all();
    }

    /** @return array<string, mixed> */
    public function forOffice(string $from, string $to): array
    {
        [$start, $end] = $this->bounds($from, $to);
        $data = $this->load(null, $start, $end);
        /** @var Collection<int, Assignment> $assignments */
        $assignments = $data['assignments'];

        $allAssignments = Assignment::query()->live()
            ->whereHas('event', fn ($q) => $q->where('starts_at', '>=', $start)->where('starts_at', '<', $end))
            ->get(['id', 'acknowledged_at']);

        $people = collect();
        $ids = $assignments->pluck('user_id')->merge($data['sessions']->pluck('user_id'))
            ->merge($data['site']->map(fn (SiteReport $r) => $r->assignment->user_id))
            ->merge($data['emergencies']->pluck('user_id'))->unique();
        $users = User::query()->with('role')->whereIn('id', $ids)->get()->keyBy('id');
        foreach ($users as $id => $user) {
            $mine = $assignments->where('user_id', $id);
            $sessions = $data['sessions']->where('user_id', $id);
            $people->push([
                'id' => $user->public_code, 'name' => $user->name, 'role_name' => $user->role?->name, 'team_name' => $user->teamName(),
                'events_served' => $mine->pluck('event_id')->unique()->count(),
                'event_hours' => $this->round($mine->sum(fn (Assignment $a) => $this->assignmentHours($a))),
                'routine_hours' => $this->round($sessions->sum(fn (DutySession $s) => $this->sessionHours($s))),
                'reports' => $data['site']->filter(fn (SiteReport $r) => $r->assignment->user_id === $id)->count()
                    + $data['emergencies']->where('user_id', $id)->count(),
            ]);
        }

        $weekOf = fn (CarbonInterface $t) => $t->setTimezone(self::TIMEZONE)->startOfWeek()->toDateString();
        $weeks = [];
        foreach ($assignments as $a) {
            $w = $weekOf($a->duty_started_at ?? $a->event->starts_at);
            $weeks[$w]['event_hours'] = ($weeks[$w]['event_hours'] ?? 0) + $this->assignmentHours($a);
        }
        foreach ($data['sessions'] as $s) {
            $w = $weekOf($s->started_at);
            $weeks[$w]['routine_hours'] = ($weeks[$w]['routine_hours'] ?? 0) + $this->sessionHours($s);
        }
        ksort($weeks);

        return [
            'period' => ['from' => $from, 'to' => $to],
            'totals' => [
                'people_active' => $people->count(),
                'events_held' => $assignments->pluck('event_id')->unique()->count(),
                'event_hours' => $this->round($assignments->sum(fn (Assignment $a) => $this->assignmentHours($a))),
                'routine_hours' => $this->round($data['sessions']->sum(fn (DutySession $s) => $this->sessionHours($s))),
                'site_reports' => $data['site']->count(),
                'emergency_reports' => $data['emergencies']->count(),
                'memos_published' => Memo::query()->where('posted_at', '>=', $start)->where('posted_at', '<', $end)->count(),
                'assignments' => $allAssignments->count(),
                'acknowledged_rate' => $allAssignments->isEmpty() ? null
                    : round($allAssignments->whereNotNull('acknowledged_at')->count() / $allAssignments->count(), 3),
            ],
            'by_week' => collect($weeks)->map(fn (array $w, string $week) => [
                'week_start' => $week,
                'event_hours' => $this->round($w['event_hours'] ?? 0),
                'routine_hours' => $this->round($w['routine_hours'] ?? 0),
            ])->values()->all(),
            'by_duty_type' => $assignments->groupBy(fn (Assignment $a) => $a->dutyType->name ?? 'Other')
                ->map(fn (Collection $rows, string $name) => [
                    'name' => $name,
                    'people' => $rows->pluck('user_id')->unique()->count(),
                    'hours' => $this->round($rows->sum(fn (Assignment $a) => $this->assignmentHours($a))),
                ])->sortByDesc('hours')->values()->all(),
            'by_event_type' => $assignments->map(fn (Assignment $a) => $a->event)->unique('id')
                ->groupBy(fn (Event $e) => $e->typeLabel())
                ->map(fn (Collection $rows, string $name) => ['name' => $name, 'events' => $rows->count()])
                ->sortByDesc('events')->values()->all(),
            'people' => $people->sortByDesc(fn (array $p) => $p['event_hours'] + $p['routine_hours'])->values()->all(),
        ];
    }

    /**
     * @param  list<int>|null  $userIds  Null means everyone.
     * @return array{assignments: Collection<int, Assignment>, sessions: Collection<int, DutySession>, site: Collection<int, SiteReport>, emergencies: Collection<int, EmergencyReport>}
     */
    private function load(?array $userIds, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $assignments = Assignment::query()
            ->where('status', AssignmentStatus::Completed->value)
            ->when($userIds !== null, fn ($q) => $q->whereIn('user_id', $userIds))
            ->whereHas('event', fn ($q) => $q->where('status', '!=', EventStatus::Cancelled->value)
                ->where('starts_at', '>=', $start)->where('starts_at', '<', $end))
            ->with(['event.type', 'event.location:id,name', 'dutyType:id,name', 'requirement'])
            ->get();

        $sessions = DutySession::query()
            ->whereNotNull('ended_at')->where('started_at', '>=', $start)->where('started_at', '<', $end)
            ->when($userIds !== null, fn ($q) => $q->whereIn('user_id', $userIds))
            ->get();

        $site = SiteReport::query()
            ->whereIn('status', [ReportStatus::Submitted->value, ReportStatus::Late->value])
            ->where('submitted_at', '>=', $start)->where('submitted_at', '<', $end)
            ->when($userIds !== null, fn ($q) => $q->whereHas('assignment', fn ($a) => $a->whereIn('user_id', $userIds)))
            ->with('assignment.event:id,title')->get();

        $emergencies = EmergencyReport::query()
            ->where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->when($userIds !== null, fn ($q) => $q->whereIn('user_id', $userIds))
            ->with('event:id,title')->get();

        return compact('assignments', 'sessions', 'site', 'emergencies');
    }

    /**
     * Counted hours never go past the planned shift. A duty someone forgot to end would
     * otherwise count for days.
     */
    private function assignmentHours(Assignment $a): float
    {
        // requirement_id is nullable for assignments made before shifts existed.
        $req = $a->requirement_id !== null ? $a->requirement : null;
        $from = $req !== null ? $req->shift_starts_at : $a->event->starts_at;
        $to = $req !== null ? $req->shift_ends_at : $a->event->ends_at;
        $planned = max(0, $from->diffInMinutes($to, true)) / 60;
        if ($planned <= 0) {
            $planned = self::MAX_HOURS_WITHOUT_SHIFT;
        }

        if ($a->duty_started_at !== null && $a->duty_ended_at !== null) {
            return min($planned, max(0, $a->duty_started_at->diffInMinutes($a->duty_ended_at, true)) / 60);
        }

        return $planned;
    }

    /** Routine duty has no shift, so a session counts for at most 12 hours. */
    private function sessionHours(DutySession $s): float
    {
        return $s->ended_at === null ? 0.0
            : min(self::MAX_HOURS_WITHOUT_SHIFT, max(0, $s->started_at->diffInMinutes($s->ended_at, true)) / 60);
    }

    private function round(float|int $hours): float
    {
        return round((float) $hours, 1);
    }
}
