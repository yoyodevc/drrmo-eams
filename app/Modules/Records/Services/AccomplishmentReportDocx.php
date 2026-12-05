<?php

declare(strict_types=1);

namespace App\Modules\Records\Services;

use Carbon\CarbonImmutable;
use RuntimeException;
use ZipArchive;

/**
 * Fills the DRRMO personnel accomplishment report (an editable Word file) from a person's summary.
 * The Word template keeps the official header, logos and page setup. Everything in the body is
 * written here, so a person can change any line in Word afterwards. Weeks run Monday to Saturday.
 * Activity on a Sunday goes in that week's row.
 */
class AccomplishmentReportDocx
{
    public const SIGNATORY_NAME = 'MICHAEL M. CABILES, Ed. D.';

    public const SIGNATORY_TITLE = 'Director, DRRMO-ZPPSU';

    private const TEMPLATE = 'resources/templates/accomplishment-report.docx';

    private const LABEL_W = 1800;

    private const BODY_W = 9630;

    /** @param array<string, mixed> $summary The result of AccomplishmentSummary::forPerson(). */
    public function render(array $summary): string
    {
        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('The PHP zip extension is needed to build the Word file.');
        }

        $tmp = tempnam(sys_get_temp_dir(), 'ar');
        copy(base_path(self::TEMPLATE), $tmp);
        $zip = new ZipArchive;
        $zip->open($tmp);
        $xml = (string) $zip->getFromName('word/document.xml');
        $zip->addFromString('word/document.xml', str_replace('{{BODY}}', $this->body($summary), $xml));
        // The file's author in Word is the account holder, not whoever made the template.
        $author = htmlspecialchars((string) $summary['person']['name'], ENT_XML1);
        $core = (string) $zip->getFromName('docProps/core.xml');
        $core = (string) preg_replace('#<dc:creator>.*?</dc:creator>#', "<dc:creator>{$author}</dc:creator>", $core);
        $core = (string) preg_replace('#<cp:lastModifiedBy>.*?</cp:lastModifiedBy>#', "<cp:lastModifiedBy>{$author}</cp:lastModifiedBy>", $core);
        $zip->addFromString('docProps/core.xml', $core);
        $zip->close();
        $bytes = (string) file_get_contents($tmp);
        @unlink($tmp);

