<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Http\Controllers;

use App\Modules\Events\Enums\AssignmentStatus;
use App\Modules\Events\Models\Assignment;
use App\Modules\Monitoring\Http\Requests\StorePingsRequest;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Services\PingWriter;
use App\Modules\Personnel\Models\User;
use App\Modules\Records\Contracts\ConsentChecker;
use App\Modules\Records\Enums\ConsentPurpose;
use Illuminate\Http\JsonResponse;

/** The person on duty uploads their own location points, live or queued while offline. */
class PingController
{
    public function store(StorePingsRequest $request, Assignment $assignment, ConsentChecker $consent, PingWriter $writer): JsonResponse
    {
        $user = $this->sender($request, $assignment->user_id, $consent);

        // Points queued offline may arrive after the duty ended, so a completed duty still accepts them.
        $started = $assignment->duty_started_at;
        abort_unless($started !== null && in_array($assignment->status, [AssignmentStatus::OnDuty, AssignmentStatus::Completed], true), 422, 'You are not on duty for this assignment.');

        return $this->respond($writer->store(['assignment_id' => $assignment->id], $started, $assignment->duty_ended_at, $this->points($request)));
    }

    /** The same for a routine duty. An ended session still takes points captured before it ended. */
    public function storeForSession(StorePingsRequest $request, DutySession $dutySession, ConsentChecker $consent, PingWriter $writer): JsonResponse
    {
        $this->sender($request, $dutySession->user_id, $consent);

        return $this->respond($writer->store(['duty_session_id' => $dutySession->id], $dutySession->started_at, $dutySession->ended_at, $this->points($request)));
    }

    private function sender(StorePingsRequest $request, int $ownerId, ConsentChecker $consent): User
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($ownerId === $user->id && $user->hasPermission('location.send_own'), 403);
        abort_unless($consent->has($user, ConsentPurpose::LocationTracking), 422, 'Location consent is needed to share your location.');

        return $user;
    }

    /** @return array<int, array{lat: numeric, lng: numeric, accuracy_m?: numeric|null, captured_at: string}> */
    private function points(StorePingsRequest $request): array
    {
        /** @var array<int, array{lat: numeric, lng: numeric, accuracy_m?: numeric|null, captured_at: string}> $points */
        $points = $request->validated('points');

        return $points;
    }

    /** @param array{accepted: int, rejected: int} $result */
    private function respond(array $result): JsonResponse
    {
        return response()->json(['data' => $result]);
    }
}
