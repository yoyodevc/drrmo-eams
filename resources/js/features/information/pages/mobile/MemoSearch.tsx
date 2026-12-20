// M-Memos (S5.2). Mobile first at 360 px, quiet like Reports: title, a big search field with a filter
// button beside it, then one white card of rows, each with a small tile for what it holds (PDF, DOC,
// IMG, or text only). The filter button opens a floating sheet (an island with rounded corners, inset
// from the screen edges) that lists the categories with how many memos each would find. The chosen
// category shows as one dark chip above the list; tapping it removes the filter. Search starts at
// 2 letters after a short pause. A row opens the memo with its file in the preview pane. The search
// lives in the URL, so Back from a memo returns here as it was. Every tap target is 48 px or taller.
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ClipboardIcon } from '@/features/events/components/icons';
import { ChevronIcon, SearchIcon } from '@/features/personnel/components/ui';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { ChatIcon } from '../../components/chat';
import { fileKind, fileSize, listMemos, postedOn, type Category, type Memo } from '../../api';

const MIN_TERM = 2;
const DEBOUNCE_MS = 300;

const textLink =
    'inline-flex min-h-12 items-center rounded-sm px-2 text-base font-semibold text-maroon-700 underline-offset-2 hover:underline';

// What the memo holds, in words, so a row never relies on an icon alone. Short enough for 360 px.
// The size tells people what opening it costs on mobile data.
function contentsLine(memo: Memo): string {
    if (!memo.file) return 'Text only';
    return `${fileKind(memo.file.type)} · ${fileSize(memo.file.size)}`;
}

// Marks the searched words in a title, so it is clear why a memo matched.
function Highlight({ text, term }: { text: string; term: string }) {
    if (!term) return <>{text}</>;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return (
        <>
            {parts.map((part, i) =>
                i % 2 === 1 ? (
                    <mark key={i} className="rounded-sm bg-amber-100 text-stone-900">
                        {part}
                    </mark>
                ) : (
                    part
                ),
            )}
        </>
    );
}

// A small tile that says what the memo holds: PDF, DOC, IMG, or a page icon for text only.
const kindTile: Record<string, { label: string; tone: string }> = {
    PDF: { label: 'PDF', tone: 'bg-red-50 text-red-700' },
    Word: { label: 'DOC', tone: 'bg-sky-50 text-sky-800' },
    Image: { label: 'IMG', tone: 'bg-emerald-50 text-emerald-800' },
    File: { label: 'FILE', tone: 'bg-stone-100 text-stone-600' },
};

