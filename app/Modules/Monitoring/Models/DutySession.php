<?php

declare(strict_types=1);

namespace App\Modules\Monitoring\Models;

use App\Modules\Events\Models\CampusLocation;
use App\Modules\Monitoring\Enums\DutySessionEndSource;
use App\Modules\Personnel\Models\User;
use App\Support\HasPublicCode;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A routine duty: a person on duty without an event, for example a daily gate post. Pings and
 * emergencies belong to it the way they belong to an assignment on event duty.
 *
 * @property int $user_id
 * @property int|null $campus_location_id
 * @property CarbonImmutable|Carbon $started_at
 * @property CarbonImmutable|Carbon|null $ended_at
 * @property DutySessionEndSource|null $end_source
 * @property string $public_code
 */
class DutySession extends Model
{
    use HasPublicCode;

    protected $fillable = ['user_id', 'campus_location_id', 'started_at', 'ended_at', 'end_source'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['started_at' => 'datetime', 'ended_at' => 'datetime', 'end_source' => DutySessionEndSource::class];
    }

    /** @param Builder<DutySession> $query */
    public function scopeOpen(Builder $query): void
    {
        $query->whereNull('ended_at');
    }

    public function isOpen(): bool
    {
        return $this->ended_at === null;
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<CampusLocation, $this> */
    public function post(): BelongsTo
    {
        return $this->belongsTo(CampusLocation::class, 'campus_location_id');
    }
}
