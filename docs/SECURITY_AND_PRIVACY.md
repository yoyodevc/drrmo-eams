# Security and Privacy

This system handles names, phone numbers, emergency contacts and location. Under the Data Privacy Act of 2012 (RA 10173) location history of identifiable people is personal information, so it gets the strictest rules in the app.

## 1. Permission matrix

Permissions are codes defined in `PermissionMatrix`. Code checks them, so only a developer adds one. Roles are data. Every person has one role. An admin edits which permissions a role holds on the Roles and Permission matrix screens, and can add custom roles (section 1a). Extra access for one person comes from a time-limited grant. Almost every admin permission can be granted, so the office can lend a screen such as People or Events to one person for a while. `access.manage` and the permissions that only make sense for a role (`assignments.own`, `location.send_own`, `duty.routine`, `events.view_department`, `memos.view`, `messages.use`, `profile.own`) cannot be granted.

The table below is the **default** matrix: what the four built-in roles hold on a fresh install. `PermissionMatrixTest` checks the seeder against it. After install, the live matrix is whatever the admin saved, and every save is audited.

| Code | What it allows | Admin | Marshal | Volunteer | Coordinator | Grantable |
|---|---|---|---|---|---|---|
| `people.view` | List and view all people | ✓ | | | |  ✓ |
| `people.manage` | Create, edit, import people | ✓ | | | |  ✓ |
| `registrations.review` | Approve or reject sign up requests | ✓ | | | |  ✓ |
| `volunteers.toggle` | Set volunteer active or inactive | ✓ | | | |  ✓ |
| `access.manage` | Edit roles and their permissions, give and revoke grants | ✓ | | | | |
| `events.view_all` | See every event | ✓ | | | |  ✓ |
| `events.manage` | Create and edit events and requirements | ✓ | | | |  ✓ |
| `assignments.manage` | Assign, change, cancel | ✓ | | | |  ✓ |
| `events.view_department` | See event notices for own department or campus wide | ✓ | | | ✓ | |
| `assignments.own` | See and acknowledge own assignments, start and end own duty | | ✓ | ✓ (only while active) | | |
| `location.send_own` | Send own pings while on duty | | ✓ | ✓ | | |
| `duty.routine` | Start and end own routine duty (no event), sharing location while on it | | ✓ | | | |
| `location.view` | See the map and ping trails | ✓ | | | | ✓ (time limited) |
| `reports.submit` | Submit site reports for one event | ✓ | | | | ✓ (event scoped, required) |
| `reports.view` | Read the site report feed | ✓ | | | | ✓ |
| `memos.view` | Search and read memos | ✓ | ✓ | ✓ | ✓ | |
| `memos.manage` | Post, edit, delete memos | ✓ | | | |  ✓ |
| `messages.use` | Send and read own messages and chats | ✓ | ✓ | ✓ | ✓ | |
| `messages.office_inbox` | Read and answer the DRRMO inbox | ✓ | | | |  ✓ |
| `notifications.view` | Read the notification log | ✓ | | | |  ✓ |
| `accomplishments.view_all` | See any person's and the office accomplishment summary | ✓ | | | |  ✓ |
| `audit.view` | Read the audit log | ✓ | | | |  ✓ |
| `data.export` | Export lists (CSV) | ✓ | | | |  ✓ |
| `profile.own` | Read own profile, edit own contact number and emergency contacts, export own data | ✓ | ✓ | ✓ | ✓ | |

Notes:

- An inactive volunteer can log in, read memos and messages, and see past assignments. They cannot be assigned and cannot start duty or send pings.
- `reports.submit` grants must have an `event_id`. A grant without one is rejected.
- Grants for `location.view` must end within 7 days. This covers the "have the option" answer: the admin can give, for example, the ERT lead map access for one event day.
- A person who holds `people.manage` through a grant or a custom role cannot create, edit or import an admin. Section 1a has the general rule.
- Admin has every permission through the role. There is no "super admin bypass" in code. The admin role simply has all codes, so the audit and policy paths are the same for everyone.

### 1a. Roles and the locks

