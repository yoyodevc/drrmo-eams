// No realtime server: the signed-in user's own pages ask again while they are on screen
// (TanStack Query pauses the timer in a hidden tab) and as soon as the app is brought back.
export const ME_LIVE = { refetchInterval: 15_000, refetchOnWindowFocus: 'always' } as const;