function MemoRow({ memo, term, search }: { memo: Memo; term: string; search: string }) {
    const tile = memo.file ? kindTile[fileKind(memo.file.type)] : null;
    return (
        <li>
            <Link
                to={`/me/memos/${memo.id}`}
                state={{ from: search }}
                className="flex min-h-16 items-center gap-3 px-3.5 py-3 transition-colors hover:bg-stone-50 active:bg-stone-100"
            >
                <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-control text-[0.6875rem] font-bold tracking-[0.04em] ${tile ? tile.tone : 'bg-stone-100 text-stone-500'}`}
                    aria-hidden="true"
                >
                    {tile ? tile.label : <ClipboardIcon className="size-5" />}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[0.9375rem] font-semibold text-pretty break-words text-stone-900">
                        <Highlight text={memo.title} term={term} />
                    </span>
                    <span className="mt-0.5 block truncate text-[0.8125rem] text-stone-500 tabular-nums">
                        {memo.category_label} · {postedOn(memo.posted_at)}
                        <span className="sr-only">, {contentsLine(memo)}</span>
                    </span>
                </span>
                {memo.file && (
                    <span
                        className="shrink-0 text-xs text-stone-500 tabular-nums"
                        aria-hidden="true"
                    >
                        {fileSize(memo.file.size)}
                    </span>
                )}
                <ChevronIcon className="size-4 shrink-0 text-stone-400" />
            </Link>
        </li>
    );
}

function SkeletonRows() {
    return (
        <>
            {[0, 1, 2, 3].map((row) => (
                <li key={row} aria-hidden="true" className="flex items-center gap-3 px-3.5 py-3">
                    <div className="size-11 shrink-0 animate-pulse rounded-control bg-stone-200" />
                    <div className="flex-1 space-y-2.5">
                        <div className="h-4 w-4/5 animate-pulse rounded bg-stone-200" />
                        <div className="h-3 w-3/5 animate-pulse rounded bg-stone-200" />
                    </div>
                </li>
            ))}
        </>
    );
}

function EmptyPanel({
    icon,
    title,
    children,
}: {
    icon: ReactNode;
    title: string;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center px-6 py-10 text-center md:py-14">
            <span className="flex size-11 items-center justify-center rounded-control border border-stone-200 bg-white text-maroon-700">
                {icon}
            </span>
            <p className="mt-4 text-lg font-semibold text-balance text-stone-900">{title}</p>
            {children}
        </div>
    );
}

function FilterIcon({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
        </svg>
    );
}

// The category picker. A native <dialog> drawn as a floating island: inset 12 px from the edges with
// fully rounded corners, so the page still shows around it. The choice only applies on "Show".
function FilterSheet({
    open,
    current,
    all,
    categories,
    onApply,
    onClose,
}: {
    open: boolean;
    current: string;
    all: number;
    categories: Category[];
    onApply: (category: string) => void;
    onClose: () => void;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const titleId = useId();
    const [pending, setPending] = useState(current);

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            opener.current = document.activeElement as HTMLElement | null;
            setPending(current);
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
            opener.current?.focus();
            opener.current = null;
        }
    }, [open, current]);

    const options = [
        { value: '', label: 'All memos', count: all },
        ...categories.map((c) => ({ value: c.value, label: c.label, count: c.count })),
    ];
    const found = options.find((o) => o.value === pending)?.count ?? 0;

    return (
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            // The dialog has no padding of its own, so a click on it is a click on the backdrop.
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            className="animate-dialog-in m-3 mt-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-[1.75rem] bg-white p-0 text-stone-900 shadow-[0_0_0_1px_rgb(24_24_27/0.06),0_20px_48px_rgb(24_24_27/0.22)] outline-none backdrop:animate-backdrop-in backdrop:bg-stone-950/30 sm:m-auto"
        >
            <div className="px-4 pt-2.5 pb-4">
                <div
                    aria-hidden="true"
                    className="mx-auto mb-1 h-1 w-9 rounded-full bg-stone-300"
                />
                <div className="flex min-h-12 items-center justify-between">
                    <h2 id={titleId} className="text-lg font-semibold">
                        Filter memos
                    </h2>
                    <button
                        type="button"
                        onClick={() => setPending('')}
                        className={`${textLink} -mr-2 text-[0.9375rem]`}
                    >
                        Reset
                    </button>
                </div>
                <fieldset className="mt-1">
                    <legend className="px-1 pb-1.5 text-[0.8125rem] font-semibold text-stone-500">
                        Category
                    </legend>
                    {options.map((o) => {
                        const on = pending === o.value;
                        const empty = o.count === 0 && o.value !== current;
                        return (
                            <label
                                key={o.value}
                                className={`flex min-h-13 items-center gap-3 border-t border-stone-100 px-1 text-base ${empty ? 'text-stone-400' : 'cursor-pointer'}`}
                            >
                                <input
                                    type="radio"
                                    name="memo-category"
                                    value={o.value}
                                    checked={on}
                                    disabled={empty}
                                    onChange={() => setPending(o.value)}
                                    className="size-5 shrink-0 accent-maroon-700"
                                />
                                <span className={`flex-1 ${on ? 'font-semibold' : ''}`}>
                                    {o.label}
                                </span>
                                <span className="text-sm text-stone-500 tabular-nums">
                                    {o.count}
                                </span>
                            </label>
                        );
                    })}
                </fieldset>
                <button
                    type="button"
                    onClick={() => onApply(pending)}
                    className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-maroon-700 px-5 text-base font-semibold text-white transition-colors hover:bg-maroon-800 active:bg-maroon-800"
                >
                    Show {found} {found === 1 ? 'memo' : 'memos'}
                </button>
            </div>
        </dialog>
    );
}

export function MemoSearch() {
    const [params, setParams] = useSearchParams();
    const q = params.get('q') ?? '';
    const category = params.get('category') ?? '';
    const [text, setText] = useState(q);
    const input = useRef<HTMLInputElement>(null);

    const setFilter = (next: { q?: string; category?: string }) => {
        const merged = { q, category, ...next };
        setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '')), {
            replace: true,
        });
    };

    // Search waits for a short pause in typing and starts at 2 letters. Clearing is instant.
    useEffect(() => {
        const trimmed = text.trim();
        const next = trimmed.length >= MIN_TERM ? trimmed : '';
        if (next === q) return;
        const timer = window.setTimeout(
            () => setFilter({ q: next }),
            next === '' ? 0 : DEBOUNCE_MS,
        );
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text]);

    const memos = useInfiniteQuery({
        queryKey: ['memos', 'search', q, category],
        queryFn: ({ pageParam }) => listMemos({ q, category, page: pageParam }),
        initialPageParam: 1,
        getNextPageParam: (last) =>
            last.meta.current_page < last.meta.last_page ? last.meta.current_page + 1 : undefined,
        placeholderData: keepPreviousData,
    });

    const pages = memos.data?.pages ?? [];
    const rows = pages.flatMap((p) => p.data);
    const total = pages[0]?.meta.total ?? 0;
    const categories = pages[0]?.categories ?? [];
    const matches = categories.reduce((sum, c) => sum + c.count, 0);
    const filtered = q !== '' || category !== '';
    const categoryLabel = category
        ? (categories.find((c) => c.value === category)?.label ?? 'this category')
        : null;
    const tooShort = text.trim().length > 0 && text.trim().length < MIN_TERM;
    // A search is still on its way while the typed words differ from the one in the URL.
    const typing = !tooShort && text.trim() !== q && text.trim() !== '';
    const refreshing =
        (memos.isFetching && !memos.isFetchingNextPage && !memos.isPending) || typing;
    const nothingPosted = memos.isSuccess && !filtered && total === 0;

    const clear = () => {
        setText('');
        setParams({}, { replace: true });
        input.current?.focus();
    };

    const summary = memos.isPending
        ? 'Loading memos...'
        : `${total} ${total === 1 ? 'memo' : 'memos'}${q ? ` for "${q}"` : ''}`;

    const [sheetOpen, setSheetOpen] = useState(false);

    return (
        <div className="mx-auto max-w-2xl">
            <h1 className="text-[1.625rem] leading-tight font-bold tracking-[-0.025em] text-stone-900">
                Memos
            </h1>
            <p className="mt-1 text-base text-pretty text-stone-600">
                Policies and advisories from DRRMO.
            </p>

            {memos.isError && !memos.data ? (
                <div className="mt-6 space-y-3">
                    <Alert tone="error">
                        The memos did not load. Check your connection and try again.
                    </Alert>
                    <Button
                        variant="secondary"
                        block
                        loading={memos.isFetching}
                        onClick={() => void memos.refetch()}
                    >
                        {memos.isFetching ? 'Retrying...' : 'Retry'}
                    </Button>
                </div>
            ) : nothingPosted ? (
                <div className="mt-6 rounded-card bg-white ring-1 ring-stone-200">
                    <EmptyPanel icon={<ClipboardIcon className="size-5" />} title="No memos yet">
                        <p className="mt-1 text-base text-stone-600">New memos show up here.</p>
                    </EmptyPanel>
                </div>
            ) : (
                <>
                    {/* Search and the filter button share one row. The button turns dark while a
                        category is chosen. */}
                    <div className="mt-5 flex items-start gap-2">
                        <form
                            role="search"
                            onSubmit={(e) => e.preventDefault()}
                            className="min-w-0 flex-1"
                        >
                            <label htmlFor="memo-search" className="sr-only">
                                Search memos
                            </label>
                            <div className="relative">
                                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-500" />
                                <input
                                    ref={input}
                                    id="memo-search"
                                    type="search"
                                    enterKeyHint="search"
                                    autoComplete="off"
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    placeholder="Search titles and memo text"
                                    aria-describedby="memo-search-hint"
                                    className="block min-h-12 w-full rounded-[0.75rem] border border-transparent bg-white pr-12 pl-11 text-base text-stone-900 shadow-[0_0_0_1px_rgb(24_24_27/0.06),0_1px_2px_rgb(24_24_27/0.06)] transition-colors placeholder:text-stone-500 focus:border-maroon-700 focus:ring-3 focus:ring-maroon-700/15 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
                                />
                                {text !== '' && (
                                    <button
                                        type="button"
                                        onClick={clear}
                                        className="absolute top-0 right-0 flex size-12 items-center justify-center rounded-control text-stone-500 transition-colors hover:text-stone-900 active:bg-stone-100"
                                    >
                                        <svg
                                            viewBox="0 0 24 24"
                                            className="size-5"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.8"
                                            strokeLinecap="round"
                                            aria-hidden="true"
                                        >
                                            <path d="M6 6l12 12M18 6 6 18" />
                                        </svg>
                                        <span className="sr-only">Clear search</span>
                                    </button>
                                )}
                            </div>
                            <p
                                id="memo-search-hint"
                                className={`mt-1.5 text-sm text-stone-600 ${tooShort ? '' : 'sr-only'}`}
                            >
                                Type at least {MIN_TERM} letters to search.
                            </p>
                        </form>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            disabled={memos.isPending}
                            onClick={() => setSheetOpen(true)}
                            className={`flex size-12 shrink-0 items-center justify-center rounded-[0.75rem] shadow-[0_0_0_1px_rgb(24_24_27/0.06),0_1px_2px_rgb(24_24_27/0.06)] transition-colors disabled:opacity-60 ${
                                category
                                    ? 'bg-stone-900 text-white active:bg-stone-800'
                                    : 'bg-white text-stone-700 hover:text-stone-900 active:bg-stone-100'
                            }`}
                        >
                            <FilterIcon className="size-[1.375rem]" />
                            <span className="sr-only">
                                Filter by category{categoryLabel ? `, ${categoryLabel} chosen` : ''}
                            </span>
                        </button>
                    </div>

                    {/* The count sits above the card, like the section labels on Reports. */}
                    <div className="mt-2 flex min-h-12 items-center justify-between gap-3">
                        <p
                            className="min-w-0 truncate text-sm text-stone-600 tabular-nums"
                            aria-live="polite"
                        >
                            {summary}
                        </p>
                        {/* The chosen category, as one chip. Tapping it removes the filter. */}
                        {categoryLabel && (
                            <button
                                type="button"
                                onClick={() => setFilter({ category: '' })}
                                className="-mr-1 flex min-h-11 shrink-0 items-center"
                            >
                                <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-stone-900 px-3.5 text-sm font-semibold whitespace-nowrap text-white active:bg-stone-800">
                                    {categoryLabel}
                                    <svg
                                        viewBox="0 0 24 24"
                                        className="size-3.5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.2"
                                        strokeLinecap="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M6 6l12 12M18 6 6 18" />
                                    </svg>
                                </span>
                                <span className="sr-only">, remove filter</span>
                            </button>
                        )}
                    </div>

                    <section
                        aria-label="Results"
                        aria-busy={memos.isPending || refreshing || undefined}
                        className="relative overflow-hidden rounded-card bg-white ring-1 ring-stone-200"
                    >
                        {/* A thin line while a new search loads over the old rows. */}
                        <div
                            aria-hidden="true"
                            className={`absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-maroon-700/10 transition-opacity ${refreshing ? 'opacity-100' : 'opacity-0'}`}
                        >
                            <div className="h-full w-1/3 animate-pulse bg-maroon-700/60" />
                        </div>

                        {memos.isSuccess && rows.length === 0 ? (
                            <EmptyPanel
                                icon={<SearchIcon className="size-5" />}
                                title={`No memos match${q ? ` "${q}"` : ''}${categoryLabel ? ` in ${categoryLabel}` : ''}`}
                            >
                                <p className="mt-1 text-base text-stone-600">
                                    Try other words or check the spelling.
                                </p>
                                <button
                                    type="button"
                                    onClick={clear}
                                    className={`${textLink} mt-2`}
                                >
                                    Clear search
                                </button>
                                <div className="mt-4 flex flex-col items-center border-t border-stone-200 pt-4">
                                    <Link to="/me/messages/office" className={`${textLink} gap-2`}>
                                        <ChatIcon className="size-5" />
                                        Ask DRRMO
                                    </Link>
                                </div>
                            </EmptyPanel>
                        ) : (
                            <ul
                                className={`enter-each divide-y divide-stone-100 transition-opacity ${refreshing ? 'opacity-60' : ''}`}
                            >
                                {memos.isPending && <SkeletonRows />}
                                {rows.map((m) => (
                                    <MemoRow
                                        key={m.id}
                                        memo={m}
                                        term={q}
                                        search={params.toString()}
                                    />
                                ))}
                            </ul>
                        )}
                    </section>

                    {memos.hasNextPage && (
                        <div className="mt-4 space-y-2 text-center">
                            <p className="text-sm text-stone-600 tabular-nums">
                                Showing {rows.length} of {total}
                            </p>
                            <Button
                                variant="secondary"
                                block
                                loading={memos.isFetchingNextPage}
                                onClick={() => void memos.fetchNextPage()}
                            >
                                {memos.isFetchingNextPage ? 'Loading...' : 'Show more memos'}
                            </Button>
                        </div>
                    )}
                    {memos.isError && memos.data && (
                        <div className="mt-4">
                            <Alert tone="error">
                                More memos did not load. Check your connection and try again.
                            </Alert>
                        </div>
                    )}

                    <FilterSheet
                        open={sheetOpen}
                        current={category}
                        all={matches}
                        categories={categories}
                        onApply={(next) => {
                            setFilter({ category: next });
                            setSheetOpen(false);
                        }}
                        onClose={() => setSheetOpen(false)}
                    />
                </>
            )}
        </div>
    );
}