- **Built-in roles:** Admin, Marshal, Volunteer and Coordinator. They cannot be renamed or deleted, because code relies on them. Event requirements staff by Marshal and Volunteer.
- **Custom roles:** an admin adds one (for example "Records officer"), starting from the basics or from a copy of another role, then switches its permissions on. A custom role that holds any admin permission lands on the admin side after sign in. A custom role can be deleted once nobody holds it.
- **Locked cells.** Some cells never change, on any screen and in the API:
  - Admin always holds every permission.
  - `access.manage`, `location.view` and `reports.submit` belong to Admin only. Others reach the map or event reports only through a grant, which keeps location data admin only (section 2).
  - `assignments.own` and `location.send_own` belong to Marshal and Volunteer only. A custom role cannot go on duty.
  - `duty.routine` can only be held by Marshal or Volunteer. By default Marshal has it and Volunteer does not. An admin may switch it for either role on the Permission matrix.
  - `memos.view`, `messages.use` and `profile.own` belong to every role, so nobody loses the basics.
- **No escalation.** A person can give someone a role, or change the role of someone, only when they already hold every admin permission in that role. So a person with `people.manage` from a grant or a custom role can add volunteers but cannot create, edit or import an admin, or anyone in a role above their own. Only Admin holds `access.manage`, so only an admin edits roles or moves people between them.
- **Nobody changes their own role**, so an admin cannot lock themselves out. Moving people out of Admin is refused if no active admin would remain.
- **Alerts audit:** `push.enabled` and `push.disabled` (a device was added or removed). Push text is short and generic and never carries names, places or memo content. Push devices are personal data: they go out in My data and are deleted with the account.
- **Audit:** `role.created`, `role.updated`, `role.deleted`, `role.permissions_changed` (with the added and removed codes) and `person.role_changed` (with before and after).
- **Seeder:** running it again on deploy adds new permissions to the built-in roles that get them by default, and reapplies the locks. It never undoes an admin's edits or removes a custom role.

Scoping rule: every list query is filtered to the user's own rows unless the user has the matching `*.view_all` style permission. Policies check both the permission and ownership.

## 2. Data Privacy Act checklist

| Principle or right | How the system handles it | Status |
|---|---|---|
| Transparency, privacy notice | Notice shown on first login and whenever its version changes. States purpose, data collected, who sees it, retention, contact. | Done (S2.5) |
| Consent | Two records: privacy notice (needed to use the app), location tracking (needed to start duty). Stored with notice version, time and IP. | Done (S2.5, S4.2) |
| Legitimate purpose | Location is used only to coordinate safety and response during an event shift or a routine duty the person started. Not for attendance discipline or performance rating. Routine duty start and end times are not used for attendance. Written in the notice (version `2026-12-v2`). | Policy text, needs DRRMO sign-off |
| Proportionality, collect only what is needed | No birthdays, addresses, IDs or photos of people. Pings only while on event duty or on a routine duty the person started, and never before Start or after End. Routine duty ends by itself after 12 hours. | Done |
| Retention | Pings (event and routine): 10 working days. Routine duty rows (times and post only, no location): kept, period is the owner's call (suggested 1 year). Site report photos: 1 year (assumption). Audit log: 3 years (assumption). Notifications log: 6 months (assumption). Inactive accounts: reviewed yearly. | Pruned nightly (S6.3). Non-ping periods still need owner confirmation |
| Access control | Roles with an editable permission matrix, locked cells, a no escalation rule, policies, grants, scoped queries, admin-only location | Done (M2) |
| Audit trail | See section 4 | Done (S6.1) |
| Right to access | `GET /api/me/data-export` gives a person their own data as JSON. My accomplishments (Me tab) also gives a person their own duty summary, a printable one-page summary (PDF) and an editable Word report for any period up to one year. | Done (S6.2, S8.1) |
| Right to correct | People edit their own contact number and emergency contacts. Other corrections through the admin. | Done (S2.3) |
| Right to object or withdraw | A person can withdraw location consent. They then cannot start duty, and the admin is told so they can reassign. | Done (S4.2) |
| Security measures | HTTPS only, hashed passwords (bcrypt), private file storage, encrypted backups, least privilege on the server | Passwords and private storage are done. HTTPS is live. Backups and server setup were part of S6.5, closed with no restore test recorded |
| Breach response | See section 7 | Procedure written, needs a named responsible person |
| Data Protection Officer | None today. NPC Advisory 2017-01 says each government agency "shall designate a DPO" and allows a Compliance Officer for Privacy for a sub-unit under the DPO. | **Open decision for the owner** |

