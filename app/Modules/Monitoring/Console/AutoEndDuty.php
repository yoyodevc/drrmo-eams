<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Console;

use App\Modules\Events\Contracts\AssignmentLookup;
use App\Modules\Monitoring\Enums\DutySessionEndSource;
use App\Modules\Monitoring\Services\RoutineDuty;
use Illuminate\Console\Command;

/** Ends event duties still open 30 minutes after the shift end, and routine duties open past the time limit. */
class AutoEndDuty extends Command
{
    protected $signature = 'monitoring:auto-end-duty';

    protected $description = 'End event duties open 30 minutes past the shift end and routine duties open past the limit';

    public function handle(AssignmentLookup $lookup, RoutineDuty $routine): int
    {
        $due = $lookup->dueForAutoEnd(now());
        $due->each(fn ($assignment) => $lookup->endDuty($assignment, auto: true));
        $sessions = $routine->dueForAutoEnd(now());
        $sessions->each(fn ($session) => $routine->end($session, DutySessionEndSource::System));
        $this->info("Auto ended {$due->count()} duties and {$sessions->count()} routine duties.");

        return self::SUCCESS;
    }
}
