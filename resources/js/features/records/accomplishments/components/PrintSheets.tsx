// The printed A4 sheets. They live in a portal beside the app and only show when printing
// (see ".print-sheet" in app.css), so "Save as PDF" in the print dialog gives a clean page.
// Logos are the PNG files, because WebP may not print (DESIGN_SYSTEM.md section 2).
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { OfficeSummary, PersonSummary } from '../api';
import { hours, rangeLabel, shortDay } from '../period';
import { summaryLines } from '../summaryText';

const stamp = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });

function Sheet({
    title,
    period,
    footnote,
    children,
}: {
    title: string;
    period: string;
    // A line under the generated date, such as how this sheet differs from the Word report.
    footnote?: string;
    children: ReactNode;
}) {
    return createPortal(
        <div className="print-sheet text-[13px] text-black">
            <div className="flex items-center justify-center gap-4 text-center">
                <img src="/images/brand/zppsu-logo.png" alt="" className="size-16 object-contain" />
                <div>
                    <p className="text-[11px] tracking-[0.12em] text-stone-600 uppercase">
                        Zamboanga Peninsula Polytechnic State University
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold">
                        Disaster Risk Reduction and Management Office
                    </p>
                </div>
                <img src="/images/brand/drrmo-logo.png" alt="" className="size-16 object-contain" />
            </div>
            <div className="mt-4 border-t-2 border-maroon-800 pt-1">
                <div className="border-t border-gold-400" />
            </div>
            <h1 className="mt-5 text-center text-xl font-bold tracking-wide uppercase">{title}</h1>
            <p className="mt-1 text-center text-stone-700">{period}</p>
            {children}
            <p className="mt-10 text-[10.5px] text-stone-600">
                Generated from DRRMO EAMS on {stamp.format(new Date())}.{footnote && ` ${footnote}`}
            </p>
        </div>,
        document.body,
    );
}

function H({ children }: { children: ReactNode }) {
    return (
        <h2 className="mt-6 border-b border-stone-300 pb-1 text-xs font-bold tracking-[0.1em] text-maroon-800 uppercase">
            {children}
        </h2>
    );
}

function Strip({ items }: { items: [string, string][] }) {
    return (
        <div className="mt-4 grid grid-cols-4 border border-stone-400">
            {items.map(([value, label]) => (
                <div key={label} className="border-l border-stone-400 px-3 py-2 first:border-l-0">
                    <p className="text-xl font-bold">{value}</p>
                    <p className="text-[11px] text-stone-600">{label}</p>
                </div>
            ))}
        </div>
    );
}

