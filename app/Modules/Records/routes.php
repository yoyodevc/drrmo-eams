<?php

declare(strict_types=1);

use App\Modules\Records\Http\Controllers\AccomplishmentController;
use App\Modules\Records\Http\Controllers\AuditLogController;
use App\Modules\Records\Http\Controllers\LocationConsentController;
use App\Modules\Records\Http\Controllers\MyDataExportController;
use App\Modules\Records\Http\Controllers\PrivacyConsentController;
use Illuminate\Support\Facades\Route;

Route::post('/consent/privacy-notice', [PrivacyConsentController::class, 'store']);
Route::post('/consent/location', [LocationConsentController::class, 'store']);
Route::delete('/consent/location', [LocationConsentController::class, 'destroy']);

Route::get('/audit-logs', [AuditLogController::class, 'index']);

Route::get('/me/data-export', MyDataExportController::class);

Route::get('/accomplishments/me', [AccomplishmentController::class, 'me']);
Route::get('/accomplishments/me/report.docx', [AccomplishmentController::class, 'meDocx']);
Route::get('/accomplishments/people/{person}', [AccomplishmentController::class, 'person']);
Route::get('/accomplishments/people/{person}/report.docx', [AccomplishmentController::class, 'personDocx']);
Route::get('/accomplishments/office', [AccomplishmentController::class, 'office']);
Route::get('/accomplishments/office.csv', [AccomplishmentController::class, 'officeCsv']);