        return $bytes;
    }

    /** @param array<string, mixed> $summary */
    public function filename(array $summary): string
    {
        $name = trim((string) preg_replace('/[^A-Za-z0-9]+/', '-', (string) $summary['person']['name']), '-');

        return 'Accomplishment-Report-'.$name.'-'.substr((string) $summary['period']['from'], 0, 7).'.docx';
    }

    /** @param array<string, mixed> $s */
    private function body(array $s): string
    {
        $person = $s['person'];
        $from = CarbonImmutable::parse($s['period']['from']);
        $to = CarbonImmutable::parse($s['period']['to']);
        $t = $s['totals'];

        $rows = [
            $this->row([$this->cell(self::LABEL_W, $this->para('NAME OF PERSONNEL:', 20, center: true)), $this->cell(self::BODY_W, $this->para(mb_strtoupper((string) $person['name']), 24, bold: true, center: true))]),
            $this->row([$this->cell(self::LABEL_W, $this->para('REPORTING PERIOD', 20, center: true)), $this->cell(self::BODY_W, $this->para(mb_strtoupper($this->range($from, $to)), 24, bold: true, center: true))]),
            $this->row([$this->cell(self::LABEL_W, $this->para('OFFICE ASSIGNED', 20, center: true)), $this->cell(self::BODY_W, $this->para(mb_strtoupper((string) ($person['team_name'] ?? $person['department_name'] ?? 'DRRMO')), 24, bold: true, center: true))]),
            $this->row([$this->cell(self::LABEL_W, $this->para('INCLUSIVE DATE', 20, center: true)), $this->cell(self::BODY_W, $this->para('ACCOMPLISHMENT DONE', 24, bold: true, center: true))]),
        ];

        foreach ($this->weeks($s, $from, $to) as $week) {
            $lines = $week['lines'] === [] ? [$this->para('', 24, serif: true)] : array_map(fn (string $l) => $this->para($l, 24, serif: true), $week['lines']);
            $rows[] = $this->row([$this->cell(self::LABEL_W, $this->para($week['label'], 20, bold: true, center: true)), $this->cell(self::BODY_W, implode('', $lines))]);
        }

        $remarks = sprintf(
            'Events served: %d. Routine duty sessions: %d. Site reports filed: %d. Emergency reports filed: %d.',
            $t['events_served'], $t['routine_sessions'], $t['site_reports'], $t['emergency_reports'],
        );
        $office = count($s['office_work'] ?? []);
        if ($office > 0) {
            $remarks .= " Office tasks recorded: {$office}.";
        }
        $rows[] = $this->row([$this->cell(self::LABEL_W + self::BODY_W, $this->para('REMARKS / RECOMMENDATION', 24, bold: true).$this->para($remarks, 24, serif: true), span: true)]);
        $rows[] = $this->row([$this->cell(self::LABEL_W + self::BODY_W, $this->signatures((string) $person['name'], (string) ($person['role_name'] ?? 'Personnel')), span: true)], height: 1933);

        $table = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="11430" w:type="dxa"/><w:tblInd w:w="-1210" w:type="dxa"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="1800"/><w:gridCol w:w="9630"/></w:tblGrid>'.implode('', $rows).'</w:tbl>';

        return $this->para('', 24).$table.$this->attachments($s);
    }

    /**
     * One entry for each Monday to Saturday week that touches the period.
     *
     * @param  array<string, mixed>  $s
     * @return list<array{label: string, lines: list<string>}>
     */
    private function weeks(array $s, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $key = fn (string $date): string => ($d = CarbonImmutable::parse($date))->isSunday() ? $d->subDay()->startOfWeek()->toDateString() : $d->startOfWeek()->toDateString();
        $lines = [];

        foreach ($s['events'] as $e) {
            $where = $e['location'] ? " ({$e['location']})" : '';
            $lead = $e['duty_type'] ? 'Assigned to '.$this->duty($e['duty_type']).' duty at' : 'Served at';
            $lines[$key($e['date'])]['events'][] = "{$lead} {$e['title']}{$where} on ".CarbonImmutable::parse($e['date'])->format('M j').'.';
        }
        foreach ($s['office_work'] ?? [] as $w) {
            $lines[$key($w['date'])]['events'][] = $w['text'];
        }
        foreach ($s['routine'] as $r) {
            $lines[$key($r['date'])]['routine'][] = $r;
        }
        foreach ($s['reports'] as $r) {
            $date = CarbonImmutable::parse($r['submitted_at'])->setTimezone(AccomplishmentSummary::TIMEZONE)->toDateString();
            $lines[$key($date)][$r['kind']] = ($lines[$key($date)][$r['kind']] ?? 0) + 1;
        }

        $weeks = [];
        for ($monday = $from->startOfWeek(); $monday <= $to; $monday = $monday->addWeek()) {
            $start = $monday < $from ? $from : $monday;
            $end = min($monday->addDays(5), $to);
            if ($start > $end) {
                $end = min($monday->addDays(6), $to);
            }
            if ($start > $end) {
                continue;
            }
            $bucket = $lines[$monday->toDateString()] ?? [];
            $out = $bucket['events'] ?? [];
            if (! empty($bucket['routine'])) {
                $sessions = array_sum(array_column($bucket['routine'], 'sessions'));
                $out[] = "Completed {$sessions} routine duty ".($sessions === 1 ? 'session' : 'sessions').'.';
            }
            if (! empty($bucket['site'])) {
                $out[] = "Filed {$bucket['site']} site ".($bucket['site'] === 1 ? 'report' : 'reports').'.';
            }
            if (! empty($bucket['emergency'])) {
                $out[] = "Filed {$bucket['emergency']} emergency ".($bucket['emergency'] === 1 ? 'report' : 'reports').'.';
            }
            $weeks[] = ['label' => $this->range($start, $end), 'lines' => $out];
        }

        return $weeks;
    }

    /** "August 10-14, 2026", "August 31, 2026" or "August 31 - September 5, 2026". */
    private function range(CarbonImmutable $a, CarbonImmutable $b): string
    {
        if ($a->isSameDay($b)) {
            return $a->format('F j, Y');
        }
        if ($a->format('Y-m') === $b->format('Y-m')) {
            return $a->format('F j').'-'.$b->format('j, Y');
        }

        return $a->format('F j').' - '.$b->format('F j, Y');
    }

    private function signatures(string $name, string $role): string
    {
        $col = fn (string $heading, string $printed, string $caption) => '<w:tc><w:tcPr><w:tcW w:w="5000" w:type="dxa"/></w:tcPr>'
            .$this->para($heading, 24, noSpacing: true).$this->para('', 24, noSpacing: true).$this->para('', 24, noSpacing: true)
            .$this->para($printed, 24, bold: true, underline: true, center: true, noSpacing: true)
            .$this->para('Signature over printed Name', 24, center: true, noSpacing: true)
            .$this->para($caption, 24, center: true, noSpacing: true).'</w:tc>';

        return '<w:tbl><w:tblPr><w:tblW w:w="10000" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="5000"/><w:gridCol w:w="5000"/></w:tblGrid><w:tr>'
            .$col('PREPARED BY:', mb_strtoupper($name), "({$role})")
            .$col('ATTESTED BY:', self::SIGNATORY_NAME, '('.self::SIGNATORY_TITLE.')')
            .'</w:tr></w:tbl>'.$this->para('', 24, noSpacing: true);
    }

    /** @param array<string, mixed> $s */
    private function attachments(array $s): string
    {
        $items = [];
        foreach ($s['events'] as $e) {
            $items[] = [$e['date'], "{$e['title']}".($e['duty_type'] ? " ({$e['duty_type']})" : '')];
        }
        foreach ($s['office_work'] ?? [] as $w) {
            $items[] = [$w['date'], rtrim($w['text'], '.')];
        }
        foreach ($s['routine'] as $r) {
            $items[] = [$r['date'], 'Routine duty'.($r['sessions'] > 1 ? " ({$r['sessions']} sessions)" : '')];
        }
        usort($items, fn (array $x, array $y) => strcmp($x[0], $y[0]));

        $head = $this->row([
            $this->cell(1800, $this->para('DATE', 20, bold: true, center: true)),
            $this->cell(7830, $this->para('ACTIVITY', 20, bold: true, center: true)),
        ]);
        $body = array_map(fn (array $i) => $this->row([
            $this->cell(1800, $this->para(CarbonImmutable::parse($i[0])->format('M j, Y'), 20, center: true)),
            $this->cell(7830, $this->para((string) $i[1], 20)),
        ]), $items);
        $log = $items === [] ? $this->para('No duty was logged in the system for this period.', 24, serif: true)
            : '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="9630" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="1800"/><w:gridCol w:w="7830"/></w:tblGrid>'.$head.implode('', $body).'</w:tbl>';

        return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
            .$this->para('ATTACHMENTS', 24, bold: true, center: true)
            .$this->para('Duty log from the DRRMO system', 24, serif: true)
            .$log
            .$this->para('', 24)
            .$this->para('Insert photos or proof of work below. Replace this line with the caption of each one.', 24, serif: true);
    }

    /** "Crowd control" reads as "crowd control"; acronyms such as "CCTV" stay as they are. */
    private function duty(string $name): string
    {
        return preg_match('/^[A-Z][a-z]/', $name) === 1 ? lcfirst($name) : $name;
    }

    /** @param list<string> $cells */
    private function row(array $cells, ?int $height = null): string
    {
        return '<w:tr>'.($height ? "<w:trPr><w:trHeight w:val=\"{$height}\"/></w:trPr>" : '').implode('', $cells).'</w:tr>';
    }

    private function cell(int $width, string $content, bool $span = false): string
    {
        return "<w:tc><w:tcPr><w:tcW w:w=\"{$width}\" w:type=\"dxa\"/>".($span ? '<w:gridSpan w:val="2"/>' : '').'</w:tcPr>'.$content.'</w:tc>';
    }

    private function para(string $text, int $size, bool $bold = false, bool $center = false, bool $serif = false, bool $underline = false, bool $noSpacing = false): string
    {
        $text = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $text);
        $rpr = ($serif ? '<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' : '')
            .($bold ? '<w:b/><w:bCs/>' : '').'<w:sz w:val="'.$size.'"/><w:szCs w:val="'.$size.'"/>'.($underline ? '<w:u w:val="single"/>' : '');
        $ppr = ($noSpacing || ! $serif ? '<w:pStyle w:val="NoSpacing"/>' : '').($center ? '<w:jc w:val="center"/>' : '');
        $run = $text === '' ? '' : '<w:r><w:rPr>'.$rpr.'</w:rPr><w:t xml:space="preserve">'.htmlspecialchars($text, ENT_XML1 | ENT_QUOTES, 'UTF-8').'</w:t></w:r>';

        return '<w:p><w:pPr>'.$ppr.'<w:rPr>'.$rpr.'</w:rPr></w:pPr>'.$run.'</w:p>';
    }
}
