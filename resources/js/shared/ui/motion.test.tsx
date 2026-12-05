import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCountUp, useNewIds } from '@/shared/ui/motion';

function Count({ value }: { value: number }) {
    return <p>{useCountUp(value)}</p>;
}

describe('useCountUp', () => {
    it('shows the number at once when reduced motion is on', () => {
        const matchMedia = vi.fn().mockReturnValue({ matches: true });
        vi.stubGlobal('matchMedia', matchMedia);
        render(<Count value={42} />);
        expect(screen.getByText('42')).toBeInTheDocument();
        vi.unstubAllGlobals();
    });
});

describe('useNewIds', () => {
    it('marks nothing at first, then only the ids a refresh adds', () => {
        const { result, rerender } = renderHook(({ ids }) => useNewIds(ids), {
            initialProps: { ids: [1, 2] },
        });
        expect(result.current.size).toBe(0);

        act(() => rerender({ ids: [1, 2, 3] }));
        expect([...result.current]).toEqual([3]);

        act(() => rerender({ ids: [2, 3] }));
        expect(result.current.size).toBe(0);
    });
});