Direct messages: a person to person message is private to the two people. Admins cannot read it, and the DRRMO inbox does not list it. The people search shows names only, for active accounts only. Closed and waiting accounts cannot receive messages.

## 3. Consent flow

1. First login: the app shows the privacy notice (version, for example `2026-12-v2`). The person taps "I have read and agree". A CONSENT_RECORD row with purpose `privacy_notice` is written. Until then every API call except notice, consent and logout returns 403 with code `consent_required`.
2. First Start duty (event or routine): a second, short screen explains location sharing (when it runs, who sees it, how long it is kept). Agreeing writes purpose `location_tracking`. Then the browser asks for location permission.
3. If the notice version changes, step 1 repeats on the next login.
4. Withdrawal: Profile has a "Stop location consent" button. It sets `withdrawn_at`. Start duty is then blocked with a clear message, and an open routine duty ends at once (source `withdrawn`).
5. Notice `2026-12-v2` added routine duty to the location text, so everyone agrees again on their next sign in.

## 3a. Sign up and approval

- Sign up is public but only creates a volunteer. The account has `account_status` pending_email, then pending_approval, and cannot sign in, refresh or call the API until an admin approves it. A rejected account stays locked out and keeps the reason.
- The 6 digit email code is stored as an HMAC, works for 10 minutes, locks after 5 wrong tries and is sent at most once a minute. Sign up answers the same for an existing email.
- Agreeing to the privacy notice is required at sign up and is written as a `privacy_notice` consent row.
- Login names the account state only after the password was verified as right: the person is told to confirm the email, that the account waits for approval, that the request was not approved, or that the account is disabled. A wrong password or an unknown email always gets the same "wrong email or password" answer, so the screen cannot be used to find out which emails have accounts. Every such try counts toward the login throttle.
- Review needs `registrations.review` (admin only). The person is told the result by email.

## 4. Audit rules

Write an AUDIT_LOG row for:

