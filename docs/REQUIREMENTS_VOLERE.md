# Requirements Specification (Volere)

ZPPSU DRRMO Personnel Event Assignment and Monitoring System (DRRMO EAMS).

This document follows the Volere Requirements Specification Template by James and Suzanne Robertson. It was written from the project documents and the code as they stand on 19 December 2026. It describes what the system is required to do and how we can tell that it does it.

**How to read a requirement.** Each requirement is written as a shell with an ID, type, event or use case, description (the heading), rationale, originator, fit criterion and priority. The Type field holds the Volere section number. Priority uses Must, Should and Could. It was assigned while writing this document and still needs the owner's confirmation (see issue OI-9).

**ID prefixes.** FR functional, LF look and feel, UH usability and humanity, PE performance, OE operational, MS maintainability and support, SE security, CU cultural, LC legal and compliance, CN constraint, BUC business use case, OI open issue.

---

# Project drivers

## 1. The purpose of the project

### 1a. The problem

The ZPPSU Disaster Risk Reduction and Management Office (DRRMO) staffs campus events with hand made duty lists and chat reminders. Double bookings are easy to miss, people forget duties, site reports arrive in different places, and the office cannot see where responders are during an event.

### 1b. Goals

Replace the manual process with one small web app. The DRRMO plans events and assigns Marshals and Volunteers. The system tells people, reminds them, collects site reports and shows approximate positions on a campus map, within the Data Privacy Act of 2012.

| Goal | Measure of success |
|---|---|
| Faster staffing | An admin staffs an event in under 10 minutes, and the system catches double bookings and inactive volunteers. |
| Reliable notice | Every assigned person gets an email and can see the duty on a phone without help. |
| One view of the field | The director reads all site reports for an event in one feed. |
| Private location data | Only the admin, and people the admin grants for a limited time, can see anyone's location. |

## 2. The stakeholders

| Stakeholder | Role in the project | Interest |
|---|---|---|
| Project owner (John Fredrick Lim) | Client contact, decision maker, developer | A working system and a capstone paper |
| DRRMO head | Client. Privacy contact and interim data protection officer | Safe events and lawful handling of data |
| Admin and Director (one Admin role) | Primary user on desktop | Planning, assigning, watching the field, records |
| Marshal | Primary user on a phone | Knowing duties, sharing location on duty, reporting |
| Volunteer | Primary user on a phone | Same as Marshal, only while marked active |
| Coordinator | Secondary user | Seeing event notices for their department |
| Designated reporter | A person given a time limited grant | Sending 2-hourly site reports |
| Reviewer marshals (up to two) | Named by an admin | Answering emergencies and watching reports |
| Records officer and other custom roles | Secondary users | Only the screens an admin switches on |
| National Privacy Commission | Regulator | Compliance with RA 10173 |
| ZPPSU | Parent institution | Branding, hosting, data protection officer |
| Server maintainer | Operations (not yet named) | Uptime, backups, updates |

The system is sized for about 30 to 60 users.

## 3. Mandated constraints

| ID | Constraint | Fit criterion |
|---|---|---|
| CN-1 | The system is a web app. There are no native mobile apps. | Everything runs in a current browser. |
| CN-2 | Stack is Laravel 13, PHP 8.3, React 19 and MySQL 8, in one repository on one server. | The CI build passes on this stack. |
| CN-3 | Running cost is free where possible: free hosting, free email tier, free map tiles. | No paid service is needed to run the system. |
| CN-4 | Notifications use email and in app or web push alerts. No SMS. | No SMS gateway is configured. |
| CN-5 | Location is read only while the page is open. No background tracking. | No ping is sent when the page is closed. |
| CN-6 | Time zone is Asia/Manila for everything. | Times shown and scheduled jobs use Manila time. |
| CN-7 | One developer on a student timeline. | Modules are small and can be built one at a time. |
| CN-8 | Development and test data is made up. Emails end in `@example.test`. | No real personal data is in the repository. |

## 4. Naming conventions and terminology

| Term | Meaning |
|---|---|
| Event | A campus activity that needs DRRMO people |
| Duty requirement | A need inside an event: duty, role, station, headcount and shift time |
| Assignment | One person placed on one requirement. Statuses: assigned, acknowledged, on_duty, completed, cancelled, no_show |
| Routine duty | A duty session without an event |
| Ping | One recorded location point sent from a phone on duty |
| Report slot | A site report due at a set time during a shift |
| Emergency report | An urgent report sent by a person on duty |
| Grant | A time limited extra permission for one person, optionally tied to one event |
| Station (team) | Security (Crowd Control), ERT or Fire Suppression |
| DPO | Data Protection Officer |

