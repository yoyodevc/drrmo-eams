# User Flows

These are the "day in the life" flows. Each one lists the device, the steps, the screens, the API calls, the permission checked, what is written, and what can go wrong. Screen names match SCREENS.md. Endpoint paths match MODULES.md.

---

## Flow 1. Before the event (Admin, desktop)

**Steps**
1. Admin opens Events and clicks New event. Fills in title, location, start and end, department (or campus wide). Saves as draft.
2. On the event page, adds duty requirements: for example "Crowd control, Marshal, station Gate A, 6 people, 7:00 AM to 12:00 NN, gather at the main gate".
3. Clicks Assign on a requirement. A side panel lists candidates. Each candidate shows team, status and warning chips ("overlapping shift", "inactive").
4. Ticks people and saves. If the headcount is exceeded, a dialog asks for a reason.
5. Publishes the event. Emails go out.
6. Later, the event page shows a progress bar per requirement: assigned, acknowledged.

**Screens:** A-Events list, A-Event detail, A-Assignment editor.

**API:** `POST /api/events`, `POST /api/events/{event}/requirements`, `GET /api/requirements/{id}/candidates`, `POST /api/requirements/{id}/assignments`, `PATCH /api/events/{event}` (status published), `GET /api/events/{event}`.

**Permission:** `events.manage`, `assignments.manage`.

**Written:** EVENT, EVENT_DUTY_REQUIREMENT, ASSIGNMENT (status assigned, assigned_by, assigned_at, override_reason), NOTIFICATION (queued), AUDIT_LOG (assignment created, override).

**What can go wrong**
- Inactive volunteer selected: blocked, cannot be overridden.
- Overlapping shift: blocked, shown in the candidate list as a red chip.
- Headcount exceeded: warning, allowed with a reason.
- Double click on Save: the unique `(user_id, requirement_id)` index stops duplicates. The button disables while saving.
- Session expired: API returns 401, the app keeps the form state and shows the login dialog.
- Email bounces: NOTIFICATION becomes failed after 3 tries and shows on the dashboard. The assignment still exists and is visible in the app.

---

## Flow 2. Evening before (Marshal, mobile)

**Steps**
1. At 6:00 PM the marshal gets an email: "Duty tomorrow: Foundation Day, Crowd control, 7:00 AM, Main gate". The button opens the app.
2. If not logged in, the login screen appears, then the assignment.
3. The assignment detail shows event, place, shift, duty type, instructions and a small static map of the location.
4. The marshal taps Acknowledge. The button turns into a green "Acknowledged" label.

**Screens:** M-Login, M-Assignment detail.

**API:** `GET /api/me/assignments/{id}`, `POST /api/me/assignments/{id}/acknowledge`.

**Permission:** `assignments.own` plus ownership.

**Written:** ASSIGNMENT (status acknowledged, acknowledged_at), AUDIT_LOG is not needed for acknowledge (low risk), NOTIFICATION (reminder marked sent).

**What can go wrong**
- No signal: the page shows "You're offline. Acknowledge will be sent when you reconnect." The action is retried when the browser fires `online`.
- Assignment cancelled since the email: the page shows "This duty was cancelled" instead of the button.
- Email link opened on another phone: works, because it is just a link to the app plus a normal login.

---

## Flow 2b. Routine duty (Marshal, mobile)

**Steps**
1. On a day without an event, the marshal opens My duties and sees the Daily duty card at the top.
2. They tap Start in the routine duty dock at the bottom of My duties. There is no post to pick. First time only: the location consent screen.
3. The card turns ember and shows "On routine duty since 7:02 AM at Main gate". Pings go out every 30 seconds while the page is open, as in Flow 3.
4. They can send an emergency from the card. It shows as "Routine duty" in the reviewer's inbox.
5. They tap End duty and confirm. Sharing stops.

**Screens:** M-My assignments (Daily duty card), M-Location consent. Admin: A-Live map (sky blue Routine pin, Routine duty filter, End routine duty).

