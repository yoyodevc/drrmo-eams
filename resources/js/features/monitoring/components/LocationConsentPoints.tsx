// What the location consent dialog says before the first Start duty, event or routine.
// Keep it in line with the "Your location during duty" section of the privacy notice.
export function LocationConsentPoints() {
    return (
        <>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-stone-700">
                <li>
                    When: only during an event shift or a routine duty you started, while this page
                    is open. Nothing is sent before Start duty or after End duty.
                </li>
                <li>Who sees it: DRRMO office staff who are allowed to view locations.</li>
                <li>How long: kept for 10 working days, then deleted.</li>
                <li>It is not used to check attendance or rate your work.</li>
            </ul>
            <p className="mt-3 text-sm text-stone-600">
                You can stop sharing any time from your profile.
            </p>
        </>
    );
}