The data dictionary and table ownership are in `docs/DATABASE.md` and `docs/MODULES.md`.

## 5. Relevant facts and assumptions

### 5a. Facts

- Web GPS only works while the page is open and the screen is on, so the map is approximate.
- Geolocation and screen wake lock need HTTPS.
- On an iPhone, push alerts need the app added to the Home Screen.
- A web push cannot play a custom sound. The alarm plays inside the open app.
- Free email tiers have a daily limit (Brevo is about 300 a day, to be confirmed before launch).
- RA 10173 treats location history of identifiable people as personal information.

### 5b. Assumptions

- A1. Admin and Director share the Admin role.
- A2. Assignment statuses are the six listed in section 4.
- A3. Reminders go out at 6:00 PM the evening before a shift and 1 hour before it.
- A4. Report slots are due every 2 hours from shift start. A shorter shift gets one slot at shift end. A slot is overdue after 15 minutes and missed after 60.
- A5. A designated reporter also holds an assignment in that event.
- A6. One person has one role. Admins and Coordinators have no team.
- A7. Admins create accounts. Volunteers can also ask for an account, which an admin approves.
- A8. A domain name is available for HTTPS.

---

# Project requirements

## 6. The scope of the work

### 6a. Context

The work is the planning and running of DRRMO coverage at ZPPSU. It touches these adjacent systems: an email server (SMTP), the browser push services of Google, Apple and Mozilla, and map tile providers (OpenStreetMap, optionally Esri satellite imagery). There is no integration with other university systems.

### 6b. Business use cases

| ID | Event | Actor | Summary |
|---|---|---|---|
| BUC-1 | An event is planned | Admin | Create the event and duty requirements, assign people, publish |
| BUC-2 | The evening before a shift | Marshal, Volunteer | Get a reminder and acknowledge |
| BUC-3 | A marshal starts routine duty | Marshal | Start and end a duty without an event |
| BUC-4 | A shift starts and ends | Marshal, Volunteer | Start duty, share location, end duty |
| BUC-5 | A shift is in progress | Admin | Watch the map and report feed |
| BUC-6 | A report falls due | Designated reporter | Send a site report |
| BUC-7 | Someone needs guidance | Everyone | Search memos, send a message |
| BUC-8 | Plans change | Admin | Change or cancel an assignment and tell the person |
| BUC-9 | A volunteer's availability changes | Admin | Set active or inactive |
| BUC-10 | Extra access is needed | Admin | Give or revoke a grant, edit roles |
| BUC-11 | An emergency happens on duty | Person on duty, reviewers | Report, alert, acknowledge, resolve |
| BUC-12 | A person wants urgent alerts | Everyone | Turn on phone alerts |
| BUC-13 | Accomplishments are due | Everyone, Admin | Produce summaries and Word reports |
| BUC-14 | A person joins | Volunteer, Admin | Sign up or be added, then consent |
| BUC-15 | Records are reviewed | Admin, any person | Audit log, data export, retention |

Step by step flows are in `docs/USER_FLOWS.md`.

## 7. Business data model

The main entities are Person (with department, team, role and emergency contacts), Role, Permission and Grant, Event, Duty requirement, Assignment, Duty session, Location ping, Site report, Emergency report, Notification, Memo, Message, Consent record and Audit log. The system has 28 domain tables across seven modules. See `docs/DATABASE.md` for the diagram and fields.

## 8. The scope of the product

### 8a. In scope

Personnel records, roles and permissions, event planning and assignment, email and push notification, duty monitoring with a map, site and emergency reports, routine duty, memos and messages, accomplishment reports, audit, consent, retention and data export.

### 8b. Out of scope

Guards, Staff and OJT roles, QR attendance, SMS, native apps, background location tracking, a real time map, group chat, general file sharing, payroll, attendance sheets and university system integration. Planned routine shifts are not built.

## 9. Functional requirements

### 9a. Accounts, sign in and consent

#### FR-01: The system shall let a person sign in with email and password and sign out.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Only known users may see duty data. |
| Originator | Project owner |
| Fit criterion | A correct pair signs in. A wrong password and an unknown email give the same message. After sign out, no page or API answer of that user can be opened. |
| Priority | Must |

#### FR-02: The system shall let a person set or reset a password by an emailed link.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Admin created accounts need a safe first password. |
| Originator | Project owner |
| Fit criterion | The link sets a password of at least 12 characters. All older sessions of the account stop working. |
| Priority | Must |

