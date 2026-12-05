<?php

declare(strict_types=1);

use App\Modules\Access\Enums\Role as RoleCode;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Models\EmergencyReport;
use App\Modules\Monitoring\Models\SiteReport;
use App\Modules\Personnel\Models\User;
use App\Modules\Records\Models\AuditLog;
use Carbon\CarbonImmutable;

require_once __DIR__.'/../Monitoring/reportHelpers.php';

beforeEach(function () {
    $this->withHeaders(['Referer' => 'http://localhost', 'X-Requested-With' => 'XMLHttpRequest']);
    $this->seed();
    $this->travelTo(CarbonImmutable::parse('2026-11-20 10:00:00'));
});

function period(): string
{
    return 'from=2026-11-01&to=2026-11-30';
}

function doneDuty(User $user, string $start, float $hours, string $status = 'completed'): void
{
    $a = reportAssignment($user, $start, $hours, $status);
    $a->update(['duty_started_at' => CarbonImmutable::parse($start), 'duty_ended_at' => CarbonImmutable::parse($start)->addMinutes((int) ($hours * 60)), 'acknowledged_at' => now()]);
}

it('sums a person\'s own hours, duty types, routine duty and reports', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    doneDuty($marshal, '2026-11-10 00:00:00', 4);
    doneDuty($marshal, '2026-11-12 00:00:00', 2.5);
    doneDuty($marshal, '2026-11-14 00:00:00', 6, 'cancelled');
    doneDuty($marshal, '2026-10-30 00:00:00', 3);
    DutySession::query()->create(['user_id' => $marshal->id, 'started_at' => '2026-11-15 00:00:00', 'ended_at' => '2026-11-15 03:00:00']);
    DutySession::query()->create(['user_id' => $marshal->id, 'started_at' => '2026-11-16 00:00:00']);
    $done = reportAssignment($marshal, '2026-11-18 00:00:00', 2, 'completed');
    SiteReport::query()->create(['assignment_id' => $done->id, 'due_at' => '2026-11-18 01:00:00', 'status' => 'submitted', 'submitted_at' => '2026-11-18 01:00:00']);
    SiteReport::query()->create(['assignment_id' => $done->id, 'due_at' => '2026-11-18 02:00:00', 'status' => 'missed']);
    EmergencyReport::query()->create(['assignment_id' => $done->id, 'event_id' => $done->event_id, 'user_id' => $marshal->id, 'client_id' => 'abcd1234', 'type' => 'fire', 'status' => 'sent']);

    $res = $this->withAuthCookies(loginCookies($marshal))->getJson('/api/accomplishments/me?'.period())->assertOk();
    $res->assertJsonPath('data.totals.events_served', 3)->assertJsonPath('data.totals.event_hours', 8.5)
        ->assertJsonPath('data.totals.routine_sessions', 1)->assertJsonPath('data.totals.routine_hours', 3)
        ->assertJsonPath('data.totals.total_hours', 11.5)->assertJsonPath('data.totals.site_reports', 1)
        ->assertJsonPath('data.totals.emergency_reports', 1)->assertJsonCount(3, 'data.events');
    expect(AuditLog::query()->where('action', 'accomplishments.viewed')->count())->toBe(0);
});

it('lets an admin read one person and the office, and audits both', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    $volunteer = User::factory()->role(RoleCode::Volunteer)->create();
    doneDuty($marshal, '2026-11-10 00:00:00', 4);
    doneDuty($volunteer, '2026-11-11 00:00:00', 2);
    $admin = User::factory()->role(RoleCode::Admin)->create();
    $as = $this->withAuthCookies(loginCookies($admin));

    $as->getJson("/api/accomplishments/people/{$marshal->public_code}?".period())->assertOk()->assertJsonPath('data.totals.event_hours', 4);
    $as->getJson('/api/accomplishments/office?'.period())->assertOk()
        ->assertJsonPath('data.totals.people_active', 2)->assertJsonPath('data.totals.event_hours', 6)
        ->assertJsonPath('data.totals.events_held', 2)->assertJsonCount(2, 'data.people');
    $as->get('/api/accomplishments/office.csv?'.period())->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    expect(AuditLog::query()->where('action', 'accomplishments.viewed')->count())->toBe(2)
        ->and(AuditLog::query()->where('action', 'accomplishments.exported')->count())->toBe(1);
});

