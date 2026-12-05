<?php

declare(strict_types=1);

use App\Modules\Access\Enums\Role as RoleCode;
use App\Modules\Events\Models\Assignment;
use App\Modules\Events\Models\CampusLocation;
use App\Modules\Events\Models\DutyType;
use App\Modules\Events\Models\Event;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Models\EmergencyReport;
use App\Modules\Monitoring\Models\LocationPing;
use App\Modules\Personnel\Models\User;
use App\Modules\Records\Enums\ConsentPurpose;
use App\Modules\Records\Models\AuditLog;
use App\Modules\Records\Models\ConsentRecord;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->withHeaders(['Referer' => 'http://localhost', 'X-Requested-With' => 'XMLHttpRequest']);
    $this->seed();
    $this->travelTo(now()->startOfHour());
});

function routineMarshal(array $attributes = []): User
{
    $user = User::factory()->role(RoleCode::Marshal)->create($attributes);
    ConsentRecord::query()->create(['user_id' => $user->id, 'purpose' => ConsentPurpose::LocationTracking, 'notice_version' => 'v1', 'consented_at' => now()]);

    return $user;
}

/** @return array{lat: float, lng: float, accuracy_m: int, captured_at: string} */
function routinePoint(string $at = 'now'): array
{
    return ['lat' => 6.91371, 'lng' => 122.05938, 'accuracy_m' => 9, 'captured_at' => now()->modify($at)->toIso8601String()];
}

function eventDutyFor(User $user, array $over = []): Assignment
{
    $event = Event::factory()->create(['status' => 'published', 'title' => 'Foundation Day', 'starts_at' => now()->addMinutes(10), 'ends_at' => now()->addHours(4)]);
    $req = $event->requirements()->create([
        'duty_type_id' => DutyType::query()->firstOrFail()->id, 'role' => 'marshal', 'headcount' => 1,
        'shift_starts_at' => $event->starts_at, 'shift_ends_at' => $event->ends_at,
    ]);

    return $req->assignments()->create(['event_id' => $event->id, 'user_id' => $user->id, 'duty_type_id' => $req->duty_type_id, ...$over]);
}

it('starts routine duty at a post, takes pings and ends it, auditing both', function () {
    $user = routineMarshal();
    $post = CampusLocation::query()->firstOrFail();
    $cookies = loginCookies($user);

    withAuthCookies($cookies)->getJson('/api/me/duty-session')->assertOk()
        ->assertJsonPath('data.session', null)->assertJsonPath('data.max_hours', 12);

    $id = withAuthCookies($cookies)->postJson('/api/me/duty-session/start', ['post_id' => $post->public_code])
        ->assertCreated()->assertJsonPath('data.post.name', $post->name)->json('data.id');

    withAuthCookies($cookies)->postJson("/api/me/duty-sessions/{$id}/pings", ['points' => [routinePoint('-10 seconds'), routinePoint()]])
        ->assertOk()->assertJsonPath('data.accepted', 2);
    $session = DutySession::query()->where('public_code', $id)->firstOrFail();
    expect(LocationPing::query()->where('duty_session_id', $session->id)->whereNull('assignment_id')->count())->toBe(2);

    withAuthCookies($cookies)->getJson('/api/me/duty-session')->assertJsonPath('data.session.id', $id);
    withAuthCookies($cookies)->postJson('/api/me/duty-session/end')->assertOk()->assertJsonPath('data.end_source', 'user');

    expect($session->fresh()->ended_at)->not->toBeNull()
        ->and(AuditLog::query()->whereIn('action', ['duty_session.started', 'duty_session.ended'])->count())->toBe(2);
    withAuthCookies($cookies)->postJson('/api/me/duty-session/end')->assertUnprocessable();
});

it('forbids routine duty for roles without duty.routine', function (RoleCode $role) {
    $user = User::factory()->role($role)->create();
    ConsentRecord::query()->create(['user_id' => $user->id, 'purpose' => ConsentPurpose::LocationTracking, 'notice_version' => 'v1', 'consented_at' => now()]);
    $cookies = loginCookies($user);

    withAuthCookies($cookies)->getJson('/api/me/duty-session')->assertForbidden();
    withAuthCookies($cookies)->postJson('/api/me/duty-session/start')->assertForbidden();
    expect(DutySession::query()->count())->toBe(0);
})->with([RoleCode::Volunteer, RoleCode::Coordinator, RoleCode::Admin]);

