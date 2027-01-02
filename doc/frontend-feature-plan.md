# Frontend feature plan (web-2, Phase 1a screens)

| Field   | Value |
| ------- | ----- |
| Status  | Proposed |
| Date    | 2026-12-26 |
| Scope   | `web-2/`: the staff screens, portal pages and platform console the Phase 1a pilot needs |
| Related | `frontend-implementation-plan.md` (the slice before this one), `frontend-architecture.md`, `prd.md` 6.x, 7, 8.5, 12, `backend-plan.md`, `error-codes.md` |

The first `web-2` slice (`frontend-implementation-plan.md`) built host routing, sign-in, signup, the session layer and BFF, the app shell, home dashboards, the onboarding wizard and the portal and admin shells. Every feature link in the staff sidebar (`features/shell/nav/config.ts`) and the portal menu (`features/portal/portal-nav.ts`) still opens "Coming soon" (`app/school/app/[...slug]`, `app/school/student/[...slug]`), and the admin console has only its home page.

The backend for Phase 1a is built (`backend-plan.md` M0–M8). This plan builds the screens on top of it, in the order a pilot school needs them, until the PRD 7 workflows run end to end in the browser: onboard a school, record daily attendance, bill and collect fees, publish exam results.

---

## 1. Principles

- **Routes follow the sidebar.** Each milestone replaces the "Coming soon" page for its sidebar items, at the `href` already in `NAV`. A route that isn't built keeps falling through to the catch-all.
- **Permission keys, not roles.** Pages, buttons and columns gate on the key of the endpoint behind them (`<Can>`, `use-permissions.ts`), as the sidebar does. The backend stays the authority: a 403 shows the shared "no access" state, never a broken page.
- **Scope is the backend's job.** Teachers with `assigned` scope get filtered lists and 404s outside their sections (`AccessScope`, `StudentScope`). The UI doesn't re-implement scope; it shows what the API returns and treats 404 as "not found or not yours".
- **Plan modules.** `GET /auth/me` carries `plan.modules`. A screen for a module the school doesn't have shows an upgrade note instead of calling the API (`MODULE_NOT_IN_PLAN`), and its sidebar items carry a badge.
- **Mobile first** (360 px): lists collapse to cards, attendance is a one-tap list, forms are one column. The marks grid is the one desktop-first screen, with a usable phone fallback (one student at a time).
- **Everything translated.** No literal UI text (the ESLint rule already enforces it); `en`, `bn` and `hi` catalogs stay in step (`messages.test.ts`). Money, numbers and dates only through `lib/format.ts`.
- **Long work is a job.** Imports, billing runs, tabulation, report cards, monthly registers, exports and promotions return a job; the UI polls `GET /jobs/:id` and offers the download when it finishes.
- **PDFs come from the backend.** The frontend downloads or opens them; it never lays out a printable document itself.

---

## 2. Milestones

| # | Milestone | Depends on | Estimate | Status |
| - | --------- | ---------- | -------- | ------ |
| F0 | Shared building blocks | — | 1.5 weeks | ☐ |
| F1 | Academic setup and staff | F0 | 2 weeks | ☐ |
| F2 | Students and guardians | F1 | 2.5 weeks | ☐ |
| F3 | Attendance and leave | F2 | 1.5 weeks | ☑ |
| F4 | Fees and finance | F2 | 2.5 weeks | ☐ |
| F5 | Exams and results | F2 | 2.5 weeks | ☑ |
| F6 | Notices and communication | F0 | 1 week | ☑ |
| F7 | Guardian and student portal | F3, F4, F5, F6 | 1.5 weeks | ☑ |
| F8 | Administration, settings and reports | F0 | 1.5 weeks | ☑ |
| F9 | Platform console | F0 | 1 week | ☑ |
| F10 | Pilot hardening | all | 1.5 weeks | ☐ |

About 19 weeks for one developer. F3, F4 and F5 don't depend on one another, so they can be reordered (fees first if a pilot school bills before its first exam). F6, F8 and F9 can run alongside any of them.

