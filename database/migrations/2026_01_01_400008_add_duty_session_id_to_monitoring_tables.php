<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Pings and emergencies can belong to a routine duty instead of an event assignment. Each row has
 * exactly one of the two. MySQL 8.0.16+ and MariaDB 10.2+ enforce the CHECK.
 */
return new class extends Migration
{
    private const TABLES = ['location_pings', 'emergency_reports'];

    public function up(): void
    {
        Schema::table('location_pings', function (Blueprint $table) {
            $table->unsignedBigInteger('assignment_id')->nullable()->change();
            $table->foreignId('duty_session_id')->nullable()->after('assignment_id')->constrained()->cascadeOnDelete();
            $table->index(['duty_session_id', 'captured_at']);
        });

        Schema::table('emergency_reports', function (Blueprint $table) {
            $table->unsignedBigInteger('assignment_id')->nullable()->change();
            $table->unsignedBigInteger('event_id')->nullable()->change();
            $table->foreignId('duty_session_id')->nullable()->after('event_id')->constrained()->cascadeOnDelete();
        });

        if (in_array(Schema::getConnection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            foreach (self::TABLES as $table) {
                DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_one_parent CHECK ((assignment_id IS NULL) <> (duty_session_id IS NULL))");
            }
        }
    }

    public function down(): void
    {
        if (in_array(Schema::getConnection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            foreach (self::TABLES as $table) {
                DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$table}_one_parent");
            }
        }

        // Routine rows have no assignment, so they cannot survive the columns becoming required again.
        DB::table('location_pings')->whereNull('assignment_id')->delete();
        DB::table('emergency_reports')->whereNull('assignment_id')->delete();

        Schema::table('emergency_reports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('duty_session_id');
            $table->unsignedBigInteger('assignment_id')->nullable(false)->change();
            $table->unsignedBigInteger('event_id')->nullable(false)->change();
        });

        Schema::table('location_pings', function (Blueprint $table) {
            // The foreign key goes first, because it needs an index on its column until then.
            $table->dropForeign(['duty_session_id']);
            $table->dropIndex(['duty_session_id', 'captured_at']);
            $table->dropColumn('duty_session_id');
            $table->unsignedBigInteger('assignment_id')->nullable(false)->change();
        });
    }
};
