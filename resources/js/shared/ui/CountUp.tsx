import { useCountUp } from './motion';

// A number that rolls to its value, and to each new value after a refresh. Screen readers get
// the final value only. `format` turns the rolling number into text, for hours and the like.
export function CountUp({
    value,
    format = String,
}: {
    value: number;
    format?: (value: number) => string;
}) {
    const shown = useCountUp(value);
    return (
        <>
            <span aria-hidden="true">{format(shown)}</span>
            <span className="sr-only">{format(value)}</span>
        </>
    );
}