Every milestone ends with the **exit checks** of the previous plan: `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass in `web-2/`; the "Done when" scenarios have been tried by hand against the docker-compose stack at 360 px and on desktop; new strings exist in all three catalogs; the Playwright specs it adds pass with axe clean in light and dark.

---

## 3. F0. Shared building blocks

Built once, before the first feature screen, so every list, form and job looks and behaves the same.

API layer:

- [x] Decide the client: **orval** (2026-12-26). Compared with hey-api 0.99 on the full spec: orval calls our own `apiFetch` through a mutator (one place for the envelope, `ApiError`, session and password-change redirects, the CSRF header), adds 0.8 KB gzipped against hey-api's 4.4 KB client runtime, and splits output per Swagger tag. hey-api needed its own fetch wrapper to unwrap the envelope. Money is a JSON number (`MoneyColumn`), not a string.
- [x] Backend prerequisite: a usable OpenAPI document. Only 18 of 473 operations had a usable response type (entity schemas were empty, `Paginated<T>`, `void`, interfaces and object literals undocumented). Now entities are documented, paginated and empty responses have decorators, operation ids are short (`studentFindAll`), `x-tenant-id` is a security scheme, and `npm run openapi` writes `backend/openapi.json` without a database; CI fails on a stale document or a new undocumented response (`CLAUDE.md`, OpenAPI responses). 160 operations remain in `backend/openapi.untyped.json`; each milestone types the ones its screens call before generating against them (F1 needs none).
- [x] `npm run api:generate` in web-2 (`orval.config.ts`): orval over `../backend/openapi.json` into `src/api/generated/` (committed; ESLint and Prettier skip it; CI fails when it is stale), one file per Swagger tag, `client: 'react-query'`, `httpClient: 'fetch'` with `includeHttpResponseReturnType: false`. Its mutator `lib/api/orval-fetch.ts` drops the `/api` prefix and calls `apiRequest`, which returns `{ items, meta }` when the envelope has `meta`; hook errors are typed `ApiError`. Move the hand-written `features/*/api.ts` calls over as they are touched.
- [x] Query keys: the generated hooks own them (`["/api/departments", params]`, `["/api/departments/d1"]`); a mutation refreshes what it changed with `invalidateApi(queryClient, "/api/departments")` (`lib/api/invalidate.ts`: the path's lists and records, not its neighbours). Hand-written `features/*` keys stay until those calls move to the generated client.
- [x] Error messages: `apiErrorMessage` (`lib/forms/api-errors.ts`) maps codes to a generic `apiErrors` sentence (already exists, in use, not found, no access, network, …); a form passes its own sentences for feature codes (`messages: { DEPARTMENT_NAME_TAKEN }`). Validation errors carry `fields: [{ path, constraints, messages }]` from the backend (`common/errors/validation-errors.ts`), shown under each field by constraint (`serverFieldErrors`).

Components (`src/components/`):

- [x] `DataTable` (`components/data-table/`) on TanStack Table v9: server pages from the `meta` envelope (20/50/100 rows), page and filters in the URL through `useListParams` (nuqs; a filter change goes back to page 1, defaults stay out of the URL), column visibility, a card per row below `md`, skeleton, retry on failure, a "no access" state on 403, and separate empty and "no matches" states. Sorting waits for backend support (list endpoints take no sort parameter yet).
- [ ] Filter bar pieces: search box and select filter done (`data-table-filters.tsx`), session/class/section pickers done (entity pickers). A date range comes with the first list that filters by date (attendance, F3).
- [x] Entity pickers: `EntityPicker` (`components/entity-picker.tsx`, Base UI combobox) and `SessionPicker`, `ClassPicker`, `SectionPicker` (of a session, optionally a class), `SubjectPicker`, `EmployeePicker`, `StudentPicker`, `GuardianPicker` (`features/pickers`), taking and giving the record id. Sessions, classes, sections and subjects load once (up to 100) and filter locally; staff, students and guardians search the server (`?q=`, which the backend gained for staff and guardians) and load the chosen record by id when it isn't among the matches.
- [x] Form patterns: `useMutationForm` (react-hook-form + `zod/mini` + a TanStack mutation through the generated client) and `FormSheet` (create and edit in a side panel; asks before discarding changes); `useUnsavedChanges` warns on reload and holds the shell's links back (`<Link onNavigate>`, `UnsavedChangesDialog`). Departments are the reference: add, edit, delete, with a Playwright spec. Large records get a page form with the same hook when F2 needs one.
- [x] `ConfirmDialog` (`components/confirm-dialog.tsx`), with an optional required reason and an error line.
- [x] Jobs (`features/jobs`): `useJob` polls `GET /jobs/:id` (now typed, `JobDetailDto`) from 1 s up to 5 s until it succeeds or fails; `JobProgress` shows the bar, then the download or the failure; `trackJob` + `JobWatcher` (in the shell) follow a job after its page is left and toast when it is done, with a Download action.
- [x] `FileDrop` (`components/file-drop.tsx`): choose or drop a file, refused before sending when its type or size is wrong for the purpose (`lib/files/file-purposes.ts`, tested against the backend's `FILE_PURPOSES`); the feature uploads it through its generated endpoint. Downloads open the signed URL.
- [x] `StatusBadge` (`components/status-badge.tsx`): one look and one label per workflow state.
- [x] `ModuleGate` and `useHasModule` (`features/access`, plan modules tested against the backend's catalog), `NoAccess` (permission or plan; the table uses it on 403, by `MODULE_NOT_IN_PLAN`), and an "Upgrade" badge on sidebar items whose module the plan lacks (report cards, custom roles, custom domains).
- [x] Detail pages: `PageHeader` takes actions as children; `useRecordCrumb(name)` ends the breadcrumb with the record after a link to its list (Departments › Science).

Tests:

- [x] Vitest: `DataTable` URL binding and pagination, search debounce, form error mapping, `useMutationForm` with the department sheet, the leave guard, `JobProgress` polling, pickers' server search, upload checks.
- [x] Playwright support: `createSchool`, `openSchool` and `seedSchool` (`e2e/support/school.ts`) sign a school up and seed it through the API; `e2e/departments.spec.ts` is the first feature spec on them.

**Done when:** a sample list page (departments, F1) uses `DataTable`, filters survive a reload and the back button, and a job started on one page shows its result after navigating away.

---

## 4. F1. Academic setup and staff

PRD 6.4. Onboarding already links here, and every later milestone picks sessions, classes and sections.

| Screen | Route | Backend |
| ------ | ----- | ------- |
| Sessions | `/app/academics/sessions` | `/academic-years` (list, create, edit, set current, delete), `POST /academic-years/:id/rollover` (job) |
| Terms | inside the session detail | `/terms` |
| Classes and sections | `/app/academics/classes` | `/classes`, `/sections` (per session, shift, room) |
| Subjects and groups | `/app/academics/subjects` | `/subjects`, `/subject-groups`, `/subject-groups/:id/subjects` |
| Curriculum | `/app/academics/curriculum` | `/class-subjects` (type, group), `/class-subjects/:id/components`, `/class-subject-groups` |
| Teacher assignments | `/app/academics/teachers` | `/class-teachers`, `/subject-teachers` (effective-dated, `end`) |
| Shifts and rooms | `/app/academics/shifts-rooms` | `/shifts`, `/rooms`, `/periods` |
| Staff directory | `/app/staff` | `/employees` (photo, `invite`) |
| Departments, designations | `/app/staff/departments`, `/designations` | `/departments`, `/designations` (`default_role_id`) |

- [x] Sessions (`/app/academics/sessions`): list with the current one marked; add and edit in a sheet (end after start checked in the browser; overlap and duplicate names explained); make current with a confirmation; delete (refused for the current session, `SESSION_IS_CURRENT`); copy another session's sections, curriculum and teachers into one as a job (merge when it isn't empty), followed by the shell. Playwright: `e2e/sessions.spec.ts`. Terms are on the session page.
- [x] Classes and sections (`/app/academics/classes`): one card per class in level order, its sections in the session chosen (URL, default current) as chips; add a section inline with the next letter suggested; edit a section's name, shift, room and seats in a sheet; add, edit and delete classes. Deleting is refused for a class or section with students (`CLASS_HAS_STUDENTS`, new `SECTION_HAS_STUDENTS`); the class warning lists what goes with it. Playwright: `e2e/classes.spec.ts`.
- [x] Subjects (`/app/academics/subjects`): list with type and status filters, add and edit in a sheet, delete refused while a curriculum uses the subject (new `SUBJECT_IN_USE`; deleting would also drop it from curricula and students' choices), name and code taken explained. Playwright: `e2e/subjects.spec.ts`. Subject groups come with the curriculum screen.
- [x] Curriculum (`/app/academics/curriculum`): per class and session (URL), the subjects with how they're taken (compulsory, optional, 4th, elective), group, weekly classes and CQ/MCQ/practical/written/oral parts with full and pass marks, edited in one sheet and saved in one request (`PATCH /class-subjects/:id` now replaces the parts in a transaction and sets the total); the groups a class offers, with a new group made inline. Removing a subject an exam includes is refused (new `CLASS_SUBJECT_IN_EXAMS`). "Copy from class" wasn't built: copying a whole session is on the sessions page. Playwright: `e2e/curriculum.spec.ts`.
- [x] Teacher assignments: per section, the class teacher and subject teachers in effect today, with a change action that ends the current row and starts a new one on a date; ended rows shown as read-only history. Removing a subject from a class is refused once it has had teachers (`CLASS_SUBJECT_HAS_TEACHERS`), so that history stays.
- [x] Shifts and rooms (`/app/academics/shifts-rooms`): shifts, rooms and the periods of the day, each added and edited in a sheet (end after start). Deleting a shift that fee structures use (`SHIFT_IN_USE`) or a period attendance was taken by (`PERIOD_IN_USE`) is refused; the section sheet offers only rooms in use. Playwright: `e2e/shifts-rooms.spec.ts`.
- [x] Session page and terms (`/app/academics/sessions/<id>`, linked from the list): the session with links to its sections, curriculum and teachers; terms added and edited in a sheet with the date pickers bounded by the session. Terms can't overlap (`TERM_OVERLAP`), a duplicate name is explained (`TERM_NAME_TAKEN`), a term exams belong to stays (`TERM_IN_USE`), and narrowing a session past its terms is refused (`SESSION_TERMS_OUTSIDE`). Playwright: `e2e/terms.spec.ts`.
- [x] Staff directory (`/app/staff`, `/app/staff/<id>`, `/app/staff/designations`): list with search and designation, department and status filters (URL); add and edit in a sheet (optional fields clear on edit); profile with photo, details and sign-in; "Invite to sign in" (role defaults from the designation; slip password shown once for phone-only staff); designations with a default staff role. Deleting a current teacher is refused (`EMPLOYEE_HAS_ASSIGNMENTS`). `FormSelect` keeps selects whose options load later showing the saved choice. Playwright: `e2e/staff.spec.ts`.

**Done when:** an owner who finished onboarding can add a session, sections, a curriculum and teachers without leaving these screens, and a teacher assigned today sees that section in F3.

---

## 5. F2. Students and guardians

PRD 6.6. The largest milestone; everything after it starts from a student.

| Screen | Route | Backend |
| ------ | ----- | ------- |
| Directory | `/app/students` | `GET /students` (filters), `GET /students/export` |
| Admit | `/app/students/new` | `POST /students`, enrollment, guardians |
| Profile | `/app/students/[id]` | `GET /students/:id/overview` plus the sub-resources below |
| Import | `/app/students/import` | `/imports` (templates, upload, preview, commit job) |
| Promotions | `/app/students/promotions` | `/promotions/batches` (draft, items, commit, rollback) |
| ID cards, slips | `/app/students/id-cards` | `POST /sections/:id/id-cards`, `POST /sections/:id/credential-slips` |
| Certificates | `/app/students/certificates` | `/certificates`, `POST /students/:id/certificates`, revoke, PDF |
| Guardians | `/app/guardians` | `/guardians`, `portal-slip` |

- [x] Directory: session, class, section, status, gender and search filters; columns for student ID, roll, class/section and primary guardian phone; export as a job. `GET /students` rows now carry `placement` (class, section, roll in the filtered session, else the current one) and `primaryGuardian`. Playwright: `e2e/students.spec.ts`.
- [x] Admit form in steps (student, enrollment, guardians, optional details), a duplicate check on guardian phone (link the existing guardian), the student ID generated unless the school allows manual IDs (`numbering.allowManualStudentId`). One request, `POST /admissions` (new `AdmissionModule`), makes the student, guardians and enrollment in a transaction, with an `Idempotency-Key`; `GET /admissions/options` says whether an ID may be typed.
- [x] Profile (`/app/students/<id>`, linked from the directory): header with photo, ID, class, roll and status; edit details in a sheet (optional fields clear), photo upload, delete. Tabs in the URL (`?tab=`), offered only when the overview carries their part: overview (details, current class, this session's attendance, published results), guardians, addresses (present and permanent, division → district → upazila pickers), emergency contacts, documents (upload, download, verify, reject with a reason, delete), medical record, notes (health, disciplinary and counselling types only with `student_notes:read_sensitive`), and history (classes by session, status changes). Tabs other than overview, guardians and history load their own records when opened. Backend: `GET /students/:id/overview` is typed (`StudentOverviewDto`) and now says only whether a medical record exists (`medical: { recorded }`), so opening a profile no longer writes a `student_medical.viewed` audit row; the Medical tab reads the record from its own audited endpoint. Medical record (`ApiNullableResponse`), document download (`DownloadLinkDto`), the document upload body (now sends the file) and the geo units (`GeoUnitDto`) are typed; the address list joins its geo names. Vitest: `student-profile.test.tsx`.
- [x] Profile subjects and section tabs (current enrollment; `student_subjects:read`, `enrollments:read`): the student's group (changed with `enrollments:update`), the compulsory subjects of their group, chosen optional, elective and 4th subjects (add in a sheet offering only the group's subjects; the 4th-subject box only for 4th or optional ones and while none is chosen; remove with a confirmation), and choices outside the group marked as not counting. Moving to another active section of the same class (date, roll, reason, capacity override with its key) and the history of moves. Backend: the enrollment endpoints now check the caller's sections (`/enrollments/:id/subjects` read and write, `transfer`, `update`, `delete`, and `create` on the target section), 404 outside them, as `/transfers` already did; a student's enrollments load their group and the section's shift. Vitest: `enrollment-tabs.test.tsx`.
- [x] Profile, guardians: link a guardian already on file (`GuardianPicker`) or a new one (name plus a phone or an email; a phone already on file links that guardian, as on the admit form), with relation, main contact and emergency flags; change a link's relation and flags; unlink after a confirmation that warns when it is the main contact. Uses the existing `POST/PATCH/DELETE /students/:id/guardians` (`guardians:create|update|delete`). Vitest: `guardians-tab.test.tsx`.
- [x] Profile Playwright spec (`e2e/student-profile.spec.ts`, mobile and desktop): link a new guardian, print their slip, suspend the student with a reason and see it in History, then reach the child from the guardian's page. Linking (`POST`/`PATCH /students/:id/guardians`) now answers with the link's guardian loaded, as the list does. Inactive tabs use `text-muted-foreground` (the old `text-foreground/60` failed the axe contrast check).
- [x] Status change (`StatusSheet`, header button with `students:update`): offers only the moves `STATUS_TRANSITIONS` allows (a copy of the backend table); a reason is required except for re-admission, the date is optional, and leaving statuses say the current class closes. Vitest: `status-and-slip.test.tsx`.
- [x] Portal access: `PortalSlipButton` on the profile header (the student's own account) and on each guardian card and guardian page; it asks first, then shows the sign-in address, phone or email and the one-time password, with Print. `POST /students/:id/portal-slip` and `/guardians/:id/portal-slip` are typed (`PortalSlipDto`) and now also return `signInWith`.
- [x] Import (`/app/students/import`, the import in the URL): template download, session and mode, upload, progress, a preview with totals and row problems by row number, "import all" or "only the ready rows" as a job, then a summary linking the new students. `POST /imports` is typed (`StartImportResultDto`, the upload body sends the file) and the import's rows, totals and errors are classes. Row messages come from the backend in English. Vitest: `student-import.test.tsx`.
- [x] Promotions (`/app/students/promotions`, the batch in the URL): batch list, a new batch from session and class to the next session (roll order, shuffle), the batch with its summary, per-student outcome, next section and roll saved as they change, commit as a job, discard a draft, roll back within 24 hours. A refused commit (`PROMOTION_NOT_READY`) marks the students to fix. `GET /promotions/batches/:id` is typed (`PromotionPreviewDto`) and carries the session and class names. Vitest: `promotions.test.tsx`.
- [x] Guardians (`/app/guardians`): list with search, and a page per guardian with details (NID with `guardians:read_sensitive`), edit, sign-in slip, delete and their children. New `GET /guardians/:id/students` (`GuardianChildDto`, each child as a directory row, limited to the caller's sections). Vitest: `guardian-detail.test.tsx`.
- [x] ID cards and slips (`/app/students/id-cards`): pick a section, print its ID cards, or its sign-in slips for guardians, students or both, as jobs. Certificates (`/app/students/certificates`): list with student, type and status filters, issue (TC with a leaving reason, testimonial and character with conduct), PDF as a job, revoke with a reason. Vitest: `certificates.test.tsx`. Tests for these screens share `src/test/api.tsx` (`mockApi`, `renderApp`).

**Done when:** a school can import 200 students from the template, admit one by hand, change a status, issue a portal slip, and run a promotion and roll it back.

---

## 6. F3. Attendance and leave

PRD 6.7, workflow 7.2. The screen teachers use every morning, mostly on phones.

| Screen | Route | Backend |
| ------ | ----- | ------- |
| Take attendance | `/app/attendance/take` | `GET/PUT /attendance/sections/:id`, `GET /attendance/submission-status` |
| Registers | `/app/attendance/registers` | `GET /attendance/sections/:id` by date, `.../corrections` |
| Reports | inside registers | `/attendance/reports/daily`, `monthly-register` (PDF job), `defaulters`, `late-comers` |
| Leave requests | `/app/attendance/leaves` | `/student-leaves` (approve, reject, cancel, attachment) |
| Holidays | `/app/attendance/holidays` | `/holidays`, `POST /onboarding/templates/holidays/bd/apply` |
| Statuses | settings | `/attendance/statuses` |

- [x] Take attendance (`/app/attendance/take`; day, period and section in the URL): the sections the user may take (their scope from `GET /attendance/submission-status`), then a register with one tap per status, everyone Present (or Leave on approved leave) until saved, "Mark everyone", the period picker in period mode, and a sticky bar with the counts and Save. Only changes are sent, with an `Idempotency-Key`. Holidays and weekends say why the day is closed. Backend: the roster, submit, corrections, submission status and status endpoints are typed (`attendance-view.dto.ts`); the submission status now says the mode and lists the active periods (teachers can't read `/periods`), and in period mode works without a period (any period's register counts). Vitest: `take-attendance.test.tsx`. Playwright: `e2e/attendance.spec.ts`.
- [x] Changing a saved status (or an approved leave) asks for a reason before saving; a locked day is read-only without `attendance:edit_locked`; the register lists its corrections (student, old → new, reason, when; not yet who, since the API gives only a user id).
- [x] Submission status: the take-attendance board shows every section in the user's scope (all of them for school-wide roles) as taken (when) or not, with "n of m sections taken".
- [x] Registers (`/app/attendance/registers`, tab and filters in the URL): the day by class and section (attended %, sections taken or not, holiday names); a section's month as the register grid (holidays and weekends shaded, a symbol per day, totals) and its PDF (A4 or Legal, landscape) through the job; students below a threshold and students late at least some days over a range of the session. Each table downloads as CSV (`lib/csv.ts`, with a byte-order mark for Bangla in Excel). Backend: the four report responses are typed (`attendance-report-view.dto.ts`). Vitest: `registers.test.tsx`, `csv.test.ts`. Playwright: the third test in `e2e/attendance.spec.ts` (including the PDF download).
- [x] Leave requests (`/app/attendance/leaves`): list filtered by status, section and student, with class, days, reason, attachment download and the decision note; approve (says how many taken registers now show Leave), reject with a reason, withdraw a pending one; a new request entered for a guardian (the student's current enrollment is looked up, optional doctor's note). Someone who isn't the section's class teacher is told so (`NOT_CLASS_TEACHER`). Backend: approval (`ApprovedLeaveDto`) and the attachment link are typed; the attachment upload documents its file. Vitest: `leave-requests.test.tsx`.
- [x] Holidays (`/app/attendance/holidays`, the year in the URL): the year's holidays by month (dates, name in the viewer's language, type, classes or whole school), add and edit in a sheet (one day or a range, some classes or the whole school), delete. "Add Bangladesh holidays" applies the template for the year and lists the moon-dependent ones, each with "Add date" opening the sheet prefilled. Backend: new `POST /holidays/templates/bd/apply` behind `holidays:create` (the onboarding route needs `onboarding:manage`); both answer a typed `HolidayTemplateResultDto`. Vitest: `holidays.test.tsx`. Playwright: the second test in `e2e/attendance.spec.ts` (leave approved into a taken register, the template, a school holiday, a closed day).
- [x] Keyboard: ↑/↓ move between students, ←/→ change the status, and each one-letter symbol (`P`, `A`, `L`, `H`) sets it and moves on (PRD 8.5).

**Done when:** a teacher on a 360 px phone takes a section's attendance in under a minute, a correction needs a reason, and the monthly register PDF downloads.

---

## 7. F4. Fees and finance

PRD 6.10, workflow 7.3. Money is `bigint` minor units sent as strings; only `formatMoney` displays it and inputs convert through one helper.

| Screen | Route | Backend |
| ------ | ----- | ------- |
| Fee setup | `/app/fees/setup` | `/fee-heads`, `/fee-structures`, `/discount-types`, `/late-fine-rules`, `PATCH /settings/fees` |
| Invoices | `/app/fees/invoices` | `/invoices` (list, detail, cancel), `POST /invoices/billing-runs`, `GET /invoices/statement/:studentId` |
| Collect | `/app/fees/collect` | `GET /fees/dues`, `POST /payments` (`@Idempotent`), receipt PDF |
| Payments | `/app/fees/payments` | `/payments` (list, detail, cancel, PDF) |
| Approvals | `/app/fees/approvals` | `/fee-adjustments`, `/student-discounts` (approve, reject) |
| Expenses, ledger | `/app/expenses`, `/app/ledger` | `/expenses` (categories, attachments, void), `GET /expenses/book` |
| Reports | `/app/fees/reports` | `/fees/dues`, `/fees/reports/*` (defaulters, collection vs demand, head-wise, discounts, daily collection) |

- [x] Setup (`/app/fees/setup`, tabs in the URL): fee heads with frequency (a head in use can't be deleted, and the message says to turn it off instead), class fees per session with an amount per head, an optional due day and a running total, discount types (a percentage or a fixed amount, every head or some), late fines (once or per day up to a cap, after grace days), and the billing days (billing, due, grace, reminders, hiding results while fees are due) as `PATCH /settings/fees`. Money is typed in taka and goes through `lib/money.ts` (`parseMoney`, `moneyInput`, `parsePercent`; Bangla digits, commas and ৳ accepted); billing months already on a structure item are kept but not edited yet. Vitest: `fee-setup.test.tsx`, `money.test.ts`. Playwright: `e2e/fees.spec.ts`.
- [x] Billing run (`/app/fees/invoices`, "Bill a month"): pick the month and classes (none = every class), preview per class (students to bill, new lines, amount after discounts; nothing written), run it as a job, then the invoice list filtered to that month; the last runs are listed. Invoices: filtered by month, status, class, section and student, with an invoice's lines, what is billed, paid and due in a sheet (`?invoice=`), and cancelling one with nothing paid against it (with a reason; it stays listed as cancelled). Backend: new `POST /invoices/generate/preview`, sharing its planning step with the run so the two agree; the invoice list, detail, statement, create and cancel responses are typed (`invoice-view.dto.ts`). Vitest: `invoices.test.tsx`. Playwright: the second test in `e2e/fees.spec.ts`; the fees e2e suite checks the preview before and after a run.
- [x] Collect at the counter (`/app/fees/collect`, `?student=`): find a student by name, student ID or guardian phone; their open invoice lines, oldest due first, with overdue ones marked; the amount ("Pay all" fills what is owed), method and, for cheque, card or slip, a reference; as the amount is typed, each line shows what this payment settles and what is left. The shown allocation is what is sent (`allocations`), so a change at another counter is refused (the dues reload and the cashier is told) instead of settling other lines. One `Idempotency-Key` per payment, kept across retries and renewed after a save. The receipt shows what it settled and what is still owed, prints on 80 mm or A4 through the PDF job, then "Collect more" or "Next student". Backend: collect, receipt read and cancel return a typed `ReceiptViewDto` (`receipt-view.dto.ts`). Vitest: `allocate.test.ts`, `collect.test.tsx`. Playwright: the third test in `e2e/fees.spec.ts`.
- [x] Payment detail and receipt cancellation (`/app/fees/payments`, `?payment=`): payments newest first, by date range, status and student, each with its receipt number, payer (student, or a guardian paying for several children), method and reference, and who took it. A payment's sheet shows what it settled (invoice, line, month; struck through once reversed), prints the receipt again (80 mm or A4), and cancels the receipt with a reason (`fees:cancel_receipt`): the payment is reversed, what it settled is owed again, and the receipt stays listed as cancelled with who cancelled it, when and why (a partly refunded payment is refused, with that explained). The counter's receipt links to it. The menu entry needs `fees:collect` or `ledger:read`, as the endpoint does. Backend: the payments list carries `receiptId`, `receiptNumber`, `receiptStatus` and `receivedByName` (`PaymentListItemDto`), and the receipt view `issuedByName` and `cancelledByName` (names of the school's members). Vitest: `payments.test.tsx`. Playwright: the fourth test in `e2e/fees.spec.ts`; the fees e2e suite checks the new fields.
- [x] Student statement and the fees tab on the student profile (F2): a Fees tab (`?tab=fees`, `fees:read`, within the caller's students) with what was billed, discounted, adjusted and paid and what is owed; the invoices newest first (opening on the invoices page) and the payments that settled them, each with its receipt (opening on the payments page for `fees:collect` or `ledger:read`), a guardian's payment for several children showing this child's part of it, and cancelled ones marked; "Collect fees" opens the counter with the student chosen. Backend: the statement also returns `payments` (`StatementPaymentDto`, with `applied`), which also types the portal's payment history. Vitest: `fees-tab.test.tsx`. Playwright: the fifth test in `e2e/fees.spec.ts`; the fees e2e suite checks each child's part of a guardian's payment.
- [x] Waivers, corrections, refunds and student discounts: request, then approve or reject with `fees:approve_waiver`; pending items badge in the sidebar. An invoice's sheet lists its adjustments (how each changes the bill, who asked, the decision note) and "Request adjustment" (`fees:adjust`) asks for a waiver, a correction that lowers or raises what a line owes, or a refund from cash or bank, showing the line's limit as the API checks it. The student's Fees tab lists their discounts and "Request discount" asks for a discount type from a month, optionally to a month and with the student's own value. `/app/fees/approvals` has a tab each for adjustments and discounts, waiting ones first (or approved, rejected, any), each with the student, what it does, the reason and who asked and decided; approve, or reject with a reason ("already decided" and "the invoice has changed" explained). The sidebar item shows how many wait (`NavItem.count`, refreshed every minute). Backend: `GET /fee-approvals/pending`; the adjustment list carries the student, invoice number and member names (`AdjustmentListItemDto`, filters `type` and `studentId`), the discount list is paginated with names (`StudentDiscountListItemDto`); both lists are limited to the caller's sections (a section-limited caller must name a student for discounts), and requesting a discount checks the student is in reach; `RequestAdjustmentDto.amount` is in the spec again. Vitest: `approvals.test.tsx`, `invoices.test.tsx`, `fees-tab.test.tsx`, `nav-count.test.tsx`. Playwright: the sixth test in `e2e/fees.spec.ts`; the fees e2e suite checks the pending count, the list fields and filters.
- [x] Expenses with categories and attachments, voiding, and the ledger book. `/app/expenses` (`expenses:manage`, or `ledger:read` to look) lists vouchers newest first by date range, category, account and status; "Record expense" takes a category in use, amount, cash or bank, date, note and up to ten bills (uploaded first); a voucher opens in a sheet (`?expense=`) with who recorded it and links to its bills, and is voided with a reason (it stays listed, and the book gets the money back). "Categories" adds, renames and takes categories out of use. `/app/ledger` (`ledger:read`) shows the cash book or bank book over a range (this month so far by default): opening balance, money in and out, every entry with its running balance and what wrote it (payments and cancelled receipts open the payment, expenses and voided vouchers the voucher), and the closing balance. Backend: `PATCH /expenses/categories/:id`; vouchers refuse a category out of use (`EXPENSE_CATEGORY_INACTIVE`); the list filters by `paidFrom` and `status` and carries member names (`ExpenseListItemDto`); `GET /expenses/:id` gives the bills with download links (`ExpenseDetailDto`); the book is typed (`LedgerBookDto`) and refuses a backwards range; the attachment upload documents its file body. Vitest: `expenses.test.tsx`, `ledger-book.test.tsx`. Playwright: the seventh test in `e2e/fees.spec.ts`; the fees e2e suite covers bills, the filters, the detail, the range check and retired categories.
- [x] Reports (`/app/fees/reports`, `fees:read`, one tab per report in the URL): the due list with aging buckets per student and totals, narrowed to defaulters by a minimum number of days overdue, for a class or section, as of a date, each student linking to their fees tab; collection vs demand per billed month (billed, discounts, waived or corrected, demand, collected, outstanding, collected %) for a class or all; each collector's day with totals by method and every receipt (cancelled ones struck through, listed but not counted, linking to the payment); what was collected per fee head (late fines and other charges named) with each head's share; discounts per discount type over billed months, for a class or all. Every report exports CSV, and backwards ranges are refused on screen and by the server. Backend: the six report responses are typed (`fee-report-view.dto.ts`); daily collection names each collector and gives each receipt's payment id; head-wise rows carry the fee head id and leave the label to the screen; the discount report now applies its class filter (it was ignored); range checks answer 400 `INVALID_DATE_RANGE`. Vitest: `fee-reports.test.tsx` (the test URL adapter now keeps what a page writes). Playwright: the eighth test in `e2e/fees.spec.ts`; the fees e2e suite checks collector names, that head-wise collection adds up to the day, the range checks and the class filter.

**Done when:** an accountant bills a month, collects a partial payment at the counter, prints a receipt, cancels it with a reason, and the due list and daily collection match.

---

## 8. F5. Exams and results

PRD 6.9, workflow 7.4.

| Screen | Route | Backend |
| ------ | ----- | ------- |
| Exams | `/app/exams` | `/exam-types`, `/exams` (subjects, open), `/terms` |
| Mark entry | `/app/exams/marks` | `/mark-sheets` (marks, submit, verify, approve, reopen) |
| Results | `/app/exams/results` | `/result-definitions` (tabulate, publish, merit list, failed, analysis, exports), `/results` (remarks) |
| Report cards | `/app/exams/report-cards` | `/result-definitions/:id/report-cards` (job), `/results/:id/report-card` |
| Grading | `/app/exams/grading` | `/grading-systems` (templates, scale), `/class-grading` |

- [x] Exams (`/app/exams`, `/app/exams/<id>`): a session's exams by status, each with its type, term, dates and weight; adding one takes the name and weight of its exam type and opens it; exam types are kept in a sheet from the same page. An exam shows its subjects per class, copied from the curriculum: add whole classes (one without a curriculum is named) or a class's missing subjects, change a subject's parts, full and pass marks for this exam only, or remove it. A subject with marks is shown as "Marks entered" and can't change, and an exam with marks can't be deleted. "Open for marks" makes the mark sheets; on an open exam it adds the ones missing for new sections. The parts editor is shared with the curriculum (`mark-parts.tsx`). Backend: `GET /exams/:id/subjects` says which subjects have marks (`ExamSubjectViewDto.hasMarks`). Vitest: `exams.test.tsx`. Playwright: `e2e/exams.spec.ts`; the exams e2e suite checks `hasMarks` and the frozen scheme.
- [x] Mark entry grid (`/app/exams/marks?exam=&sheet=`): the sheets of an open exam the user fills in (`canEnter`: a teacher's own subjects), by section with their status, then one sheet with a row per student who takes the subject and a column per component, the total, and the grade once every part is in. Arrows and Enter move down and up a part, Tab along the row, Escape puts the saved mark back; `AB` and `EX` (as in the Excel import) or the row's menu mark absent and exempt; Bangla digits and a block copied from a spreadsheet work. Marks over full marks are flagged and never sent. Everything saves by itself after a short pause, one save at a time, retried when the connection returns; a sheet submitted meanwhile stops the saving and says so. Students who left or dropped the subject but have marks (`sits: false`), other teachers' subjects and submitted sheets are read-only. The sheet workflow (submit and later) is the next item.
- [x] Sheet workflow and progress board. The board is `/app/exams/marks`: teachers see their own subjects, people who verify, approve or reopen see every sheet, by section, with how many are approved, a filter by stage (drafts are split into "Not started" and "In progress") and the reason on a sheet that came back. Ready sheets are approved one, several or all at once. A sheet shows only the steps its user can take now (`actions` from the backend, `mark-sheet-actions.ts`), each confirmed; reopening needs a reason. "Submit marks" waits for the autosave and goes to the first missing mark; students who left don't hold a sheet back. An open exam's page sums up its sheets and links to the board.
- [x] Results (`/app/exams/results`, one result with `?result=<id>`): a session's results by class, each exam's own and then the combined ones, with where each stands (waiting for marks, not worked out yet, ready to publish, published, marks reopened). "Combine exams" takes a class, a name and at least two of its exams with their shares. A result is worked out by itself after the last approval (the page watches for it) or with "Work out results"; working it out again asks first, as it hides published results until they are published again. Publishing asks with the number of students. Its sheets are the tabulation sheet, merit list, failed list and subject analysis, for the class or one section, each exported as Excel or PDF in the background. A student opens with every subject's parts and the class teacher's remarks ("Save and next" goes down the list). Backend: the results endpoints are typed (`result-view.dto.ts`), a definition lists its exams' progress and the caller's `actions`, a result says `canRemark`, `GET /exams` takes `classId`, and a combined result now waits for every one of its exams (one not opened yet used to be ignored). Vitest: `results.test.ts`, `components/results.test.tsx`. Playwright: `e2e/results.spec.ts`.
- [x] Report cards (`/app/exams/report-cards?session=&result=`): choose a result that is worked out, then each section shows how many of its cards are made, which need making again because their remarks changed, and how many students have no remarks yet. "Make cards" makes the section's PDF in the background, in English or Bangla (the school's choice first), with progress and the download in place and a notice on any other page. No cards are made while marks are reopened. A student opened from a result has "Download report card", or a link to making them. A section of 60 took 17 seconds on a development machine (target: under 2 minutes). Backend: `GET /result-definitions/:id/report-cards` (per section), `reportCardAt` and `reportCardOutdated` on a result, the school's logo on cards, and Bangla for the default signature labels; working results out again removes the old cards, which families could otherwise still download with the old marks (migration `ReportCardDates`). Vitest: `report-cards.test.tsx`. Playwright: `e2e/report-cards.spec.ts`.
- [x] Grading (`/app/exams/grading`): the school's systems, default first, each drawn as a marks ruler (`grade-scale.tsx`, shared with onboarding) with its rules in words. A new one is copied from a template under its own name; the first becomes the default. "Edit grades" asks only where each grade starts (it runs up to the next one), its point and whether it fails; "Edit name and rules" shows the rules the system's kind uses (parts and subjects that fail a result, 4th subject, grace marks, rounding, GPA cap, divisions). The default can't be deleted, nor one a class uses. The Classes tab sets the system each class uses in a session, saved as it is chosen. An exam's page warns while the school has no grading system, as mark sheets can't be read without one. Backend: `GET /grading-systems/templates` and a system's `rules` are typed (`grading-view.dto.ts`). Vitest: `grading.test.tsx`, `schemas.test.ts`. Playwright: `e2e/grading.spec.ts`.

**Done when:** a school runs one exam from opening to published results with report cards, with a subject teacher entering marks by keyboard only.

---

## 9. F6. Notices and communication

PRD 6.13.

- [x] Notices (`/app/notices`, `features/notices`): the member's feed (opening one marks it read) and, for those who write or check notices, the sent, scheduled and expired ones (`?view=sent`; a teacher sees only their own). The form takes the audience (everyone, guardians, students, staff, classes, sections, groups, roles or people by name; teachers only their sections), says how many people it reaches before it goes out, and has files, scheduling, a last day, pinning and the public home page. Read counts list who has and hasn't read it, counting only people it reaches. Backend: `GET /notices/:id/details` for managers, `/notices/audiences`, `/notices/people`, `/notices/reach`. Notification links (`/notices/<id>`) open the notice for staff and the portal home for families until F7 builds `/student/notices`.
- [x] Notification bell (`features/notifications`) in the staff app and the family portal: unread count (polled each minute and on focus), the notifications with "Show older", mark one or all read. Each opens its page (`notificationLink`: notices in the area's own page, `/app/*` for staff, `/student/*` for families), asking first when a form has unsaved changes. Backend: result, fee and payment notifications link to `/student/results|fees?child=<id>` (they pointed at `/portal/*`, which no page serves), and reading a notice clears its notification. The list loads when the bell is first opened, for the portal's JS budget.
- [x] Communication log (`/app/communication/log`, `features/communication`): every message with its recipient, channel, kind and status, by person or subject (`?q=`), channel, status, kind and day; one opens with its text and, when it failed, the mail server's reason. Waiting emails refresh by themselves. Backend: `GET /communication-log` answers `DeliveryLogEntryDto` (the recipient's name instead of an id), searches, and counts days in the school's time zone; in-app messages keep their text too.
- [x] Notification templates (`/app/communication/templates`): each notification's text in the app and by email, in one language at a time (the school's at first, since messages go out in it), with its placeholders as buttons, a preview with made-up details, and a reset to the default. Shows what the settings turn off and that absence alerts aren't sent before Phase 1b. Backend: templates carry their id, default text, placeholders and whether they are sent; an unknown placeholder is refused (`UNKNOWN_PLACEHOLDER`); changes are audited.

**Done when:** a notice to one class reaches its guardians' portal feed and the bell, and its read count updates.

---

## 10. F7. Guardian and student portal

PRD 6.14. The portal shell, child switcher and home already exist; these are the menu's other pages. Budget: the portal routes stay within the 320 KB initial JS limit and the Fast 3G checks in `e2e/performance.spec.ts`.

- [x] Attendance (`/student/attendance?month=`): the month as a calendar in the school's week order, with weekends and holidays, the month's and the session's percentage, and the days that weren't Present listed. Months go back to the session's start. `GET /portal/children/:id/attendance` also answers the month's `tally`, `holidays` and `session`.
- [x] Results (`/student/results`): published results of every session, newest first; one opens in place (`?result=`) with subject marks and parts, GPA, remarks and the report card PDF. Positions and remarks follow the school's report-card settings. Results held for overdue fees say so and point to the fees. The performance trend chart (PRD 6.14) is not built.
- [x] Fees (`/student/fees`): what is owed and overdue, the bills with their lines, and payments with receipt PDFs. Online payment is Phase 1b: its place is in the "Amount due" card, which says to pay at the office until then. `GET /portal/children/:id/fees` answers `PortalFeesDto`, without staff notes, cancelled bills or who made them.
- [x] Notices (`/student/notices`): the member's feed, shared with the staff app (`NoticeFeed`); one opens with its files (`?notice=`) and is then read. The home, the bell and the links in emails open it, keeping the selected child. It covers all the family's children together, so it uses `/notices/feed`, which shows each member only what reaches them.
- [x] Leave (`/student/attendance/leave`, linked from the home and Attendance, as the bottom bar has room for five): apply for a child with dates, reason and a file; see each request's status and the class teacher's note; add a file to a waiting request or withdraw it. `GET/POST /portal/children/:id/leave` answer `PortalLeaveRequestDto`, and `…/leave/:leaveId/attachment` and `…/cancel` are new. The portal shell mounts `UnsavedChangesDialog` (loaded once a form has changes) and its links ask through `useLeaveGuard`. Families aren't notified of the decision yet: they see it on the page.
- [x] Every page reads `?child=` and goes through the portal endpoints only (`/portal/children/:id/*`), which answer 404 for children not linked to the user. Notices are the exception (see above).

**Done when:** a guardian with two children switches between them and sees each one's attendance, results, dues and notices, and applies for leave that the class teacher sees in F3.

---

## 11. F8. Administration, settings and reports

PRD 6.3, 6.22, 6.24.

- [x] Users (`/app/admin/users`, `features/members`): staff first, with guardians and students a filter away; search by name, email or phone. Invite by email or phone, send an invite again, change roles together, suspend, reactivate and remove, and give or remove full access (the membership's `is_admin`, named so it isn't confused with the School admin role). What may be done comes from the backend: `canManage` and `canReinvite` on each member, `assignable` on each role. Backend: `GET /users` is paged and filtered (`q`, `kind`, `status`, `roleId`), `PUT /users/:id/roles` and `POST /users/:id/reinvite` are new, and nobody can suspend, remove or demote themselves or the owner (`OWN_ACCESS`, `OWNER_PROTECTED`).
- [x] Roles (`/app/admin/roles`, `/app/admin/roles/<id>`, `features/roles`): the school's own and the built-in roles with how many people hold each; a role opens to its permissions by part of the school, saved together. Allowing an action also allows viewing. Create, copy, rename and delete (naming how many people lose it); making roles needs the `custom_roles` plan module, adjusting built-in ones doesn't. The admin and portal roles are fixed, and keys the editor doesn't hold are off. Backend: `memberCount` on roles, a typed permission catalog, `ROLE_NAME_TAKEN` and `ROLE_IN_USE`. A test keeps the areas and names in step with the backend's catalog.
- [x] Audit log (`/app/admin/audit-log`, `features/audit`): newest first, by kind of action (a whole area or one), person and day. An entry shows what changed in words (names for ids, permissions, money, dates), and leads to everything that person did or that happened to the record. Backend: `GET /audit-logs` rows carry `actorName`, `entityName` and `names`; `action` takes several, `actor` searches by name, email or phone, and `from`/`to` are the school's days. A test keeps the actions in step with the backend's list.
- [x] School settings (`/app/settings`): one page per section (profile, locale, numbering, portal, results, attendance, fees, notifications, security), logo and signature images, slug change with its warning.
  - [x] Overview, profile (`/app/settings/profile`), language and dates (`/locale`) and numbering (`/numbering`), in `features/settings`. Profile saves its text together and only what changed; the logo and signatures save when chosen. Numbering shows an example of each number and builds a pattern from its parts. Backend: settings answers are typed, `{CLASS}` is refused outside student IDs and rolls, unknown `{tokens}` are refused, and every PDF with a heading prints the school's letterhead (`SettingsService.letterhead()`) and writes dates in the school's format.
  - Left off the pages because nothing uses them yet: the roll pattern, the second colour, the currency (screens always show ৳), the public directory listing (P1), the attendance cut-off time, SMS and its sender ID, and absence messages (Phase 1b).
  - [x] Student accounts (`/portal`), attendance, results and report cards, notifications, security (idle sign-out) and the web address (`/address`). Billing days stay on the fee setup page, linked from the list. The address changes for school admins only, after a warning: everyone signs in again at the new one, where the browser is sent, and the old one leads there for 12 months.
- [x] Domains (`/app/settings/domains`, `features/domains`): add a domain, the two DNS records with copy buttons, check now (says which record was found), choose or stop using a main address, remove. A plan without custom domains can still undo and remove. The main address works: `src/proxy.ts` sends signed-out visitors of the subdomain there, except from `/login` and `/auth/*`, and not while its DNS check fails. Backend: typed answers and error codes, `DELETE /domains/:id/primary`, `primaryHost` in `by-slug`, bare domains refused (`DOMAIN_IS_APEX`), and audit entries. The certificate's state isn't shown, as nothing reports it yet.
- [x] Data export (`/app/settings/export`, `features/data-export`): school admins only, as a job. The page lists the latest five exports (`GET /settings/export`, any admin's) with a fresh download link per click, and follows one being made; the email links here. Files are kept until someone decides how long (no clean-up job yet).
- [x] Reports hub (`/app/reports`, `features/reports`, a sidebar entry): the Phase 1a standard reports (PRD 6.22) by area, each linking to the tab that shows it, only those the user's permissions open. Merit, failed, tabulation and analysis sheets belong to a result, so they open the results list and carry `?view=` to the one picked. The due list and the low-attendance and late lists also export to Excel in the background (`POST /reports/exports`); the fee sheet now has its "Not due yet" column, without which the ages didn't add up to the outstanding amount.

**Done when:** an owner invites a teacher, gives them a cloned role, changes the school's numbering pattern and sees each action in the audit log.

---

## 12. F9. Platform console

PRD 6.1 for Phase 1a: the super-admin assigns plans, limits and trials by hand. The console shell and sign-in exist (`app/admin`).

- [x] Schools (`/schools`, `/schools/<id>`, `features/platform/organizations`): the directory with status, plan, trial end, active students and district, searched by name or address and filtered by status and plan. A school shows its plan, what it may use and how much of each limit it uses; staff who manage schools change the plan and add-ons, extend the trial (the new end is shown first), set limits of its own (follow the plan, none, or a number) and hand ownership to another member. Someone who isn't a member has to be invited by the school first. An owner who hasn't activated yet can be sent the link again; the link itself is shown only to managers, and only when the owner has no email. Backend: `GET /organizations/:id/overview` and `/members`, typed responses, and a resent link is audited. Staff who manage schools also create one for a customer (name, checked web address, kind, plan, a trial or straight on the plan, and the owner), which opens its page; edit its name and kind; and change its status, each with what it means (suspended and archived close the school, nothing is deleted). Backend: `POST /organizations` takes `owner` (name, email and/or phone) and finds or makes that account in the same transaction, so an `admin` can do it without managing platform users; a partial `PATCH /organizations/:id` no longer drops the fields left out from its answer and audit entry.
- [x] Plans (`/plans`, `features/platform/plans`): price, limits, modules and the number of schools on each. Super admins edit them, for every school on the plan at once. Backend: `PATCH /platform/plans/:code` behind the new `plans:manage` (super admins only), audited.
- [x] Platform users (`/users`, `features/platform/users`): the team first, every account a filter away to give someone a role. Add a person (a temporary password, shown once), change a role, suspend, reactivate, or take someone off the team, which keeps their account. The page explains the last-super-admin rule, and nobody is offered changes to themselves. `/change-password` now exists on the admin host, where a temporary password has to be replaced first. Backend: `GET /platform/users` is paged and searched (`q`, `kind=staff`, `platformRole`; it returned every account), a password is made when none is given, and changes to accounts are audited (`platform_user.*`).
- [x] Platform audit log (`/audit-log`, `features/platform/audit-logs`): by kind of action, person, day (Dhaka) and school (`?school=`, linked from a school's page), with what changed in words. Backend: rows carry `actorName`, `orgName`, `entityName` and `names`, and `actor` searches.
- [x] Queues: "Open the job dashboard" on the console's home gets a one-time ticket and opens the board in a new tab, on the backend's own address (`API_PUBLIC_URL`, by default `API_URL`), since its cookie can't pass the `/api` proxy.
- [x] Every page and action is gated on the session's platform `permissions` (`features/platform/access`, tested against the backend's catalog). Playwright: `e2e/console.spec.ts`.

**Done when:** a super admin extends a pilot school's trial and sets its plan, and a `support` user sees the same school read-only.

---

## 13. F10. Pilot hardening

- [ ] Playwright specs for the four PRD 7 workflows end to end (onboarding, attendance, fees, results), in English and Bangla, at 360 px and desktop.
- [ ] Teacher vs admin vs accountant: each role's sidebar, and a direct URL outside their permissions shows "no access".
- [ ] Bangla copy reviewed by a native speaker for every new screen (with the backend's PDF and email review, `backend-plan.md` 13.3).
- [ ] Axe clean on every new page in both themes; keyboard-only runs for attendance, marks and the fee counter.
- [ ] Performance: the portal budgets hold; staff lists of 100 rows render without jank on a mid-range phone.
- [ ] Short access tokens (B3, 15 minutes) switched on once refresh is proven across these screens.
- [ ] `frontend-implementation-plan.md` status table brought up to date, and this plan's statuses ticked.

**Done when:** the pilot exit checks in `backend-plan.md` 13 can be run in the browser by school staff.

---

## 14. Out of scope here

Phase 1b and later: online fee payment (SSLCommerz, bKash), SMS and its wallet, web push, offline attendance and marks (Serwist, Dexie queue; `frontend-architecture.md` 8), installable PWA, self-serve subscription billing, staff attendance and leave, and every Phase 2 module in PRD 12 (timetable builder, HR and payroll, LMS, library, transport, admissions). The timetable sidebar entry stays out, as in the backend plan.

---

## 15. Open questions

- Does a pilot school need fees before exams? If yes, swap F4 and F5.
- Marks grid: decided, TanStack Table. With 60 students and five parts (300 cells), a production build shows a key in about 20 ms, and 57 ms with the CPU slowed four times. Rows are memoized, so the callbacks they get must keep their identity (`use-mark-entry.ts`).
- Receipt printing at the counter: does the pilot use 80 mm thermal printers, and does the browser print dialog work well enough with them?
- The old `frontend/` app: delete it once F2 lands, or keep it until the pilot starts?