#### FR-03: The system shall let a volunteer request an account, confirm the email with a 6 digit code, and wait for approval.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Volunteers can join without the admin typing every record. |
| Originator | Project owner |
| Fit criterion | The code expires after 10 minutes and locks after 5 wrong tries. The account cannot sign in until approved. |
| Priority | Should |

#### FR-04: The system shall let an admin approve or reject sign up requests with a reason.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | The office controls who joins. |
| Originator | Project owner |
| Fit criterion | The applicant gets the result by email. A rejected account stays locked out and keeps the reason. |
| Priority | Should |

#### FR-05: The system shall show the privacy notice on first login and whenever its version changes, and record the agreement.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Consent must be informed and provable. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | Until the person agrees, other API calls answer 403 with code consent_required. The record holds version, time and IP. |
| Priority | Must |

#### FR-06: The system shall ask for location consent before the first Start duty and let the person withdraw it.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-4 |
| Rationale | Location is sensitive and optional. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | Without consent, duty cannot start. Withdrawal blocks new duty, ends routine duty at once and tells admins. |
| Priority | Must |

### 9b. People

#### FR-07: The system shall let an authorised user create, edit, list and search people by role, team, status, department and name.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | The roster is the base of all assignments. |
| Originator | Project owner |
| Fit criterion | Each filter returns only matching people. A user without people.view gets 403. |
| Priority | Must |

#### FR-08: The system shall import people from a CSV file using a downloadable template.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Entering many people by hand is slow. |
| Originator | Project owner |
| Fit criterion | The file is checked first. A valid file creates all the people. If any row has an error, the errors are listed and nobody is created. |
| Priority | Should |

#### FR-09: The system shall keep departments, teams, event types, duty types and campus locations as editable lists.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | Office names change without code changes. |
| Originator | DRRMO office |
| Fit criterion | An admin can add, edit and remove entries on the Manage lists screen. |
| Priority | Should |

#### FR-10: The system shall let people edit their own contact number and emergency contacts.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-14 |
| Rationale | People keep their own data correct. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | A person can change only their own entries. An admin opening someone's contacts is audited. |
| Priority | Must |

#### FR-11: The system shall let an authorised user set a volunteer active or inactive with a reason and keep the history.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-9 |
| Rationale | Inactive volunteers must not be assigned. |
| Originator | Project owner |
| Fit criterion | An inactive volunteer is missing from candidates and cannot start duty. The history shows old value, new value, reason, who and when. |
| Priority | Must |

### 9c. Roles and access

#### FR-12: The system shall give each person one role and let an admin edit the permissions of each role.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-10 |
| Rationale | Access follows the job. |
| Originator | Project owner |
| Fit criterion | A saved change takes effect on the person's next app load. Locked cells are refused and nothing changes. |
| Priority | Must |

#### FR-13: The system shall let an admin create, rename and delete custom roles and move people into roles.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-10 |
| Rationale | Offices have helpers with narrow jobs. |
| Originator | Project owner |
| Fit criterion | Built in roles cannot be renamed or deleted. A role with members cannot be deleted. Nobody can change their own role. |
| Priority | Should |

#### FR-14: The system shall let an admin give and revoke a time limited grant, optionally for one event.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-10 |
| Rationale | Some access is only needed for a day. |
| Originator | Project owner |
| Fit criterion | reports.submit needs an event. location.view cannot exceed 7 days. An ended or revoked grant is refused on the next call. |
| Priority | Must |

#### FR-15: The system shall let each person see their own role, permissions and grants in plain words.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-10 |
| Rationale | People should know what they may do. |
| Originator | Development team |
| Fit criterion | The My access page matches the permission checks of the server. |
| Priority | Could |

### 9d. Events and assignments

#### FR-16: The system shall let an admin create, edit, publish and cancel events.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | Events drive all duties. |
| Originator | Project owner |
| Fit criterion | A draft sends no notice. Publishing sends notices. |
| Priority | Must |

#### FR-17: The system shall let an admin add duty requirements with duty, role, station, headcount, shift times and instructions.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | Staffing is planned per post. |
| Originator | DRRMO office |
| Fit criterion | Each requirement shows assigned and acknowledged counts. |
| Priority | Must |

#### FR-18: The system shall list assignable candidates and flag conflicts.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | It prevents double booking. |
| Originator | Project owner |
| Fit criterion | Overlapping shifts and inactive volunteers cannot be assigned. |
| Priority | Must |