**API:** `GET /api/me/duty-session`, `POST /api/me/duty-session/start`, `POST /api/me/duty-sessions/{id}/pings`, `POST /api/me/duty-sessions/{id}/emergencies`, `POST /api/me/duty-session/end`.

**Permission:** `duty.routine` (Marshal by default) and `location.send_own`, active status, location consent.

**Written:** DUTY_SESSION, LOCATION_PING, EMERGENCY_REPORT, AUDIT_LOG (`duty_session.started`, `duty_session.ended`).

**What can go wrong**
- Already on event duty: Start duty is refused with "You are already on duty for Foundation Day. End it first."
- Starts an event shift while on routine duty: routine duty ends by itself (source `switched`). The event Start duty button warns first.
- Forgets to end it: it ends by itself after 12 hours (source `system`), or an admin ends it from the map (source `admin`).
- Withdraws location consent: routine duty ends at once (source `withdrawn`).

---

## Flow 3. Start of shift (Marshal, mobile)

**Steps**
1. Within 15 minutes of shift start, My assignments shows the duty at the top with a big Start duty button.
2. First time only: the location consent screen. The marshal agrees.
3. The browser asks for location permission. The marshal allows it.
4. The app requests a screen Wake Lock, starts `watchPosition`, and shows a fixed banner: "Location is being shared with DRRMO. Keep this page open."
5. Pings go out every 30 seconds.

**Screens:** M-My assignments, M-Location consent, M-Assignment detail (on duty state).

**API:** `POST /api/consents` (purpose location_tracking), `POST /api/me/assignments/{id}/start-duty`, `POST /api/me/assignments/{id}/pings`.

**Permission:** `assignments.own`, `location.send_own`, active volunteer status, location consent.

**Written:** CONSENT_RECORD, ASSIGNMENT (on_duty, duty_started_at), LOCATION_PING.

**What can go wrong**
- GPS permission denied: duty still starts (the person is present), the banner turns amber "Location is off", and the admin map lists them under "No location". Help text explains how to enable location in Chrome and Safari.
- Wake Lock not supported or refused: banner adds "Your screen may turn off. Keep the app open."
- Tapping Start duty too early (more than 15 minutes before): button disabled with the time it becomes active.
- Volunteer was set inactive after assignment: start is blocked with "Your status is inactive. Contact DRRMO."
- Weak signal: points pile up in the local queue and upload later. The banner shows "3 updates waiting to send".

---

## Flow 4. During the shift (Admin, desktop)

**Steps**
1. Admin opens Live map. It loads satellite imagery centred on the campus.
2. Each on-duty person is a pin with name, duty and "last seen 40 s ago". Pins older than 5 minutes turn grey. A side list shows "Not pinged in 5 min" and "No location".
3. The map refreshes every 30 seconds.
4. Admin clicks a person to see their trail for this shift.
5. Admin switches to the Report feed.

**Screens:** A-Live map, A-Report feed.

**API:** `GET /api/map/latest?event_id=` (polled), `GET /api/map/trail/{assignment}`, `GET /api/reports`.

**Permission:** `location.view`, `reports.view`.

**Written:** AUDIT_LOG (one row per map load and trail view; polling refreshes are grouped into one row per 10 minutes per admin to avoid noise).

**What can go wrong**
- Tile provider down or key missing: switch to the OSM layer automatically and show a note.
- Admin on a phone: the map works in a simple full-screen view.
- A person granted `location.view` after the grant ends: API returns 403, the page explains the access has ended.

---

## Flow 5. Every 2 hours (Designated reporter, mobile)

**Steps**
1. Fifteen minutes before a slot is due, the reporter gets an email and, if the app is open, an in-app banner "Site report due at 11:00 AM".
2. They open Report form, type a short summary ("Crowd steady at gate 2, one minor injury handled by ERT"), optionally take a photo.
3. They submit. The slot shows as submitted.
4. The director sees it at the top of the Report feed.