export function PersonPrintSheet({ data }: { data: PersonSummary }) {
    const { person, totals } = data;
    return (
        <Sheet
            title="Accomplishment summary"
            period={rangeLabel(data.period, true)}
            footnote="This is a one-page summary. The weekly Accomplishment Report is a separate Word file."
        >
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2">
                {(
                    [
                        ['Name', person.name],
                        ['Role', person.role_name],
                        ['Team', person.team_name],
                        ['Department', person.department_name],
                    ] as const
                ).map(([k, v]) => (
                    <div key={k}>
                        <dt className="text-stone-600">{k}</dt>
                        <dd className="font-semibold">{v ?? '-'}</dd>
                    </div>
                ))}
            </dl>
            <Strip
                items={[
                    [hours(totals.total_hours), 'Duty hours'],
                    [String(totals.events_served), 'Events served'],
                    [String(totals.routine_sessions), 'Routine sessions'],
                    [String(totals.site_reports + totals.emergency_reports), 'Reports filed'],
                ]}
            />
            <H>Accomplishments</H>
            <ul className="mt-2.5 list-disc space-y-1 pl-5 leading-relaxed">
                {summaryLines(data).map((line) => (
                    <li key={line}>{line}</li>
                ))}
            </ul>
            {data.events.length > 0 && (
                <>
                    <H>Events served</H>
                    <table className="mt-2 w-full text-left text-[12.5px]">
                        <thead>
                            <tr className="text-[10.5px] tracking-wide text-stone-600 uppercase">
                                <th className="py-1.5 pr-2">Date</th>
                                <th className="py-1.5 pr-2">Event</th>
                                <th className="py-1.5 pr-2">Duty</th>
                                <th className="py-1.5 pr-2">Place</th>
                                <th className="py-1.5 text-right">Hours</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.events.map((e) => (
                                <tr
                                    key={`${e.id}-${e.starts_at}`}
                                    className="border-t border-stone-200"
                                >
                                    <td className="py-1.5 pr-2">{shortDay(e.date)}</td>
                                    <td className="py-1.5 pr-2">{e.title}</td>
                                    <td className="py-1.5 pr-2">{e.duty_type ?? '-'}</td>
                                    <td className="py-1.5 pr-2">{e.location ?? '-'}</td>
                                    <td className="py-1.5 text-right">{hours(e.hours)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
            <div className="mt-14 grid grid-cols-2 gap-12 break-inside-avoid">
                <div className="border-t border-black pt-1.5 text-center text-xs">
                    {person.name}
                    <span className="block text-[11px] text-stone-600">Prepared by</span>
                </div>
                <div className="border-t border-black pt-1.5 text-center text-xs">
                    MICHAEL M. CABILES, Ed. D.
                    <span className="block text-[11px] text-stone-600">Director, DRRMO-ZPPSU</span>
                </div>
            </div>
        </Sheet>
    );
}

export function OfficePrintSheet({ data }: { data: OfficeSummary }) {
    const t = data.totals;
    const rate = t.acknowledged_rate === null ? '-' : `${Math.round(t.acknowledged_rate * 100)}%`;
    return (
        <Sheet title="Office accomplishment summary" period={rangeLabel(data.period, true)}>
            <Strip
                items={[
                    [hours(t.event_hours + t.routine_hours), 'Duty hours'],
                    [String(t.events_held), 'Events held'],
                    [String(t.people_active), 'Personnel on duty'],
                    [String(t.site_reports + t.emergency_reports), 'Reports filed'],
                ]}
            />
            <H>Highlights</H>
            <ul className="mt-2.5 list-disc space-y-1 pl-5 leading-relaxed">
                <li>
                    Held {t.events_held} events with {t.assignments} duty assignments ({rate}{' '}
                    acknowledged).
                </li>
                <li>
                    Personnel gave {hours(t.event_hours)} hours on events and{' '}
                    {hours(t.routine_hours)} hours on routine duty.
                </li>
                <li>
                    Received {t.site_reports} site reports and {t.emergency_reports} emergency
                    reports, and posted {t.memos_published} memos.
                </li>
            </ul>
            {data.by_duty_type.length > 0 && (
                <>
                    <H>Hours by duty</H>
                    <table className="mt-2 w-full text-left text-[12.5px]">
                        <tbody>
                            {data.by_duty_type.map((d) => (
                                <tr key={d.name} className="border-t border-stone-200">
                                    <td className="py-1.5">{d.name}</td>
                                    <td className="py-1.5 text-right">{d.people} people</td>
                                    <td className="py-1.5 text-right">{hours(d.hours)} h</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
            {data.people.length > 0 && (
                <>
                    <H>Personnel</H>
                    <table className="mt-2 w-full text-left text-[12px]">
                        <thead>
                            <tr className="text-[10.5px] tracking-wide text-stone-600 uppercase">
                                <th className="py-1.5 pr-2">Name</th>
                                <th className="py-1.5 pr-2">Team</th>
                                <th className="py-1.5 text-right">Events</th>
                                <th className="py-1.5 text-right">Event h</th>
                                <th className="py-1.5 text-right">Routine h</th>
                                <th className="py-1.5 text-right">Reports</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.people.map((p) => (
                                <tr
                                    key={p.id}
                                    className="break-inside-avoid border-t border-stone-200"
                                >
                                    <td className="py-1.5 pr-2">{p.name}</td>
                                    <td className="py-1.5 pr-2">{p.team_name ?? '-'}</td>
                                    <td className="py-1.5 text-right">{p.events_served}</td>
                                    <td className="py-1.5 text-right">{hours(p.event_hours)}</td>
                                    <td className="py-1.5 text-right">{hours(p.routine_hours)}</td>
                                    <td className="py-1.5 text-right">{p.reports}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
            <div className="mt-14 grid grid-cols-2 gap-12 break-inside-avoid">
                <div className="border-t border-black pt-1.5 text-center text-xs">Prepared by</div>
                <div className="border-t border-black pt-1.5 text-center text-xs">Noted by</div>
            </div>
        </Sheet>
    );
}