#### FR-19: The system shall warn when headcount is exceeded and require a reason to continue.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | Extra people are sometimes wanted, but on purpose. |
| Originator | DRRMO office |
| Fit criterion | Saving over headcount without a reason fails. The reason is audited. |
| Priority | Should |

#### FR-20: The system shall let a person see today's, upcoming and past duties and acknowledge an assignment.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-2 |
| Rationale | The office needs to know the duty was seen. |
| Originator | Project owner |
| Fit criterion | A person sees only their own duties. Acknowledging changes the status and time. |
| Priority | Must |

#### FR-21: The system shall let an admin change or cancel assignments and mark no-shows.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-8 |
| Rationale | Plans change. |
| Originator | Project owner |
| Fit criterion | The affected person is told. Cancelling someone on duty is blocked until duty ends. |
| Priority | Must |

#### FR-22: The system shall show a dashboard and a month, week and day calendar.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | The office needs the whole picture. |
| Originator | DRRMO office |
| Fit criterion | The dashboard shows today's events, unacknowledged duties, people on duty and no-show risk. |
| Priority | Should |

#### FR-23: The system shall let coordinators see notices of events for their department or the whole campus.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | Departments should know what is happening. |
| Originator | DRRMO office |
| Fit criterion | A coordinator sees no other department's events and no assignments. |
| Priority | Could |

#### FR-24: The system shall close ended events and mark no-shows on a schedule.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-4 |
| Rationale | Records stay correct without manual work. |
| Originator | Development team |
| Fit criterion | An assignment not started by shift end becomes no_show. |
| Priority | Should |

### 9e. Notifications

#### FR-25: The system shall email a person when an assignment is created, changed or cancelled.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-1 |
| Rationale | People must not depend on chat. |
| Originator | Project owner |
| Fit criterion | An email is queued for each change. A send that fails 3 times shows as failed and can be retried. |
| Priority | Must |

#### FR-26: The system shall send shift reminders at 6:00 PM the evening before and 1 hour before the shift.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-2 |
| Rationale | People forget. |
| Originator | Project owner |
| Fit criterion | Each reminder is sent at most once and skipped if the assignment changed or was cancelled. |
| Priority | Must |

#### FR-27: The system shall keep a notification log with type, status and date filters.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-15 |
| Rationale | The office can prove a notice was sent. |
| Originator | DRRMO office |
| Fit criterion | Every queued message has a row with its status. |
| Priority | Should |

#### FR-28: The system shall let a person turn web push on, send a test, mute, set quiet hours and remove devices.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-12 |
| Rationale | Urgent news must reach locked phones, on the person's terms. |
| Originator | Project owner |
| Fit criterion | Push is asked only after a tap. Urgent emergency alerts ignore quiet hours. Push text carries no names or places. |
| Priority | Should |

### 9f. Duty monitoring

#### FR-29: The system shall let an assigned person start and end duty.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-4 |
| Rationale | Duty time and location sharing need clear limits. |
| Originator | Project owner |
| Fit criterion | Start is allowed from 15 minutes before the shift. A duty left open ends 30 minutes after the shift. |
| Priority | Must |

#### FR-30: While on duty and with the page open, the system shall send a location point about every 30 seconds and queue points when offline.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-4 |
| Rationale | Campus signal is weak. |
| Originator | Project owner |
| Fit criterion | No point is accepted before start or after end, apart from queued points inside the allowed window. Queued points upload after reconnecting. |
| Priority | Must |

#### FR-31: The system shall show a clear banner while location is being shared and keep the screen awake where the browser allows.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-4 |
| Rationale | People must know they are being located. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The banner is visible during duty. It says when location is off or the screen may turn off. |
| Priority | Must |

#### FR-32: The system shall let permitted marshals start and end routine duty without an event.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-3 |
| Rationale | Coverage happens on ordinary days too. |
| Originator | DRRMO office |
| Fit criterion | Only one duty is open at a time. Routine duty ends by itself after 12 hours. |
| Priority | Should |

#### FR-33: The system shall show on-duty people on a campus map with last seen time, and draw a trail for one duty.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-5 |
| Rationale | The office can direct the nearest responder. |
| Originator | Project owner |
| Fit criterion | The map refreshes about every 30 seconds. Pins older than 5 minutes are greyed. Every view is audited. |
| Priority | Must |

### 9g. Site reports and emergencies

#### FR-34: The system shall create report slots every 2 hours for a designated reporter and remind them.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-6 |
| Rationale | The director needs regular news. |
| Originator | Project owner |
| Fit criterion | A slot appears 15 minutes before it is due, with reminders then and at the due time. |
| Priority | Must |

