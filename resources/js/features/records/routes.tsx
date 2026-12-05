import type { RouteObject } from 'react-router';
import { Accomplishments } from './accomplishments/pages/admin/Accomplishments';
import { PersonAccomplishments } from './accomplishments/pages/admin/PersonAccomplishments';
import { MyAccomplishments } from './accomplishments/pages/mobile/MyAccomplishments';
import { AuditLog } from './pages/admin/AuditLog';

// Added to the admin layout in the Core router.
export const adminRecordsRoutes: RouteObject[] = [
    { path: 'records', element: <AuditLog /> },
    { path: 'accomplishments', element: <Accomplishments /> },
    { path: 'accomplishments/people/:id', element: <PersonAccomplishments /> },
];

// Added to the mobile layout in the Core router.
export const myRecordsRoutes: RouteObject[] = [
    { path: 'accomplishments', element: <MyAccomplishments /> },
];
