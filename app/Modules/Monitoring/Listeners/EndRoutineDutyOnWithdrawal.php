<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Listeners;

use App\Modules\Monitoring\Enums\DutySessionEndSource;
use App\Modules\Monitoring\Services\RoutineDuty;
use App\Modules\Records\Events\LocationConsentWithdrawn;

/** Without location consent nobody may be on routine duty, so withdrawing it ends the open one. */
class EndRoutineDutyOnWithdrawal
{
    public function __construct(private readonly RoutineDuty $duty) {}

    public function handle(LocationConsentWithdrawn $event): void
    {
        $this->duty->endFor($event->user, DutySessionEndSource::Withdrawn);
    }
}