#### FR-35: The system shall let the reporter send a summary and an optional photo, keeping a draft when offline.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-6 |
| Rationale | Reports must not be lost. |
| Originator | Project owner |
| Fit criterion | A double submit keeps one report. A report after 15 minutes is marked late. |
| Priority | Must |

#### FR-36: The system shall mark slots overdue and missed and alert reviewers and admins.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-6 |
| Rationale | Silence can mean trouble. |
| Originator | DRRMO office |
| Fit criterion | Overdue at 15 minutes and missed at 60 minutes after the due time. |
| Priority | Must |

#### FR-37: The system shall give admins a report feed with filters, photos and a needs attention list.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-5 |
| Rationale | All news in one place. |
| Originator | Project owner |
| Fit criterion | Newest first, filtered by event, location and date. Reads are audited. |
| Priority | Must |

#### FR-38: The system shall let a person on duty send an emergency report with type, note and optional photo, also while offline.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-11 |
| Rationale | Help must be called quickly. |
| Originator | DRRMO office |
| Fit criterion | Reviewers and admins are alerted. A report sent twice is saved once. The place is taken from the latest ping. |
| Priority | Must |

#### FR-39: The system shall let reviewers acknowledge and resolve emergencies and escalate ignored ones.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-11 |
| Rationale | An emergency must not be missed. |
| Originator | DRRMO office |
| Fit criterion | A reminder goes after 2 minutes and escalation after 5 minutes without acknowledgement. |
| Priority | Must |

#### FR-40: The system shall let an admin name up to two reviewer marshals for all events.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-11 |
| Rationale | Someone must be responsible for watching. |
| Originator | Project owner |
| Fit criterion | Only active marshals can be chosen. Changes are audited. |
| Priority | Should |

### 9h. Memos and messages

#### FR-41: The system shall let authorised users post, edit and delete memos with PDF, DOCX or image files.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-7 |
| Rationale | Procedures belong in one library. |
| Originator | Project owner |
| Fit criterion | Files up to 10 MB are accepted and served only after a permission check. |
| Priority | Should |

#### FR-42: The system shall let everyone search, filter and read memos on a phone.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-7 |
| Rationale | Guidance is needed in the field. |
| Originator | DRRMO office |
| Fit criterion | Results appear after 2 typed characters and title matches rank first. |
| Priority | Must |

#### FR-43: The system shall offer messages with the DRRMO office and private messages between people.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-7 |
| Rationale | Quick questions should stay inside the system. |
| Originator | Project owner |
| Fit criterion | Admins cannot read a chat between two other people. |
| Priority | Should |

### 9i. Records and reports

#### FR-44: The system shall write an audit entry for sensitive actions and let authorised users read and filter the log.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-15 |
| Rationale | Accountability. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The actions in SECURITY_AND_PRIVACY.md section 4 create rows. The app cannot edit or delete them. |
| Priority | Must |

#### FR-45: The system shall let a person download their own data as JSON.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-15 |
| Rationale | Right of access. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The file holds only that person's data, and the export is audited. |
| Priority | Must |

#### FR-46: The system shall delete old data on a schedule.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-15 |
| Rationale | Keep data no longer than needed. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | Pings after 10 working days, photos after 1 year, notification rows after 6 months, audit rows after 3 years. |
| Priority | Must |

#### FR-47: The system shall show a person's accomplishment summary and produce a printable summary and an editable Word report.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-13 |
| Rationale | Personnel submit accomplishment reports. |
| Originator | DRRMO office |
| Fit criterion | Periods up to one year. Counted hours never pass the planned shift. The Word report shows no hours. |
| Priority | Should |

#### FR-48: The system shall give authorised users office totals, a people table, CSV export and their own office work report.

| Field | Value |
|---|---|
| Type | 9, functional |
| Event / use case | BUC-13 |
| Rationale | The office reports upward. |
| Originator | DRRMO office |
| Fit criterion | Viewing or exporting another person's data is audited. CSV also needs data.export. |
| Priority | Should |

## 10. Look and feel requirements

#### LF-01: The product shall look calm, official and trustworthy, like a university office.

| Field | Value |
|---|---|
| Type | 10, look and feel |
| Event / use case | All |
| Rationale | Users should take it seriously. |
| Originator | Project owner |
| Fit criterion | Screens follow docs/DESIGN_SYSTEM.md: no neon, glass, emoji or decorative patterns, and one clear main action per screen. |
| Priority | Should |

#### LF-02: The product shall use ZPPSU maroon and gold, with DRRMO orange only for live or urgent states.

