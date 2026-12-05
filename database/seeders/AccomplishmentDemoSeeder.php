<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Access\Enums\Role as RoleCode;
use App\Modules\Events\Models\Assignment;
use App\Modules\Events\Models\CampusLocation;
use App\Modules\Events\Models\DutyRequirement;
use App\Modules\Events\Models\DutyType;
use App\Modules\Events\Models\Event;
use App\Modules\Monitoring\Models\DutySession;
use App\Modules\Monitoring\Models\EmergencyReport;
use App\Modules\Monitoring\Models\SiteReport;
use App\Modules\Personnel\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * One month (November 2026) of made-up duty history, so the accomplishment
 * summary screens and the Word report have something to show.
 * Run with: php artisan db:seed --class=AccomplishmentDemoSeeder
 * Never run this on a real server. Running it twice does nothing.
 */
class AccomplishmentDemoSeeder extends Seeder
{
    private const TZ = 'Asia/Manila';

    private const MARK = '[DEMO NOV]';

    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('AccomplishmentDemoSeeder must not run in production.');
        }
        if (Event::query()->where('title', 'like', self::MARK.'%')->exists()) {
            $this->command?->info('November demo data is already there.');

            return;
        }

        $this->call([DemoSeeder::class, DutyTypeSeeder::class, CampusLocationSeeder::class]);
        mt_srand(2026);

        $people = $this->people();
        $admin = User::query()->where('email', 'admin@example.test')->firstOrFail();
        $duty = DutyType::query()->pluck('id', 'name');
        $place = CampusLocation::query()->pluck('id', 'name');

        foreach ($this->events() as [$title, $type, $where, $day, $start, $hours, $duties]) {
            $starts = CarbonImmutable::parse("2026-11-{$day} {$start}", self::TZ);
            $ends = $starts->addMinutes((int) ($hours * 60));
            $event = Event::query()->create([
                'title' => self::MARK.' '.$title, 'event_type' => $type, 'campus_location_id' => $place[$where],
                'starts_at' => $starts->utc(), 'ends_at' => $ends->utc(), 'status' => 'completed', 'created_by' => $admin->id,
                'description' => 'Sample event for the accomplishment summary demo.',
            ]);

            $pool = $people;
            shuffle($pool);
            foreach ($duties as [$dutyName, $count]) {
                $req = DutyRequirement::query()->create([
                    'event_id' => $event->id, 'duty_type_id' => $duty[$dutyName], 'role' => 'volunteer',
                    'headcount' => $count, 'shift_starts_at' => $starts->utc(), 'shift_ends_at' => $ends->utc(),
                ]);
                foreach (array_splice($pool, 0, $count) as $person) {
                    $this->assign($event, $req, $person, $admin, $starts, $ends);
                }
            }
        }

        foreach ($people as $person) {
            $this->routineDuty($person, $place->values()->all());
        }

        $this->command?->info('Seeded November 2026 duty history for '.count($people).' people.');
    }

    /** @return list<User> */
    private function people(): array
    {
        $people = User::query()->whereIn('email', ['marshal@example.test', 'volunteer@example.test'])->get()->all();
        foreach ([
            ['Maria Clara', 'Santos', RoleCode::Marshal, 'ert'],
            ['Jose', 'Dela Cruz', RoleCode::Marshal, 'security'],
            ['Angelica', 'Reyes', RoleCode::Volunteer, 'first_aid'],
            ['Mark Anthony', 'Bautista', RoleCode::Volunteer, 'crowd_control'],
            ['Kristine', 'Mendoza', RoleCode::Volunteer, 'first_aid'],
            ['Rodel', 'Villanueva', RoleCode::Marshal, 'fire_suppression'],
            ['Jessa Mae', 'Garcia', RoleCode::Volunteer, 'cctv'],
            ['Ronaldo', 'Alcantara', RoleCode::Volunteer, 'ert'],
            ['Princess', 'Fernandez', RoleCode::Volunteer, 'crowd_control'],
            ['Arnel', 'Castillo', RoleCode::Marshal, 'security'],
        ] as [$first, $last, $role, $team]) {
            $email = Str::slug($first.' '.$last, '.').'@example.test';
            $people[] = User::query()->where('email', $email)->first()
                ?? User::factory()->role($role)->create(['first_name' => $first, 'last_name' => $last, 'email' => $email, 'team' => $team]);
        }

        return $people;
    }

    /** @return list<array{string, string, string, string, string, float, list<array{string, int}>}> */
    private function events(): array
    {
        return [
            ['Undas campus safety watch', 'other', 'Main gate', '02', '07:00', 9, [['Auxiliary to campus security', 3], ['Enforcement of campus policies', 2]]],
            ['Fire and earthquake drill, CICS', 'drill', 'Field', '05', '08:00', 4, [['Emergency responder', 3], ['Fire suppression', 2], ['Crowd control', 2]]],
            ['College of Engineering week opening', 'academic', 'Gymnasium', '07', '07:30', 6, [['Crowd control', 3], ['Emergency responder', 2]]],
            ['Intramurals opening parade', 'sports', 'Field', '10', '06:00', 8, [['Crowd control', 4], ['Emergency responder', 2], ['Auxiliary to campus security', 2]]],
            ['Intramurals basketball finals', 'sports', 'Gymnasium', '13', '13:00', 5, [['Crowd control', 3], ['Emergency responder', 2], ['CCTV monitoring and surveillance', 1]]],
            ['Linggo ng Kabataan cultural night', 'cultural', 'Gymnasium', '15', '17:00', 5, [['Crowd control', 3], ['Emergency responder', 2]]],
            ['Board exam review orientation', 'academic', 'Administration building', '18', '08:00', 4, [['Office work', 2], ['Enforcement of campus policies', 2]]],
            ['Nationwide simultaneous earthquake drill', 'drill', 'ZPPSU main campus', '20', '09:00', 3, [['Emergency responder', 4], ['Crowd control', 3], ['Fire suppression', 2]]],
            ['Maritime Education recognition rites', 'ceremony', 'Gymnasium', '22', '08:00', 5, [['Crowd control', 3], ['Emergency responder', 2]]],
            ['Teacher Education job fair', 'academic', 'Administration building', '25', '08:00', 8, [['Auxiliary to campus security', 2], ['CCTV monitoring and surveillance', 1], ['Office work', 2]]],
            ['Bonifacio Day flag ceremony', 'ceremony', 'Field', '27', '06:30', 3, [['Crowd control', 3], ['Emergency responder', 2]]],
            ['Christmas lighting ceremony', 'cultural', 'ZPPSU main campus', '28', '17:30', 4, [['Crowd control', 4], ['Emergency responder', 2], ['Fire suppression', 1]]],
        ];
    }

    private function assign(Event $event, DutyRequirement $req, User $person, User $admin, CarbonImmutable $starts, CarbonImmutable $ends): void
    {
        $in = $starts->addMinutes(mt_rand(-20, 10));
        $out = $ends->addMinutes(mt_rand(-15, 30));
        $assignment = Assignment::query()->create([
            'event_id' => $event->id, 'requirement_id' => $req->id, 'user_id' => $person->id, 'duty_type_id' => $req->duty_type_id,
            'assigned_by' => $admin->id, 'status' => 'completed', 'acknowledged_at' => $starts->subDays(mt_rand(1, 4))->utc(),
            'duty_started_at' => $in->utc(), 'duty_ended_at' => $out->utc(),
        ]);

        if (mt_rand(1, 100) <= 60) {
            $due = $starts->addHours(2);
            $late = mt_rand(1, 100) <= 20;
            SiteReport::query()->create([
                'assignment_id' => $assignment->id, 'due_at' => $due->utc(), 'status' => $late ? 'late' : 'submitted',
                'summary' => $this->siteNote(), 'submitted_at' => $due->addMinutes($late ? mt_rand(10, 60) : -mt_rand(5, 40))->utc(),
            ]);
        }

        if (mt_rand(1, 100) <= 8) {
            $at = $in->addMinutes(mt_rand(30, 120));
            $report = new EmergencyReport([
                'assignment_id' => $assignment->id, 'event_id' => $event->id, 'user_id' => $person->id,
                'client_id' => (string) Str::uuid(), 'type' => mt_rand(0, 3) ? 'medical' : 'security',
                'note' => mt_rand(0, 1) ? 'Student fainted near the bleachers. First aid given.' : 'Minor scuffle at the entrance. Settled with security.',
                'status' => 'resolved', 'acknowledged_by' => $admin->id, 'acknowledged_at' => $at->addMinutes(3)->utc(),
                'resolved_by' => $admin->id, 'resolved_at' => $at->addMinutes(25)->utc(), 'resolution_note' => 'Handled on site.',
            ]);
            $report->created_at = $at->utc();
            $report->save();
        }
    }

    /** @param list<int> $places */
    private function routineDuty(User $person, array $places): void
    {
        $day = CarbonImmutable::parse('2026-11-02', self::TZ);
        while ($day->month === 11) {
            if (! $day->isSunday() && mt_rand(1, 100) <= 35) {
                $start = $day->setTime(mt_rand(7, 14), [0, 15, 30, 45][mt_rand(0, 3)]);
                DutySession::query()->create([
                    'user_id' => $person->id, 'campus_location_id' => $places[mt_rand(0, count($places) - 1)],
                    'started_at' => $start->utc(), 'ended_at' => $start->addMinutes(mt_rand(90, 240))->utc(), 'end_source' => 'user',
                ]);
            }
            $day = $day->addDay();
        }
    }

    private function siteNote(): string
    {
        $notes = [
            'All posts manned. Crowd orderly. No incidents so far.',
            'Entry lines moving well. Two lost items turned over to the office.',
            'Light rain earlier. Walkways checked for slips. Area safe.',
            'First aid station ready. One minor sprain treated.',
            'Exits clear and marked. Headcount done with the class marshals.',
        ];

        return $notes[mt_rand(0, count($notes) - 1)];
    }
}