it('needs location consent and active status to start', function () {
    $noConsent = User::factory()->role(RoleCode::Marshal)->create();
    withAuthCookies(loginCookies($noConsent))->postJson('/api/me/duty-session/start')->assertUnprocessable()
        ->assertJsonPath('message', 'Location consent is needed to start duty.');

    $inactive = routineMarshal(['status' => 'inactive']);
    withAuthCookies(loginCookies($inactive))->postJson('/api/me/duty-session/start')->assertUnprocessable();
    expect(DutySession::query()->count())->toBe(0);
});

it('refuses a second routine duty and routine duty while on event duty', function () {
    $user = routineMarshal();
    $cookies = loginCookies($user);

    withAuthCookies($cookies)->postJson('/api/me/duty-session/start')->assertCreated();
    withAuthCookies($cookies)->postJson('/api/me/duty-session/start')->assertUnprocessable()
        ->assertJsonPath('message', 'You are already on routine duty.');
    expect(DutySession::query()->where('user_id', $user->id)->count())->toBe(1);

    $busy = routineMarshal();
    eventDutyFor($busy, ['status' => 'on_duty', 'duty_started_at' => now()]);
    withAuthCookies(loginCookies($busy))->postJson('/api/me/duty-session/start')->assertUnprocessable()
        ->assertJsonPath('message', 'You are already on duty for Foundation Day. End it first.');
});

it('ends routine duty when the person starts event duty', function () {
    $user = routineMarshal();
    $cookies = loginCookies($user);
    withAuthCookies($cookies)->postJson('/api/me/duty-session/start')->assertCreated();
    $assignment = eventDutyFor($user);

    withAuthCookies($cookies)->postJson("/api/me/assignments/{$assignment->public_code}/start-duty")->assertOk();

    $session = DutySession::query()->where('user_id', $user->id)->firstOrFail();
    expect($session->ended_at)->not->toBeNull()->and($session->end_source?->value)->toBe('switched');
});

it('auto ends routine duty after 12 hours', function () {
    $due = DutySession::query()->create(['user_id' => routineMarshal()->id, 'started_at' => now()->subHours(12)->subMinute()]);
    $notYet = DutySession::query()->create(['user_id' => routineMarshal()->id, 'started_at' => now()->subHours(11)]);

    Artisan::call('monitoring:auto-end-duty');

    expect($due->fresh()->end_source?->value)->toBe('system')
        ->and($notYet->fresh()->ended_at)->toBeNull()
        ->and(AuditLog::query()->where('action', 'duty_session.ended')->firstOrFail()->meta['source'])->toBe('system');
});

it('ends routine duty when location consent is withdrawn', function () {
    $user = routineMarshal();
    $cookies = loginCookies($user);
    withAuthCookies($cookies)->postJson('/api/me/duty-session/start')->assertCreated();

    withAuthCookies($cookies)->deleteJson('/api/consent/location')->assertNoContent();

    expect(DutySession::query()->where('user_id', $user->id)->firstOrFail()->end_source?->value)->toBe('withdrawn');
});

it('keeps routine pings away from other people and outside the duty window', function () {
    $owner = routineMarshal();
    $session = DutySession::query()->create(['user_id' => $owner->id, 'started_at' => now()->subMinutes(5)]);
    $other = routineMarshal();

    withAuthCookies(loginCookies($other))->postJson("/api/me/duty-sessions/{$session->public_code}/pings", ['points' => [routinePoint()]])->assertForbidden();
    withAuthCookies(loginCookies($owner))->postJson("/api/me/duty-sessions/{$session->public_code}/pings", ['points' => [routinePoint('-1 hour')]])->assertUnprocessable();
    withAuthCookies(loginCookies($owner))->postJson("/api/me/duty-sessions/{$session->id}/pings", ['points' => [routinePoint()]])->assertNotFound();
    expect(LocationPing::query()->count())->toBe(0);
});

