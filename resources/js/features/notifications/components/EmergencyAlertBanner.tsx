// In app alerts at the top of the screen while the person has unread ones: emergencies (red), report
// reminders (amber) and missed reports (amber), shown as one thin line on every screen so they never
// push the page down. Opening it marks the alerts read. The server returns only the person's own
// alerts, so this is quiet for everyone else.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { markAlertsRead } from '../api';
import { alertSummary } from '../alertLine';
import { useInAppAlerts } from '../useInAppAlerts';

// `to` is the emergency inbox of this layout. Missed reports open the report feed (admin) or the inbox.
export function EmergencyAlertBanner({ to }: { to: string }) {
    const queryClient = useQueryClient();
    const alerts = useInAppAlerts();
    const read = useMutation({
        mutationFn: markAlertsRead,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['in-app-alerts'] }),
    });

    const unread = (alerts.data?.data ?? []).filter((a) => !a.read);
    const reportsTo = to.startsWith('/admin') ? '/admin/reports' : to;
    const s = alertSummary(unread, to, reportsTo);
    return s && <AlertStrip {...s} onOpen={() => read.mutate()} />;
}

// One line, and the whole strip is the link.
function AlertStrip({
    red,
    text,
    to,
    onOpen,
}: {
    red: boolean;
    text: string;
    to: string;
    onOpen: () => void;
}) {
    return (
        <div role="alert" className="mb-4 shrink-0">
            <Link
                to={to}
                onClick={onOpen}
                className={`flex min-h-11 items-center gap-2.5 rounded-control px-3 text-sm ${red ? 'bg-red-700 text-white hover:bg-red-800' : 'bg-amber-100 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200'}`}
            >
                <svg
                    viewBox="0 0 24 24"
                    className="size-5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M12 8v5M12 16.5v.5M4 20h16L12 4 4 20Z" />
                </svg>
                <span className="min-w-0 flex-1 truncate font-semibold">{text}</span>
                <span className="flex shrink-0 items-center gap-0.5 font-bold">
                    View
                    <svg
                        viewBox="0 0 24 24"
                        className="size-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="m9 6 6 6-6 6" />
                    </svg>
                </span>
            </Link>
        </div>
    );
}
