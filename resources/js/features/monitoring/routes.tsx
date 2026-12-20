import { Navigate, useSearchParams, type RouteObject } from 'react-router';
import { LiveMap } from './pages/admin/LiveMap';
import { ReportReviewers } from './pages/admin/ReportReviewers';
import { ReportsInbox } from './pages/admin/ReportsInbox';
import { EmergencyInbox } from './pages/EmergencyInbox';
import { MyReports } from './pages/mobile/MyReports';
import { ReportForm } from './pages/mobile/ReportForm';

// Older Reports addresses (the tabs before the inbox), kept so saved links and alerts still work.
// `?open=<id>` on the old Emergencies tab becomes `?open=e:<id>`; feed filters carry over.
function OldReportsLink({ view }: { view: 'emergencies' | 'reports' }) {
    const [params] = useSearchParams();
    const next = new URLSearchParams(params);
    next.set('view', view);
    const open = params.get('open');
    if (open) next.set('open', view === 'emergencies' ? `e:${open}` : `r:${open}`);
    return <Navigate to={`/admin/reports?${next.toString()}`} replace />;
}

// Added to the admin layout in the Core router.
export const adminMonitoringRoutes: RouteObject[] = [
    { path: 'map', element: <LiveMap /> },
    { path: 'reports', element: <ReportsInbox /> },
    { path: 'reports/emergencies', element: <OldReportsLink view="emergencies" /> },
    { path: 'reports/feed', element: <OldReportsLink view="reports" /> },
    // Report reviewers is a setting of who may read, so it sits with Access control.
    { path: 'access/reviewers', element: <ReportReviewers /> },
    { path: 'attention', element: <Navigate to="/admin/reports" replace /> },
    { path: 'emergencies', element: <OldReportsLink view="emergencies" /> },
    { path: 'report-reviewers', element: <Navigate to="/admin/access/reviewers" replace /> },
];

// Added to the mobile layout in the Core router.
export const myMonitoringRoutes: RouteObject[] = [
    { path: 'reports', element: <MyReports /> },
    { path: 'reports/:id', element: <ReportForm /> },
    // For the two reviewer marshals. The server checks who may read.
    { path: 'emergencies', element: <EmergencyInbox /> },
];
