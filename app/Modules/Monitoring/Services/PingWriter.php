<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Services;

use App\Modules\Monitoring\Models\LocationPing;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Saves a batch of points for one duty, event or routine. Points outside the duty window (with a
 * small allowance for the phone's clock) are refused. Queued points may arrive after the duty ended,
 * so the window runs to the end time, not to now.
 */
class PingWriter
{
    /** Clock difference allowed between a phone and the server. */
    public const SKEW_MINUTES = 2;

    /**
     * @param  array{assignment_id?: int, duty_session_id?: int}  $parent
     * @param  array<int, array{lat: numeric, lng: numeric, accuracy_m?: numeric|null, captured_at: string}>  $points
     * @return array{accepted: int, rejected: int}
     */
    public function store(array $parent, CarbonInterface $started, ?CarbonInterface $ended, array $points): array
    {
        $now = now();
        $from = Carbon::instance($started)->subMinutes(self::SKEW_MINUTES);
        $limit = $now->copy()->addMinutes(self::SKEW_MINUTES);
        $to = $ended === null ? $limit : Carbon::instance($ended)->addMinutes(self::SKEW_MINUTES);
        $to = $to->gt($limit) ? $limit : $to;

        $rows = [];
        $rejected = 0;
        foreach ($points as $point) {
            $at = Carbon::parse($point['captured_at']);
            if ($at->lt($from) || $at->gt($to)) {
                $rejected++;

                continue;
            }
            $rows[] = [
                'assignment_id' => $parent['assignment_id'] ?? null,
                'duty_session_id' => $parent['duty_session_id'] ?? null,
                'latitude' => round((float) $point['lat'], 6),
                'longitude' => round((float) $point['lng'], 6),
                'accuracy_m' => isset($point['accuracy_m']) ? (int) round((float) $point['accuracy_m']) : null,
                'captured_at' => $at->utc()->format('Y-m-d H:i:s'),
                'received_at' => $now->copy()->utc()->format('Y-m-d H:i:s'),
            ];
        }

        abort_if($rows === [] && $rejected > 0, 422, 'No points fall inside your duty window.');
        if ($rows !== []) {
            LocationPing::query()->insert($rows);
        }

        return ['accepted' => count($rows), 'rejected' => $rejected];
    }
}
