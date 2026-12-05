<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Http\Controllers;

use App\Modules\Events\Models\CampusLocation;
use App\Modules\Monitoring\Enums\DutySessionEndSource;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Services\RoutineDuty;
use App\Modules\Personnel\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Routine duty (a person on duty without an event). The person starts and ends their own, never
 * someone else's. Needs `duty.routine` and `location.send_own`. An admin who can see the map may end
 * someone's routine duty, for example when they forgot.
 */
class RoutineDutyController
{
    /** The open session, or null. */
    public function show(Request $request, RoutineDuty $duty): JsonResponse
    {
        $user = $this->allowed($request);
        $open = $duty->open($user);

        return response()->json(['data' => [
            'session' => $open === null ? null : RoutineDuty::row($open),
            'max_hours' => RoutineDuty::maxHours(),
        ]]);
    }

    public function start(Request $request, RoutineDuty $duty): JsonResponse
    {
        $user = $this->allowed($request);
        // The app sends no post (people move around on routine duty). A post stays optional here.
        $data = $request->validate(['post_id' => ['nullable', 'string', 'max:32']]);

        $post = null;
        if (! empty($data['post_id'])) {
            $post = CampusLocation::query()->where('public_code', $data['post_id'])->where('active', true)->first();
            abort_if($post === null, 422, 'That post is not in the list.');
        }

        return response()->json(['data' => RoutineDuty::row($duty->start($user, $post))], 201);
    }

    public function end(Request $request, RoutineDuty $duty): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $open = $duty->open($user);
        abort_if($open === null, 422, 'You are not on routine duty.');

        return response()->json(['data' => RoutineDuty::row($duty->end($open, DutySessionEndSource::User))]);
    }

    /** An admin ends someone's routine duty from the map. Audited with source "admin". */
    public function adminEnd(Request $request, DutySession $dutySession, RoutineDuty $duty): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->hasPermission('location.view'), 403);
        abort_unless($dutySession->isOpen(), 422, 'This routine duty has already ended.');

        return response()->json(['data' => RoutineDuty::row($duty->end($dutySession, DutySessionEndSource::Admin))]);
    }

    private function allowed(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(RoutineDuty::allowed($user), 403);

        return $user;
    }
}