**Screens:** M-Report slots and form, A-Report feed.

**API:** `GET /api/me/report-slots`, `POST /api/me/report-slots/{id}` (multipart).

**Permission:** `reports.submit` grant for this event, plus ownership of the slot's assignment.

**Written:** SITE_REPORT (summary, photo_path, submitted_at, status), NOTIFICATION (reminder), and if late: NOTIFICATION (overdue alert to admins).

**What can go wrong**
- No signal at submit: the form saves a draft locally and retries. The summary is never lost.
- Photo too large: the phone resizes it before upload. If upload still fails, the summary can be sent without the photo.
- Double submit: the second request finds the slot already submitted and returns the existing report.
- Missed slot: after due + 15 minutes the slot becomes overdue and admins get an alert. The reporter can still submit, and it is marked late.
- Grant ended mid-shift: no new slots are created. Existing pending slots stay submittable until their due time.

---

## Flow 6. Anytime (Everyone, mobile)

**Steps**
1. The person opens Memos and types "fire drill procedure".
2. Results show while typing (after 2 characters, 300 ms debounce). Category chips filter results.
3. They tap a memo. The text shows inline, or the PDF opens in the phone's viewer.

**Screens:** M-Memo search, M-Memo viewer.

**API:** `GET /api/memos?q=fire drill&category=`, `GET /api/memos/{id}`, `GET /api/memos/{id}/file`.

**Permission:** `memos.view`.

**Written:** nothing.

**What can go wrong**
- Typos ("fire dril"): search uses MySQL FULLTEXT in boolean mode with prefix matching, then falls back to `LIKE` on title words. Results are ranked with title matches first.
- Large PDF on weak data: the list shows file size before opening.
- No results: show the categories and "Ask DRRMO" which opens the DRRMO chat in Messages.

---

## Flow 7. End of shift (Marshal, mobile)

**Steps**
1. The marshal taps End duty and confirms.
2. The app sends any queued pings, stops `watchPosition`, releases the Wake Lock and hides the banner.
3. The assignment shows Completed.

**Screens:** M-Assignment detail.

**API:** `POST /api/me/assignments/{id}/pings` (flush), `POST /api/me/assignments/{id}/end-duty`.

**Permission:** `assignments.own`.

**Written:** ASSIGNMENT (completed, duty_ended_at), LOCATION_PING (last points).

**What can go wrong**
- Forgot to tap End duty: `monitoring:auto-end-duty` ends it 30 minutes after shift end and marks it completed.
- Offline at end: the end action is queued with the pings and sent on reconnect. Pings captured after the tap are discarded on the phone.
- Phone died during the shift: the map shows the last ping. Auto end still runs.

---

## Flow 8. Changes (Admin, desktop)

**Steps**
1. Admin opens the event and changes a shift time, or cancels one person's assignment with a reason.
2. The system emails the affected person: "Your duty changed" or "Your duty was cancelled".

**Screens:** A-Event detail, A-Assignment editor.

**API:** `PATCH /api/requirements/{id}`, `PATCH /api/assignments/{id}`, `POST /api/assignments/{id}/cancel`.

**Permission:** `assignments.manage`, `events.manage`.

**Written:** EVENT_DUTY_REQUIREMENT or ASSIGNMENT (cancelled_at, cancel_reason), NOTIFICATION, AUDIT_LOG (with before and after values).

**What can go wrong**
- Shift time change creates an overlap for someone already assigned: the save shows the conflict list and asks for confirmation.
- Cancelling someone who is on duty: blocked. They must end duty first, or the admin uses "End duty for this person", which is audited.
- Reminder already queued for the old time: the reminder job re-checks the assignment before sending, so stale reminders are skipped.

---

## Flow 9. Volunteer availability (Admin, desktop)

**Steps**
1. Admin opens People, filters Volunteers, and flips the Active switch for one person.
2. A dialog asks for a reason ("Exam week"). Saves.
3. The volunteer no longer appears in candidate lists.

