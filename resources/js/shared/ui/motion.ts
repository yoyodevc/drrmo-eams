// Small motion helpers for admin screens. CSS does the moving (see "Motion" in app.css).
// These hooks only decide when. Both respect prefers-reduced-motion.
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from 'react';

function canAnimate() {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return false;
    return !(
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

// Rolls a number from the last one shown to the new one. The first number counts up from zero.
// It keeps as many decimals as the target has. With reduced motion it shows the number at once.
// False while a block waits below the fold (see `useInView`). Its numbers hold at zero until then.
export const MotionGate = createContext(true);

export function useCountUp(value: number, duration = 900): number {
    const [animate] = useState(canAnimate);
    const ready = useContext(MotionGate);
    const [shown, setShown] = useState(0);
    const from = useRef(0);

    useEffect(() => {
        if (!animate || !ready) return;
        const start = from.current;
        if (start === value) return;
        const scale = 10 ** (String(value).split('.')[1]?.length ?? 0);
        let frame = 0;
        const began = performance.now();
        const step = (stamp: number) => {
            const t = Math.min(1, Math.max(0, (stamp - began) / duration));
            // Ease out, so the number settles instead of stopping hard.
            const eased = 1 - (1 - t) ** 4;
            const next =
                t === 1 ? value : Math.round((start + (value - start) * eased) * scale) / scale;
            from.current = next;
            setShown(next);
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [animate, ready, value, duration]);

    return animate ? shown : value;
}

type Id = number | string;

// Remembers which ids a list has shown. Ids that arrive in a later refresh come back as new,
// so their rows can glow once. The first render marks nothing.
export function useNewIds(ids: readonly Id[]): ReadonlySet<Id> {
    const key = ids.join(',');
    const [state, setState] = useState(() => ({
        key,
        seen: new Set<Id>(ids),
        fresh: new Set<Id>() as ReadonlySet<Id>,
    }));
    if (state.key !== key) {
        const fresh = new Set(ids.filter((id) => !state.seen.has(id)));
        setState({ key, seen: new Set([...state.seen, ...ids]), fresh });
        return fresh;
    }
    return state.fresh;
}

// The style for one item in a staggered entrance. Use it with the `enter` class.
export function stagger(index: number): CSSProperties {
    return { '--i': index } as CSSProperties;
}

// True once the element has scrolled into view, and from then on. Pair it with the
// `motion-paused` class, so a block lower on the page animates when it is seen, not while hidden.
export function useInView<T extends Element>() {
    const ref = useRef<T>(null);
    const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');

    useEffect(() => {
        const node = ref.current;
        if (seen || !node) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setSeen(true);
                    observer.disconnect();
                }
            },
            { rootMargin: '0px 0px -12% 0px' },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [seen]);

    return [ref, seen] as const;
}