- Assignment created, changed, cancelled, status override, headcount override (with reason)
- Permission grant created or revoked
- Role created, renamed or deleted, role permissions changed, a person moved to another role
- Volunteer status change
- Person created, role changed, account disabled
- Any view of location data: map load, trail view (one row per request, not per pin), for event and routine duty
- Routine duty: `duty_session.started` (with the post) and `duty_session.ended` (with the source: user, system, admin, switched or withdrawn)
- Reading site reports: `report.feed_viewed` (one row for each feed request), `report.viewed`, `report.photo_viewed`, and `attention.viewed`.
- Accomplishment summaries: `accomplishments.viewed` (one row each time an admin reads one person or the office) and `accomplishments.exported` (the office CSV, or another person's Word report). A person reading or downloading their own summary is not audited.
- Reviewer marshals changed: `report_reviewers.changed` (before and after ids).
- Emergency reports: `emergency.sent`, `emergency.acknowledged`, `emergency.resolved`, and every time a reviewer opens one (`emergency.location_viewed` when it carries a place, otherwise `emergency.viewed`) or its photo (`emergency.photo_viewed`). The place is location data: only the two global reviewer marshals and holders of `reports.view` can read it.
- Any delete: memo, event, requirement, emergency contact
- Any export: CSV lists, personal data export
- Login, logout, login failures above the throttle limit, password resets
- A refresh token used twice (`auth.token_reuse_detected`), which revokes that sign in
- Consent given or withdrawn
- Sign up requested, email confirmed, request approved or rejected (with the reason): `registration.requested`, `registration.email_verified`, `registration.approved`, `registration.rejected`

Audit rows are insert only. The app has no update or delete route for them, and the scheduled prune keeps them for 3 years.

## 4a. Signing out

- One sign out path. The app asks `POST /api/logout`. The server revokes the whole refresh token family of that device, denylists the access token and clears both cookies with the exact attributes they were set with. It answers 204 even when nobody is signed in.
- Only 401 and 419 count as "already signed out". Any other failure keeps the person signed in and shows "Could not sign out. Try again."
- On success the app throws away every cached answer, not only the user record, and blocks the quiet refresh, so nothing signs the person back in and nothing of the old user can show for the next one.
- A refresh that fails during normal use (the session was revoked, expired or ended in another tab) does the same: all state is cleared and the person lands on the login page.
- Other open tabs hear about a sign out through a browser broadcast and go to the login page at once.
- Every `/api` answer is sent with `Cache-Control: no-store, private`. A page restored by the Back button checks who is signed in again before it shows anything.
- There is no idle timeout and no "sign out on every device" yet.

## 4b. Cookies and the cookie notice

The system sets only essential cookies. There is no tracking, advertising or analytics cookie, so there is nothing optional to accept or reject. A public page at `/cookies` lists them, and a first visit message points to it.

| Cookie | Purpose | Kept for |
|---|---|---|
| `drrmo_access` | Access token (JWT). HttpOnly | 15 minutes |
| `drrmo_refresh` | Refresh token. HttpOnly, replaced on every use | 7 days |
| `drrmo-eams-session` | Technical session cookie from the web framework, set when a page opens. It does not sign anyone in. HttpOnly | 8 hours |
| `XSRF-TOKEN` | Technical protection token from the web framework | 8 hours |

- That Got it was pressed is kept in the browser's local storage under `drrmo:cookie-notice:v1`, not in a cookie. Raise the version when the notice changes in a way people should see again.
- `tests/Feature/Core/CookieNoticeTest.php` checks that the notice names exactly the cookies the server sets and states the real lifetimes. If a cookie is added or a lifetime changes, the test fails until the notice is updated.

## 5. HTTPS, cookies and headers

- HTTPS everywhere with Let's Encrypt. HTTP redirects to HTTPS. HSTS once the domain is stable.
- Auth is JWT in two HttpOnly, SameSite=Lax cookies. Page scripts never see a token (see ARCHITECTURE.md section 3).
- `.env` in production: a long random `JWT_SECRET` (`php artisan jwt:secret`, never shared or committed), `JWT_SECURE_COOKIES=true`, `AUTH_ALLOWED_ORIGINS` set to the real https origin only, `APP_DEBUG=false`.
- Changing `JWT_SECRET` signs everyone out. Do it if the secret may have leaked.
- Access tokens last 15 minutes. Refresh tokens last 7 days, are stored only as hashes, rotate on every use, and a reused one revokes its whole sign in.
- Headers from Nginx: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, a Content Security Policy that allows only our origin plus the two tile hosts for images.
- `Permissions-Policy: geolocation=(self), camera=(self)`.

## 6. Rate limits and upload rules

| Endpoint | Limit |
|---|---|
| `POST /api/login` | 5 per minute per email and IP |
| `POST /api/forgot-password` | 3 per 10 minutes per IP, and one email per account per minute |
| `POST /api/reset-password` | 10 per 10 minutes per IP |
| `POST /api/refresh` | 30 per minute per IP |
| `POST /api/register` | 5 per hour per IP |
| `POST /api/register/verify` | 10 per 10 minutes per IP, and 5 wrong tries per code |
| `POST /api/register/resend` | 3 per 10 minutes per IP, and one code per account per minute |
| `POST /api/me/assignments/{id}/pings` and `POST /api/me/duty-sessions/{id}/pings` | 10 requests per minute per user, max 50 points per request |
| `POST /api/me/report-slots/{id}` | 6 per minute per user |
| Other API | 120 per minute per user |

Uploads:

| Upload | Allowed types | Max size | Storage |
|---|---|---|---|
| Memo file | PDF, DOCX, JPG, PNG | 10 MB | `storage/app/private/memos`, served only through `GET /api/memos/{id}/file` after a policy check |
| Site report photo | JPG, PNG, HEIC converted to JPG | 8 MB before upload. The phone resizes to 1600 px on the long side before sending. | `storage/app/private/reports`, served through the API |

Files get random names. Original names are kept only in the database. MIME type is checked from the file content, not the extension. Nothing user-uploaded is ever placed in `public/`.

## 6a. Record links

URLs and API answers use a random public code for each record, not its number. This stops people from guessing other records or counting them. It is not a permission check: every endpoint still runs its policy or gate, and a guessed or shared code gives no access.

## 7. Breach response (short version)

1. Contain: log everyone out by running `php artisan jwt:secret --force` (new signing secret) and setting `revoked_at` on every row of `refresh_tokens`, rotate `APP_KEY` only if needed, change server and SMTP passwords.
2. Assess: use the audit log and server logs to find what data and whose.
3. Notify: the university DPO, and the National Privacy Commission and affected people within 72 hours when the NPC rules require it (NPC Circular 16-03, confirm current rules with the DPO).
4. Record: write what happened, what was done, and what changes to make.
5. The responsible person for each step must be named before launch.