**Screens:** A-People list, A-Person profile.

**API:** `PATCH /api/people/{user}/status`.

**Permission:** `volunteers.toggle`.

**Written:** USER (status), VOLUNTEER_STATUS_LOG (old, new, reason, changed_by, changed_at), AUDIT_LOG.

**What can go wrong**
- The volunteer has future assignments: the dialog lists them and offers "Cancel these assignments too" (each cancellation emails them). Default is to keep them and show a warning on the event.
- Volunteer is on duty right now: the change is allowed, but the current shift is not interrupted.

---

## Flow 10. Exceptional access (Admin, desktop)

**Steps**
1. Admin opens Access control, Temporary access, and clicks Give access.
2. Picks the person, the permission (`reports.submit`), the event, start and end time, and a reason ("Designated reporter, gate 2").
3. Saves. The person sees the Reports tab during the grant window.

**Screens:** A-Temporary access.

**API:** `POST /api/grants`, `POST /api/grants/{id}/revoke`.

**Permission:** `access.manage`.

**Written:** PERMISSION_GRANT, AUDIT_LOG, NOTIFICATION (optional email "You are the site reporter for ...").

**What can go wrong**
- End before start, or `reports.submit` without an event: validation error.
- `location.view` longer than 7 days: validation error.
- Person has no assignment in that event: warning "This person cannot submit reports until assigned". Allowed, because the assignment may come later.
- Grant expires mid-session: the next API call is refused and the tab disappears after the next `/api/me` refresh (every 5 minutes or on navigation).

---

## Flow 11. Roles and permissions (Admin, desktop)

**Steps**
1. Admin opens Access control, Roles, and clicks New role.
2. Names it ("Records officer"), adds a short description and picks what it starts with: the basics, or a copy of another role.
3. On the role's Permissions tab the admin turns on "View audit log" and "Export lists", then presses Save changes in the save bar.
4. On the People tab the admin clicks Add people, picks one or more people and moves them into the role.
5. To compare roles, the admin opens Permission matrix, ticks boxes across several roles and saves once.
6. The people in the role see the new screens the next time their app loads.

**Screens:** A-Roles, A-Role detail, A-Permission matrix. The person sees M-My access.

**API:** `POST /api/roles`, `PUT /api/roles/permissions`, `POST /api/roles/{role}/members`, `PATCH /api/roles/{role}`, `DELETE /api/roles/{role}`.

**Permission:** `access.manage` (Admin only, never granted).

**Written:** ROLE, ROLE_PERMISSION, USER (role_id, through Personnel), AUDIT_LOG.

**What can go wrong**
- A locked cell is sent anyway (for example the map for Marshal): the whole save is refused and nothing changes.
- Two roles with the same name: validation error.
- Deleting a custom role that people still hold: refused until they are moved.
- The admin tries to move themselves: refused, so nobody locks themselves out.
- A person with `people.manage` but not `audit.view` tries to give someone the Records officer role: 403.

---

## Flow 12. Emergency on duty (Marshal or Volunteer, mobile, then reviewers)

**Steps**
1. A person on duty taps Report an emergency, picks medical, fire, security or other, adds a short note and an optional photo, and sends it.
2. The place comes from the person's latest ping. If the phone is offline, the report waits on the phone and is sent when the connection returns. Sending it twice saves it once.
3. The two reviewer marshals and the admins get an urgent alert: in app (with an alarm while the app is open), push and email. The alert text never carries names or places.
4. A reviewer opens the emergency, sees the type, note, photo and place, and taps Acknowledge. Later they tap Resolve and add a note.
5. If nobody acknowledges within 2 minutes the reviewers get one reminder. After 5 minutes the emergency is escalated and the admins are alerted again.
6. The next site report form lists the emergencies since the previous report.

**Screens:** M-Emergency report, M-Emergency inbox, A-Reports (Needs attention and Emergencies tabs).

