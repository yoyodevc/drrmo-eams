<?php

declare(strict_types=1);

namespace App\Modules\Monitoring;

use App\Modules\Monitoring\Console\AutoEndDuty;
use App\Modules\Monitoring\Console\CreateReportSlots;
use App\Modules\Monitoring\Console\EscalateEmergencies;
use App\Modules\Monitoring\Console\MarkMissedReports;
use App\Modules\Monitoring\Console\MarkOverdueReports;
use App\Modules\Monitoring\Console\PrunePhotos;
use App\Modules\Monitoring\Console\PurgePings;
use App\Modules\Monitoring\Console\RemindEmergencies;
use App\Modules\Monitoring\Listeners\EndRoutineDutyOnWithdrawal;
use App\Modules\Monitoring\Models\EmergencyReport;
use App\Modules\Monitoring\Models\SiteReport;
use App\Modules\Monitoring\Policies\EmergencyReportPolicy;
use App\Modules\Monitoring\Policies\SiteReportPolicy;
use App\Modules\Records\Events\LocationConsentWithdrawn;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class MonitoringServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(SiteReport::class, SiteReportPolicy::class);
        Gate::policy(EmergencyReport::class, EmergencyReportPolicy::class);
        Event::listen(LocationConsentWithdrawn::class, EndRoutineDutyOnWithdrawal::class);
        // Emergencies are rare. 10 a minute per person only stops a stuck retry loop.
        RateLimiter::for('emergency-submit', fn (Request $request) => Limit::perMinute(10)
            ->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));
        // 6 report uploads a minute per person (docs/SECURITY_AND_PRIVACY.md section 6).
        RateLimiter::for('report-submit', fn (Request $request) => Limit::perMinute(6)
            ->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip()))
            ->response(fn () => response()->json(['message' => 'Too many reports sent. Try again in a minute.', 'code' => 'too_many_reports'], 429)));

        if ($this->app->runningInConsole()) {
            $this->commands([AutoEndDuty::class, CreateReportSlots::class, EscalateEmergencies::class, MarkMissedReports::class, MarkOverdueReports::class, RemindEmergencies::class, PurgePings::class, PrunePhotos::class]);
            $this->callAfterResolving(Schedule::class, function (Schedule $schedule) {
                $schedule->command('monitoring:auto-end-duty')->everyFiveMinutes();
                // Every minute, so the reminders 15 minutes before and at the due time are on time.
                $schedule->command('monitoring:create-report-slots')->everyMinute();
                $schedule->command('monitoring:mark-overdue-reports')->everyFiveMinutes();
                $schedule->command('monitoring:mark-missed-reports')->everyFiveMinutes();
                $schedule->command('monitoring:remind-emergencies')->everyMinute();
                $schedule->command('monitoring:escalate-emergencies')->everyMinute();
                $schedule->command('monitoring:purge-pings')->dailyAt('02:00');
                $schedule->command('monitoring:prune-photos')->dailyAt('02:45');
            });
        }

        Route::middleware(['api', 'auth:api'])->prefix('api')->group(__DIR__.'/routes.php');
    }
}