| Field | Value |
|---|---|
| Type | 10, look and feel |
| Event / use case | All |
| Rationale | It belongs to both offices and urgency must stand out. |
| Originator | DRRMO office |
| Fit criterion | Colors come from the design tokens. Where both logos appear, ZPPSU is first. |
| Priority | Should |

## 11. Usability and humanity requirements

#### UH-01: Screens for non admins shall be made for phones first.

| Field | Value |
|---|---|
| Type | 11, usability |
| Event / use case | BUC-2, BUC-4 |
| Rationale | Field users only have phones. |
| Originator | Project owner |
| Fit criterion | No sideways scrolling at 360 to 430 px, and tap targets are at least 48 px. |
| Priority | Must |

#### UH-02: Admin screens shall be made for desktop first.

| Field | Value |
|---|---|
| Type | 11, usability |
| Event / use case | BUC-1, BUC-5 |
| Rationale | Planning needs wide tables and maps. |
| Originator | Project owner |
| Fit criterion | Laid out for 1280 px, with a simpler view on phones for dashboard, map and reports. |
| Priority | Should |

#### UH-03: Text shall be readable for people with low vision, and focus shall be visible.

| Field | Value |
|---|---|
| Type | 11, usability |
| Event / use case | All |
| Rationale | Outdoor use and accessibility. |
| Originator | Development team |
| Fit criterion | Text contrast meets WCAG AA (4.5 to 1). Keyboard focus has a visible outline. Reduced motion settings are honoured. |
| Priority | Should |

#### UH-04: Every screen shall have loading, empty, error and offline states with short, plain wording.

| Field | Value |
|---|---|
| Type | 11, usability |
| Event / use case | All |
| Rationale | Users should not be left guessing. |
| Originator | Development team |
| Fit criterion | Each page shows all four states where they apply. |
| Priority | Should |

#### UH-05: A new user shall be able to find and acknowledge a duty without training.

| Field | Value |
|---|---|
| Type | 11, usability |
| Event / use case | BUC-2 |
| Rationale | The office has no time to coach everyone. |
| Originator | Project owner |
| Fit criterion | In the field test, each tester does it from the email with no help. |
| Priority | Must |

## 12. Performance requirements

#### PE-01: Staffing one event shall be quick.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | BUC-1 |
| Rationale | This is the main reason for the system. |
| Originator | Project owner |
| Fit criterion | An admin staffs a typical event in under 10 minutes. |
| Priority | Should |

#### PE-02: The system shall handle the whole user group on one server.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | All |
| Rationale | Size of the office. |
| Originator | Development team |
| Fit criterion | 60 people sending a point every 30 seconds (about 2 inserts a second) causes no lost points. |
| Priority | Must |

#### PE-03: Field information shall reach the office quickly enough to act on.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | BUC-5 |
| Rationale | A real time map is not needed. |
| Originator | Project owner |
| Fit criterion | Online points and reports show within one 30 to 60 second refresh. |
| Priority | Must |

#### PE-04: Urgent alerts shall be sent before routine mail.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | BUC-11 |
| Rationale | Minutes matter. |
| Originator | DRRMO office |
| Fit criterion | Urgent pushes use the high priority queue, which the worker reads first. |
| Priority | Must |

#### PE-05: Uploads shall suit weak mobile data.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | BUC-6 |
| Rationale | Campus signal is poor. |
| Originator | Development team |
| Fit criterion | Photos are resized to 1600 px on the long side before upload. |
| Priority | Should |

#### PE-06: Scheduled jobs shall be safe to run twice.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | All |
| Rationale | Restarts happen. |
| Originator | Development team |
| Fit criterion | A repeated run creates no duplicate email or report slot. |
| Priority | Must |

#### PE-07: Data volume shall stay small.

| Field | Value |
|---|---|
| Type | 12, performance |
| Event / use case | All |
| Rationale | Free hosting has limits. |
| Originator | Development team |
| Fit criterion | Ten working days of pings stay under 100 MB. |
| Priority | Could |

## 13. Operational and environmental requirements

#### OE-01: The system shall run on one Linux server with Nginx, PHP-FPM 8.3, MySQL 8, a queue worker and cron.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | All |
| Rationale | Cheap and simple to keep. |
| Originator | Project owner |
| Fit criterion | A deploy following docs/DEPLOYMENT.md passes the smoke test. |
| Priority | Must |

#### OE-02: The system shall be served only over HTTPS.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | All |
| Rationale | Phones require it for GPS and it protects data. |
| Originator | Development team |
| Fit criterion | HTTP redirects to HTTPS with a valid certificate. |
| Priority | Must |

