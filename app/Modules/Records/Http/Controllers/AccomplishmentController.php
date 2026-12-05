<?php

declare(strict_types=1);

namespace App\Modules\Records\Http\Controllers;

use App\Modules\Personnel\Models\User;
use App\Modules\Records\Contracts\AuditLogger;
use App\Modules\Records\Services\AccomplishmentReportDocx;
use App\Modules\Records\Services\AccomplishmentSummary;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Accomplishment summaries for the accomplishment report. A person reads only their own. Reading
 * another person or the whole office needs `accomplishments.view_all`, and each read is audited.
 */
class AccomplishmentController
{
    public function me(Request $request, AccomplishmentSummary $summary): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->hasPermission('profile.own'), 403);
        [$from, $to] = $this->period($request);

        return response()->json(['data' => $summary->forPerson($user, $from, $to)]);
    }

    public function meDocx(Request $request, AccomplishmentSummary $summary, AccomplishmentReportDocx $docx): Response
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->hasPermission('profile.own'), 403);
        [$from, $to] = $this->period($request);
        $data = $summary->forPerson($user, $from, $to);

        return $this->download($docx, $data);
    }

    public function personDocx(Request $request, string $person, AccomplishmentSummary $summary, AccomplishmentReportDocx $docx, AuditLogger $audit): Response
    {
        $this->authorizeAll($request);
        $target = User::query()->where('public_code', $person)->firstOrFail();
        [$from, $to] = $this->period($request);
        $audit->log('accomplishments.exported', $target, $target->id, ['scope' => 'person', 'format' => 'docx', 'from' => $from, 'to' => $to]);

        return $this->download($docx, $summary->forPerson($target, $from, $to));
    }

    /** @param array<string, mixed> $data */
    private function download(AccomplishmentReportDocx $docx, array $data): Response
    {
        return response($docx->render($data), 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition' => 'attachment; filename="'.$docx->filename($data).'"',
        ]);
    }

    public function person(Request $request, string $person, AccomplishmentSummary $summary, AuditLogger $audit): JsonResponse
    {
        $this->authorizeAll($request);
        $target = User::query()->where('public_code', $person)->firstOrFail();
        [$from, $to] = $this->period($request);
        $audit->log('accomplishments.viewed', $target, $target->id, ['scope' => 'person', 'from' => $from, 'to' => $to]);

        return response()->json(['data' => $summary->forPerson($target, $from, $to)]);
    }

    public function office(Request $request, AccomplishmentSummary $summary, AuditLogger $audit): JsonResponse
    {
        $this->authorizeAll($request);
        [$from, $to] = $this->period($request);
        $audit->log('accomplishments.viewed', 'accomplishment', null, ['scope' => 'office', 'from' => $from, 'to' => $to]);

        return response()->json(['data' => $summary->forOffice($from, $to)]);
    }

    public function officeCsv(Request $request, AccomplishmentSummary $summary, AuditLogger $audit): StreamedResponse
    {
        $this->authorizeAll($request);
        abort_unless($request->user()?->hasPermission('data.export'), 403);
        [$from, $to] = $this->period($request);
        $audit->log('accomplishments.exported', 'accomplishment', null, ['scope' => 'office', 'from' => $from, 'to' => $to]);
        $people = $summary->forOffice($from, $to)['people'];

        return response()->streamDownload(function () use ($people) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Name', 'Role', 'Team', 'Events served', 'Event hours', 'Routine hours', 'Total hours', 'Reports'], ',', '"', '');
            foreach ($people as $p) {
                fputcsv($out, array_map(fn ($v) => $this->safe($v), [
                    $p['name'], $p['role_name'], $p['team_name'], $p['events_served'], $p['event_hours'], $p['routine_hours'],
                    round($p['event_hours'] + $p['routine_hours'], 1), $p['reports'],
                ]), ',', '"', '');
            }
            fclose($out);
        }, "accomplishments-{$from}-to-{$to}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function authorizeAll(Request $request): void
    {
        abort_unless($request->user()?->hasPermission('accomplishments.view_all'), 403);
    }

    /** Keeps a cell from running as a spreadsheet formula. */
    private function safe(mixed $value): mixed
    {
        return is_string($value) && preg_match('/^[=+\-@\t\r]/', $value) ? "'".$value : $value;
    }

    /** @return array{0: string, 1: string} Dates as Y-m-d. Defaults to the current month in Manila. */
    private function period(Request $request): array
    {
        $f = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $now = CarbonImmutable::now(AccomplishmentSummary::TIMEZONE);
        $from = $f['from'] ?? $now->startOfMonth()->toDateString();
        $to = $f['to'] ?? $now->endOfMonth()->toDateString();
        abort_if(CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to)) > AccomplishmentSummary::MAX_DAYS, 422, 'Pick a period of one year or less.');

        return [$from, $to];
    }
}