it('keeps other people and the office from non admins', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    $other = User::factory()->role(RoleCode::Volunteer)->create();
    $as = $this->withAuthCookies(loginCookies($marshal));

    $as->getJson("/api/accomplishments/people/{$other->public_code}?".period())->assertForbidden();
    $as->getJson('/api/accomplishments/office?'.period())->assertForbidden();
    $as->get('/api/accomplishments/office.csv?'.period())->assertForbidden();
});

it('rejects a bad or too long period', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    $as = $this->withAuthCookies(loginCookies($marshal));

    $as->getJson('/api/accomplishments/me?from=2026-11-30&to=2026-11-01')->assertUnprocessable();
    $as->getJson('/api/accomplishments/me?from=2024-01-01&to=2026-11-01')->assertUnprocessable();
});

it('caps a duty left running at its shift, and a routine session at 12 hours', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    $a = reportAssignment($marshal, '2026-11-10 00:00:00', 4, 'completed');
    $a->update(['duty_started_at' => '2026-11-10 00:00:00', 'duty_ended_at' => '2026-11-18 00:00:00']);
    DutySession::query()->create(['user_id' => $marshal->id, 'started_at' => '2026-11-15 00:00:00', 'ended_at' => '2026-11-17 00:00:00']);

    $this->withAuthCookies(loginCookies($marshal))->getJson('/api/accomplishments/me?'.period())->assertOk()
        ->assertJsonPath('data.totals.event_hours', 4)->assertJsonPath('data.totals.routine_hours', 12);
});

it('lists the office work of an admin, in their summary and Word report', function () {
    $admin = User::factory()->role(RoleCode::Admin)->create();
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    $a = reportAssignment($marshal, '2026-11-12 00:00:00', 2, 'completed');
    $a->event->update(['created_by' => $admin->id]);
    $a->update(['assigned_by' => $admin->id]);
    $as = $this->withAuthCookies(loginCookies($admin));

    $as->getJson('/api/accomplishments/me?'.period())->assertOk()->assertJsonCount(2, 'data.office_work');
    $res = $as->get('/api/accomplishments/me/report.docx?'.period())->assertOk();
    $file = tempnam(sys_get_temp_dir(), 'ar');
    file_put_contents($file, $res->getContent());
    $zip = new ZipArchive;
    $zip->open($file);
    expect($zip->getFromName('word/document.xml'))->toContain('Set up the event')->toContain('Assigned 1 person to');
    $zip->close();
    unlink($file);
});

it('downloads an editable Word report with Monday to Saturday weeks and the Director as signatory', function () {
    $marshal = User::factory()->role(RoleCode::Marshal)->create();
    doneDuty($marshal, '2026-11-10 00:00:00', 4);
    $as = $this->withAuthCookies(loginCookies($marshal));

    $res = $as->get('/api/accomplishments/me/report.docx?'.period())->assertOk();
    $res->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    $file = tempnam(sys_get_temp_dir(), 'ar');
    file_put_contents($file, $res->getContent());
    $zip = new ZipArchive;
    $zip->open($file);
    $xml = $zip->getFromName('word/document.xml');
    expect($xml)->toContain('Assigned to ')->toContain(' duty at ')->not->toContain('Served as')
        ->toContain('November 9-14, 2026')->toContain('November 30, 2026')->toContain('Director, DRRMO-ZPPSU')
        ->toContain('ATTACHMENTS')->not->toContain('{{BODY}}');
    expect($zip->getFromName('word/header1.xml'))->toContain('PERSONNEL ACCOMPLISHMENT REPORT');
    expect($xml)->not->toContain(' hrs')->not->toContain('HOURS');
    expect($zip->getFromName('docProps/core.xml'))->toContain("<dc:creator>{$marshal->name}</dc:creator>");
    expect($zip->getFromName('word/_rels/header1.xml.rels'))->toContain('drrmo-logo.png');
    $zip->close();
    unlink($file);

    $other = User::factory()->role(RoleCode::Volunteer)->create();
    $as->get("/api/accomplishments/people/{$other->public_code}/report.docx?".period())->assertForbidden();
});