#### OE-03: The system shall work on current Chrome, Edge, Safari and Firefox.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | BUC-4 |
| Rationale | People use their own phones. |
| Originator | Development team |
| Fit criterion | Duty works on the phones marshals use. Screen wake lock needs Chrome 84, Safari 16.4 or Firefox 126 or newer. |
| Priority | Must |

#### OE-04: The system shall be installable to the home screen.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | BUC-12 |
| Rationale | It behaves like an app without a store. |
| Originator | Development team |
| Fit criterion | Android and iPhone can add it. The service worker never caches API data. |
| Priority | Should |

#### OE-05: The database and private files shall be backed up and restorable.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | All |
| Rationale | Data loss would stop operations. |
| Originator | Development team |
| Fit criterion | Nightly dump kept 14 days, copied off the server weekly, restore tested monthly. |
| Priority | Must |

#### OE-06: Releases shall be reversible.

| Field | Value |
|---|---|
| Type | 13, operational |
| Event / use case | All |
| Rationale | Bad releases happen. |
| Originator | Development team |
| Fit criterion | The rollback script returns to the previous release. |
| Priority | Should |

## 14. Maintainability and support requirements

#### MS-01: The code shall be split into modules that each own their tables.

| Field | Value |
|---|---|
| Type | 14, maintainability |
| Event / use case | All |
| Rationale | One developer must change parts safely. |
| Originator | Development team |
| Fit criterion | No module writes another module's tables. Cross module calls use contracts or events. |
| Priority | Should |

#### MS-02: Changes shall be checked automatically.

| Field | Value |
|---|---|
| Type | 14, maintainability |
| Event / use case | All |
| Rationale | Catch mistakes early. |
| Originator | Development team |
| Fit criterion | CI runs lint, static analysis, tests and build, and passes before merge. |
| Priority | Must |

#### MS-03: Each endpoint shall have a test for the forbidden case.

| Field | Value |
|---|---|
| Type | 14, maintainability |
| Event / use case | All |
| Rationale | Access rules must not slip. |
| Originator | Development team |
| Fit criterion | The test suite holds a refusal test for every protected endpoint. |
| Priority | Must |

#### MS-04: Documentation shall be kept with the code.

| Field | Value |
|---|---|
| Type | 14, maintainability |
| Event / use case | All |
| Rationale | A new maintainer can take over. |
| Originator | Project owner |
| Fit criterion | Behaviour, endpoint and table changes update the docs and the development log. |
| Priority | Should |

## 15. Security requirements

#### SE-01: Every endpoint shall check permission and, for personal records, ownership.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Least privilege. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | A request without the right gets 403. Lists return only own rows unless a permission allows more. |
| Priority | Must |

#### SE-02: Location data shall be visible only to admins or holders of an active location grant, and every view shall be audited.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Location misuse is the main risk. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | Others get 403. Each map load or trail view leaves an audit row (polling is grouped per 10 minutes). |
| Priority | Must |

#### SE-03: Sign in tokens shall be short lived and hidden from page scripts.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Limits damage from theft. |
| Originator | Project owner |
| Fit criterion | HttpOnly, SameSite=Lax cookies. Access token 15 minutes, refresh token 7 days, rotated, and reuse revokes the sign in. |
| Priority | Must |

#### SE-04: State changing requests shall be protected against cross site forgery.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Cookie sign in needs it. |
| Originator | Development team |
| Fit criterion | A request from a disallowed origin or without the required header is refused. |
| Priority | Must |

#### SE-05: The system shall limit repeated requests.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | BUC-14 |
| Rationale | Stops password and code guessing. |
| Originator | Development team |
| Fit criterion | Login allows 5 tries a minute per email and IP. Other limits follow SECURITY_AND_PRIVACY.md section 6. |
| Priority | Must |

#### SE-06: Passwords shall be at least 12 characters and stored only as hashes.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Protects accounts. |
| Originator | Development team |
| Fit criterion | Shorter passwords are refused. No plain password is stored. |
| Priority | Must |

#### SE-07: Uploaded files shall be checked and kept private.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Stops harmful or leaked files. |
| Originator | Development team |
| Fit criterion | Type is checked from content, names are random, and nothing is placed in the public folder. |
| Priority | Must |

#### SE-08: Record addresses shall use random public codes, not numbers.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Stops guessing and counting of records. |
| Originator | Development team |
| Fit criterion | URLs and API answers show codes. A code alone gives no access. |
| Priority | Should |

