<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Enums;

/** Who or what ended a routine duty. Kept on the row and in the audit trail. */
enum DutySessionEndSource: string
{
    /** The person tapped End duty. */
    case User = 'user';
    /** Still open after the time limit (config duty.routine_max_hours). */
    case System = 'system';
    /** An admin ended it from the live map. */
    case Admin = 'admin';
    /** The person started an event duty, which ends routine duty. */
    case Switched = 'switched';
    /** The person withdrew location consent. */
    case Withdrawn = 'withdrawn';
}