it('lets an admin see routine duty on the map, filter it, draw its trail and end it', function () {
    $user = routineMarshal(['first_name' => 'Rhea']);
    $session = DutySession::query()->create(['user_id' => $user->id, 'started_at' => now()->subMinutes(10), 'campus_location_id' => CampusLocation::query()->firstOrFail()->id]);
    LocationPing::query()->create(['duty_session_id' => $session->id, 'latitude' => 6.9137, 'longitude' => 122.0593, 'captured_at' => now()->subMinutes(1), 'received_at' => now()]);
    $eventPerson = routineMarshal();
    eventDutyFor($eventPerson, ['status' => 'on_duty', 'duty_started_at' => now()]);
    $admin = User::factory()->role(RoleCode::Admin)->create();
    $cookies = loginCookies($admin);

    $all = withAuthCookies($cookies)->getJson('/api/map/latest')->assertOk()->json('data.people');
    expect(collect($all)->pluck('kind')->sort()->values()->all())->toBe(['event', 'routine']);

    withAuthCookies($cookies)->getJson('/api/map/latest?kind=routine')->assertOk()
        ->assertJsonCount(1, 'data.people')->assertJsonPath('data.people.0.id', $session->public_code)
        ->assertJsonPath('data.people.0.state', 'live')->assertJsonPath('data.people.0.post', CampusLocation::query()->firstOrFail()->name);
    withAuthCookies($cookies)->getJson('/api/map/latest?kind=event')->assertJsonCount(1, 'data.people')->assertJsonPath('data.people.0.kind', 'event');

    withAuthCookies($cookies)->getJson("/api/map/trail/session/{$session->public_code}")->assertOk()->assertJsonCount(1, 'data.points');
    expect(AuditLog::query()->where('action', 'location.trail_viewed')->where('entity', 'duty_session')->count())->toBe(1);

    withAuthCookies($cookies)->postJson("/api/duty-sessions/{$session->public_code}/end")->assertOk()->assertJsonPath('data.end_source', 'admin');
    withAuthCookies($cookies)->postJson("/api/duty-sessions/{$session->public_code}/end")->assertUnprocessable();
});

it('keeps the routine map, trail and admin end from people without location.view', function () {
    $user = routineMarshal();
    $session = DutySession::query()->create(['user_id' => $user->id, 'started_at' => now()]);
    $cookies = loginCookies(routineMarshal());

    withAuthCookies($cookies)->getJson('/api/map/latest?kind=routine')->assertForbidden();
    withAuthCookies($cookies)->getJson("/api/map/trail/session/{$session->public_code}")->assertForbidden();
    withAuthCookies($cookies)->postJson("/api/duty-sessions/{$session->public_code}/end")->assertForbidden();
    expect($session->fresh()->ended_at)->toBeNull();
});

it('sends an emergency from routine duty with the latest routine ping', function () {
    $user = routineMarshal();
    $session = DutySession::query()->create(['user_id' => $user->id, 'started_at' => now()->subMinutes(10)]);
    LocationPing::query()->create(['duty_session_id' => $session->id, 'latitude' => 6.9137, 'longitude' => 122.0593, 'captured_at' => now()->subMinute(), 'received_at' => now()]);

    withAuthCookies(loginCookies($user))->postJson("/api/me/duty-sessions/{$session->public_code}/emergencies", ['client_id' => 'routine-0001', 'type' => 'security'])
        ->assertCreated()->assertJsonPath('data.routine', true)->assertJsonPath('data.event', null);

    $report = EmergencyReport::query()->firstOrFail();
    expect($report->duty_session_id)->toBe($session->id)->and($report->assignment_id)->toBeNull()->and($report->event_id)->toBeNull()
        ->and($report->hasLocation())->toBeTrue();

    $admin = User::factory()->role(RoleCode::Admin)->create();
    withAuthCookies(loginCookies($admin))->getJson('/api/emergencies')->assertOk()->assertJsonPath('data.0.routine', true);
    withAuthCookies(loginCookies($admin))->getJson('/api/attention')->assertOk()->assertJsonPath('data.emergencies.0.routine', true);
});

it('refuses emergencies on someone else\'s or an ended routine duty', function () {
    $owner = routineMarshal();
    $open = DutySession::query()->create(['user_id' => $owner->id, 'started_at' => now()]);
    $ended = DutySession::query()->create(['user_id' => $owner->id, 'started_at' => now()->subHour(), 'ended_at' => now(), 'end_source' => 'user']);

    withAuthCookies(loginCookies(routineMarshal()))->postJson("/api/me/duty-sessions/{$open->public_code}/emergencies", ['client_id' => 'routine-0002', 'type' => 'fire'])->assertForbidden();
    withAuthCookies(loginCookies($owner))->postJson("/api/me/duty-sessions/{$ended->public_code}/emergencies", ['client_id' => 'routine-0003', 'type' => 'fire'])->assertForbidden();
    expect(EmergencyReport::query()->count())->toBe(0);
});

it('lets a ping or emergency belong to only one kind of duty', function () {
    $user = routineMarshal();
    $session = DutySession::query()->create(['user_id' => $user->id, 'started_at' => now()]);
    $assignment = eventDutyFor($user);

    expect(fn () => DB::table('location_pings')->insert(['assignment_id' => $assignment->id, 'duty_session_id' => $session->id, 'latitude' => 1, 'longitude' => 1, 'captured_at' => now(), 'received_at' => now()]))
        ->toThrow(QueryException::class)
        ->and(fn () => DB::table('location_pings')->insert(['latitude' => 1, 'longitude' => 1, 'captured_at' => now(), 'received_at' => now()]))
        ->toThrow(QueryException::class);
});
