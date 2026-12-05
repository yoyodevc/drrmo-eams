<?php

declare(strict_types=1);

use App\Support\PublicCode;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A routine duty: a person on duty without an event. Holds times and the post only, never a location.
        Schema::create('duty_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('public_code', PublicCode::LENGTH)->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // Where the person is posted, optional.
            $table->foreignId('campus_location_id')->nullable()->constrained()->nullOnDelete();
            $table->dateTime('started_at');
            // Null while the duty is open. One open session per person, checked in a transaction.
            $table->dateTime('ended_at')->nullable();
            // user, system, admin, switched, withdrawn.
            $table->string('end_source', 12)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'ended_at']);
            $table->index(['ended_at', 'started_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('duty_sessions');
    }
};