**API:** `POST /api/me/assignments/{assignment}/emergencies`, `GET /api/emergencies`, `GET /api/emergencies/{emergency}`, `POST /api/emergencies/{emergency}/acknowledge`, `POST /api/emergencies/{emergency}/resolve`, `GET /api/me/alerts`.

**Permission:** the sender needs a live assignment on duty. Reviewers need `reports.view` (the two reviewer marshals hold it for every event, set by an admin on Report reviewers).

**Written:** EMERGENCY_REPORT, NOTIFICATION (in app, email and push rows), AUDIT_LOG (`emergency.sent`, `emergency.acknowledged`, `emergency.resolved`, and a row each time a reviewer opens the place).

**What can go wrong**
- No ping yet: the report is saved without a place.
- The phone is offline: the report is queued and a notice shows that it is still waiting.
- Nobody is set as reviewer: the admins still get the alert.
- Push is off on the reviewer's phone: the in app alert and the email still arrive.

---

## Flow 13. Turn on phone alerts (Everyone, mobile)

**Steps**
1. On an iPhone the person first adds the app to the Home Screen. Android Chrome needs nothing extra.
2. The person opens Me, then Alerts, reads the short explanation and taps Turn on alerts on this phone. The browser asks for permission only after that tap.
3. The same tap unlocks the alert sound inside the app.
4. The person can send a test, mute sound or push, set quiet hours, or remove a device.

**Screens:** M-Alerts settings.

**API:** `GET /api/me/push`, `POST /api/push/subscribe`, `DELETE /api/push/subscribe`, `PUT /api/me/alert-settings`, `POST /api/push/test`, `DELETE /api/push/devices/{subscription}`.

**Permission:** signed in. A person can only remove their own devices.

**Written:** PUSH_SUBSCRIPTION, ALERT_PREFERENCE, AUDIT_LOG (`push.enabled`, `push.disabled`).

**What can go wrong**
- The browser permission is blocked: the screen explains how to allow it in the browser settings.
- iPhone and the app is not on the Home Screen: the screen shows the Add to Home Screen steps instead of the button.
- The push service says the device is gone: the device is removed and the person turns alerts on again.
- Silent mode and Do Not Disturb still apply to a push. A push cannot play a custom sound.


## Flow 14. Accomplishment report (Everyone, mobile; Admin, desktop)

**Steps**
1. A person opens Me, then My accomplishments. The page shows this month by default. They can pick last month or a custom range of up to one year.
2. They see events served, event and routine duty hours, reports sent, and a dated list of what they did.
3. Summary (PDF) opens a one-page sheet to print or save as PDF, with a button to copy the text.
4. Report (Word) downloads an editable .docx with the DRRMO header, natural sentences and no hours. The person edits it in Word if needed and submits it.
5. An admin opens Accomplishments in the sidebar. They see office totals and a people table, export the table as CSV, and open any person to read their summary or download their Word report.
6. An admin can also download their own Word report. It lists office work done in the system: events set up, personnel assigned, memos posted, emergencies resolved and access requests reviewed.

**Screens:** M-My accomplishments, A-Accomplishments, A-Person accomplishments.

**API:** `GET /api/accomplishments/me`, `GET /api/accomplishments/me/report.docx`, `GET /api/accomplishments/people/{code}`, `GET /api/accomplishments/people/{code}/report.docx`, `GET /api/accomplishments/office`, `GET /api/accomplishments/office.csv`.

**Permission:** a person reads only their own (`profile.own`). Another person or the office needs `accomplishments.view_all`. The CSV also needs `data.export`.

**Written:** nothing but AUDIT_LOG (`accomplishments.viewed`, `accomplishments.exported`) when an admin reads or exports someone else's. The summary is built from existing rows each time.

**What can go wrong**
- A duty was never ended: counted hours stop at the planned shift, and a routine session counts for at most 12 hours.
- The period is longer than one year: the server says to pick a shorter one.
- Cancelled and no show assignments do not count.