#### SE-09: No role change shall let a person raise their own or another's access above their own.

| Field | Value |
|---|---|
| Type | 15, security |
| Event / use case | All |
| Rationale | Stops escalation. |
| Originator | Development team |
| Fit criterion | Such requests get 403, and the last active admin cannot be removed. |
| Priority | Must |

## 16. Cultural requirements

#### CU-01: The product shall follow Philippine local practice for time and working days.

| Field | Value |
|---|---|
| Type | 16, cultural |
| Event / use case | All |
| Rationale | Users are in Zamboanga City. |
| Originator | DRRMO office |
| Fit criterion | Asia/Manila time is used. Working days are Monday to Friday for ping retention. Holidays are not skipped yet. |
| Priority | Should |

#### CU-02: The interface shall be in plain English with no playful or offensive wording.

| Field | Value |
|---|---|
| Type | 16, cultural |
| Event / use case | All |
| Rationale | It is an official university tool. |
| Originator | Project owner |
| Fit criterion | Review of screens finds no slang, emoji or blaming messages. |
| Priority | Should |

## 17. Legal and compliance requirements

#### LC-01: The system shall follow the Data Privacy Act of 2012 (RA 10173).

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | All |
| Rationale | The law applies to names, contacts and location. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The checklist in SECURITY_AND_PRIVACY.md section 2 has no open item at launch. |
| Priority | Must |

#### LC-02: Location shall be used only to coordinate safety and response, not to rate performance or record attendance.

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | BUC-4 |
| Rationale | Legitimate and proportionate purpose. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The privacy notice states it and no report derives attendance from location. |
| Priority | Must |

#### LC-03: Only needed personal data shall be collected.

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | All |
| Rationale | Proportionality. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | No birthdays, home addresses, ID numbers or photos of people are stored as profile data. |
| Priority | Must |

#### LC-04: A Data Protection Officer or Compliance Officer for Privacy shall be named.

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | All |
| Rationale | NPC Advisory 2017-01. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | The privacy notice names the contact. |
| Priority | Must |

#### LC-05: A breach response procedure with named people shall exist.

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | All |
| Rationale | Notification may be due within 72 hours. |
| Originator | RA 10173 (Data Privacy Act) |
| Fit criterion | Each step in SECURITY_AND_PRIVACY.md section 7 has a responsible person before launch. |
| Priority | Must |

#### LC-06: Map and tile providers' terms and attribution shall be respected.

| Field | Value |
|---|---|
| Type | 17, legal |
| Event / use case | BUC-5 |
| Rationale | Licence compliance. |
| Originator | Development team |
| Fit criterion | Attribution is always visible. Satellite tiles are used only with a valid key. |
| Priority | Should |

---

# Project issues

## 18. Open issues

| ID | Issue | Effect |
|---|---|---|
| OI-1 | Production deployment (S6.5) was closed at the maintainer's request. The app is live at zppsudrrmo.tech with HTTPS and email. No backup restore test is recorded. | OE-01, OE-02 and OE-05 are live, but the restore test is not recorded. |
| OI-2 | There is no seeder for the first admin account. | It is created by hand on first deploy. |
| OI-3 | Done: the field test (S6.6). The maintainer reports that the functionalities work as expected, with minor changes and updates. | No separate GPS, battery or signal readings are recorded for UH-05 or OE-03. |
| OI-4 | A data protection officer is not formally appointed. The DRRMO head acts for now. | LC-04 and LC-05 are open. |
| OI-5 | The DRRMO has not signed off the privacy notice wording (version 2026-12-v2). | Consent text may change, and everyone would agree again. |
| OI-6 | Retention periods for photos, audit log, notification log and routine duty rows need confirmation. | FR-46 may change. |
| OI-7 | Routine duty: who does it, whether shifts are planned, and how long rows are kept are not confirmed. | FR-32 may change. |
| OI-8 | Free service limits (email per day, Esri imagery key, Oracle idle reclaim) need checking before launch. | May affect cost and reliability. |
| OI-9 | Priorities and fit criteria in this document were written from the built system and need the owner's review. | Ratings may change. |
| OI-10 | No response time or uptime target has been agreed. | Performance requirements cannot cover them yet. |

## 19. Sources

`docs/PROJECT_PLAN.md`, `docs/PLANNING_SUMMARY.md`, `docs/USER_FLOWS.md`, `docs/MODULES.md`, `docs/SECURITY_AND_PRIVACY.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/DESIGN_SYSTEM.md`, `docs/BACKLOG.md`, `CONTRIBUTING.md` and the module route files under `app/Modules`.
