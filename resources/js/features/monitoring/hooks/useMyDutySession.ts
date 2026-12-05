// The signed-in person's routine duty. Only asked for when their role allows routine duty
// (`duty.routine`), so people without it never see a 403.
import { useQuery } from '@tanstack/react-query';
import { useMe } from '@/app/auth';
import { ME_LIVE } from '@/shared/api/live';
import { getMyDutySession } from '../api';

export const MY_DUTY_SESSION_KEY = ['my-duty-session'] as const;

export function useCanDoRoutineDuty(): boolean {
    const me = useMe().data;
    return (
        !!me &&
        me.permissions.includes('duty.routine') &&
        me.permissions.includes('location.send_own')
    );
}

export function useMyDutySession() {
    const allowed = useCanDoRoutineDuty();
    const query = useQuery({
        queryKey: MY_DUTY_SESSION_KEY,
        queryFn: getMyDutySession,
        enabled: allowed,
        ...ME_LIVE,
    });
    return { allowed, ...query };
}
