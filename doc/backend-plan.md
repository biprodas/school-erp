# School ERP: Backend implementation plan (Phase 1a)

> **Status:** v0.3 · **Owner:** Biprodas Roy · **Last updated:** 2026-10-24
> This doc covers build order and acceptance criteria for `backend/` (NestJS 11, TypeORM 1.x, PostgreSQL) in Phase 1a.
> It does not specify the product. The specs are in [`prd.md`](./prd.md) (v1.3) and [`domains-and-routing.md`](./domains-and-routing.md); code conventions are in [`../CLAUDE.md`](../CLAUDE.md).

---

## 0. How to use this plan

- **Milestones are in dependency order** (section 3). M0–M8 built Phase 1a of PRD section 12; M9 gets it ready for the pilot.
- Each milestone has the same parts: **Scope · Tasks (tables, endpoints, rules) · Done when**.
- **Tick the checkboxes as work lands**, so the doc also works as a tracker. Tick a parent item only when all its children are ticked.
- A milestone is **done** only when every "Done when" box is ticked and each module meets the [Definition of done](#14-definition-of-done-every-module).
- This is a starting plan, not a fixed spec. When implementation shows a better way, change the code and update this doc to match.
- Items marked **(1b)** are listed only so Phase 1a leaves room for them; they are tracked in section 15.

**Current state (2026-10-24):** M0–M8 are built. 813 unit tests and 190 e2e tests (25 suites) pass against Postgres 18 with RLS on, and the performance seed meets every target. Still open:
- M0: CI has not yet run on GitHub, and there is no storage smoke test against a real S3/RustFS.
- M4: the register PDF has not been compared with a paper register.
- M8: operator tasks (a restore drill on the pilot environment, creating the pilot schools).
- **M9 (pilot readiness, section 13) is next.** Its backend gaps (13.2) are done; deployment, checks by school staff, and security and operations remain. The frontend is being rebuilt from scratch and is planned separately, outside this document.

---

## 1. Where the backend stood at the start (2026-10-18)

*Kept as history. Every gap in the table below was closed by M0–M8; what exists now is in `CLAUDE.md`.*

**Solid and reusable**

- Tenancy: `OrgScopedEntity`, `BaseTenantRepository` (`findPage`, `deleteById` with soft delete, `findByIdOrFail`), `scopeRepository` pinning, `ds.runInTransaction`, RLS (`rls.ts`) and the restricted app role, `TenantMiddleware` with header → subdomain → custom-domain resolution, `TenantConnectionService.getScopedConnection(orgId)`.
- Custom domains, DNS checks, the TLS ask endpoint, and cross-host handoff codes (all done, with e2e tests).
- Response envelope, global exception filter (unique/FK violations → 409), pagination DTOs, pino logging with `reqId`/`orgId`/`userId`, `TenantThrottlerGuard`, Swagger, the Joi env schema.
- Mail: `shared/mail` (`MailTransport`: Nodemailer + Handlebars templates; `@nestjs-modules/mailer` was dropped for its mjml/cheerio dependencies), templates for activation, verification, reset and welcome.
- Auth: platform and tenant JWT realms, email verification, password reset, owner activation, `OwnerProvisioningService`, RBAC with code-defined permissions and per-org roles, the `isAdmin` bypass.
- Academic and people CRUD: academic years (one current), permanent classes, subjects, subject groups, per-year class curriculum (`class_subjects`, `class_subject_groups`), class/subject teachers per year, enrollments with student subjects, students with addresses, emergency contacts, documents, notes and a medical record, guardians with links, employees with departments and designations.
- Tests: 43 unit specs, 8 e2e specs that run against a real Postgres with RLS on.

**Missing or wrong for Phase 1a**

| Area | Gap |
| ---- | --- |
| Identity | `users.email` is required, there is no `phone`; no lockout after failed logins; one long-lived JWT (1 day), no refresh tokens or session list; no general invite flow (tenant `POST /users` sets a password directly) |
| Platform | `POST /organizations` is open to any platform user; `organizations` has no plan, trial, type, profile or onboarding columns; no plans/entitlements; no self-serve "sign up a school" flow; slug regex allows `_` and there is no reserved list; no slug history |
| RBAC | ~~No scope rules; system roles don't match PRD 6.3~~ (done in 4.4) |
| Academic | No shifts, terms, rooms; sections are a global name list joined to classes by `class_sections` (no session, no shift); teacher assignments are not effective-dated; no rollover |
| SIS | No generated student ID; status enum lacks suspended/left/dropped_out; no Bangla name fields; promotion is a single audit row with no enrollment change, no preview, no rollback; no file upload; no Excel import; guardian relation enum has `BROTHER = 'BROTHER'` |
| Missing modules | Settings, audit log, numbering, file storage, queues, PDFs, attendance, holidays, exams/grading, fees, notices/notifications, portal, dashboards/reports |
| Cleanup | `stakeholders` module (not in the PRD); `console.log` hooks in `User`; `class-subject-groups` and `subject-teachers` have no PATCH |

---

## 2. Conventions used by every module

These follow `CLAUDE.md`; the rows marked **new** are introduced by this plan.

| Topic | Convention |
| ----- | ---------- |
| **Tenanted tables** | Extend `OrgScopedEntity`. Per-org unique keys include `orgId`; soft-deletable keys are partial (`WHERE deleted_at IS NULL`). Each migration that creates one enables RLS, creates `org_isolation` and grants the app role, copying `1792321369675-OrganizationDomains.ts`. |
| **Platform tables** | Plans, signup requests, slug history, geo data and platform audit are plain entities read through the root connection with `@InjectRepository`. Their routes go in the `TenantMiddleware` exclude list. |
| **Permissions** | Every new endpoint gets catalog keys and `@RequirePermissions`. Setup resources keep `resource:read\|create\|update\|delete`. Workflow actions get task keys named in the PRD: `attendance:take`, `attendance:edit_locked`, `results:enter`, `results:verify`, `results:approve`, `results:publish`, `results:reopen`, `fees:collect`, `fees:cancel_receipt`, `fees:approve_waiver`, … System-role seed updates ship in the same change. |
| **Scope** (new) | Endpoints that read or write section or subject data call `AccessScope` (M0) and filter by it. Query builders add the `orgId` filter by hand (they aren't rewritten). |
| **Audit** (new) | Auth events, permission/role changes, financial records, mark changes, attendance corrections and data exports call `AuditService.record(...)` inside the same transaction as the change. |
| **Money** (new) | `bigint` minor units (poisha) in the DB and the API, with a `currency` from org settings. No floats anywhere in fee math. |
| **Dates** (new) | Business dates (attendance day, due date, billing period) are `date` columns computed in the org's time zone (`Asia/Dhaka` default); instants are `timestamptz`. |
| **Bulk work** (new) | Imports, invoice runs, PDF batches, exports and notification fan-out run on a BullMQ queue, tracked by a `jobs` row that the client polls. Request handlers only enqueue. |
| **Idempotency** (new) | Retryable writes (attendance submit, payment record, imports, bulk actions) accept an `Idempotency-Key` header, stored per org with the response for 24 hours. |
| **Error codes** (new) | `GlobalExceptionFilter` adds a stable `code` (e.g. `ATTENDANCE_LOCKED`, `SLUG_TAKEN`) next to `message`, so the frontend can localize errors into Bangla. |
| **Module boundaries** | Modules call each other's exported services, never repositories. Composite views (student 360, dashboards, portal) live in their own modules that depend on feature services. |
| **Tests** | Pure logic (grading, fees, numbering, scope) gets unit suites. Each milestone adds e2e specs for its PRD acceptance criteria plus cross-tenant and IDOR cases (PRD 11.4). |

---

## 3. Milestone overview

```mermaid
flowchart LR
  M0[M0 Foundation] --> M1[M1 Platform & onboarding]
  M0 --> M2[M2 Academic & staff]
  M2 --> M3[M3 SIS]
  M3 --> M4[M4 Attendance]
  M3 --> M5[M5 Exams & results]
  M3 --> M6[M6 Fees]
  M4 --> M7[M7 Notices, portal, dashboards]
  M5 --> M7
  M6 --> M7
  M7 --> M8[M8 Pilot hardening]
  M1 --> M8
  M8 --> M9[M9 Pilot readiness]
```

| # | Milestone | Estimate (PRD 12.2) | Depends on | Status |
| - | --------- | ------------------- | ---------- | ------ |
| M0 | Foundation hardening | 1–2 weeks | — | ☐ built; CI and the storage smoke test are open |
| M1 | Platform admin, onboarding and Google sign-in | ~1.5–2 weeks (overlaps M0) | M0 | ☑ |
| M2 | Academic structure and staff directory | 1.5–2 weeks | M0 | ☑ |
| M3 | Student information system | 1.5–2 weeks | M2 | ☑ |
| M4 | Attendance and student leave | 2 weeks | M2, M3 | ☐ built; the register layout check is open |
| M5 | Exams and results | 3 weeks | M2, M3 | ☑ |
| M6 | Fees | 3 weeks | M3 | ☑ |
| M7 | Notices, notifications, portal, dashboards | 2–3 weeks | M4, M5, M6 | ☑ |
| M8 | Settings completion and pilot hardening | 2 weeks | all | ☐ built; the open items are operator tasks |
| M9 | Pilot readiness | 2–3 weeks | M8 | ☐ |

M4, M5 and M6 don't depend on one another, so they can be reordered (fees first if a pilot school needs billing early). The total is roughly 17–20 weeks for one developer.

---

## 4. M0: Foundation hardening

**Scope:** clean up, add the infrastructure modules every later milestone needs, and bring identity, RBAC, audit and settings up to the PRD.

### 4.1 Cleanup

- [x] Drop `stakeholders` (migration `1792330000000-DropStakeholders`):
  - [x] Remove the module, its catalog keys, the `stakeholder` system role in the seed, and the import in `app.module.ts`.
  - [x] Migration `DropStakeholders`: delete `user_roles` rows for that role, delete the role rows, drop the table, revoke the grant.
  - [x] Update `CLAUDE.md`, `backend/README.md`, `doc/db-schema.md`, `doc/example-menu-frontend.md`.
- [x] Fix `GuardianRelation.BROTHER` to `'brother'`, with a data migration (`1792330000001-GuardianRelationLowercase`).
- [x] Remove the `console.log` entity hooks in `User`.
- [x] Restrict `POST /organizations` to `PlatformAdminGuard` (self-serve creation moves to the signup flow, M1).
- [x] Leave `timetable` dormant: no new work, out of seeded roles and the frontend menu (its `section_id` FK moves in M2). *Only `admin` holds `timetables:*`/`periods:*`; the staff sidebar entry is gone (the student portal's own timetable link stays until M7).*

### 4.2 Infrastructure modules

- [x] **Dependencies:** `bullmq` + `ioredis`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `puppeteer` (24.x, the last CommonJS line), `exceljs`, `@fontsource/noto-sans-bengali` / `noto-serif-bengali`, `nestjs-cls` (for 4.5). *Not used: `@nestjs/bullmq` 12 and `file-type` 22 are ESM-only; the queue uses plain BullMQ behind `JobQueue`, and uploads use a built-in signature check (`modules/files/file-type.ts`).*
- [x] **Local stack:** RustFS (originally MinIO) in `docker-compose.yml` (API :9000, console :9001) plus a `rustfs-init` job that creates the private `school-erp` bucket; `.env.docker.example` updated.
- [x] **Env vars** in `env.validation.ts`, `backend/.env.example` and `.env.development`: `QUEUE_DRIVER`, `REDIS_URL`, `QUEUE_CONCURRENCY`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE`, `S3_SIGNED_URL_TTL`, `UPLOAD_MAX_BYTES`, `PDF_CONCURRENCY`, `PDF_CHROME_PATH`, `PDF_NO_SANDBOX`, `FIELD_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_OLD_KEYS` (S3 credentials and the encryption key are required in production). *`JWT_REFRESH_TTL` comes with 4.3.*
- [x] **`QueueModule`** (`src/shared/queue/`):
  - [x] Queues `mail`, `notifications`, `pdf`, `imports`, `billing`, `exports`. Inject `JobQueue` to enqueue; mark handlers with `@JobHandler(queue, name)` on singleton providers (found at startup by `JobHandlerRegistry`). BullMQ driver: one worker per queue with handlers, 3 attempts with exponential backoff by default.
  - [x] Job payloads always carry `orgId` and `actorUserId` (`JobPayload`).
  - [x] `inline` driver under `NODE_ENV=test` (or `QUEUE_DRIVER=inline`): runs real handlers in-process with retries; tests `await queue.drain()`.
- [x] **Tenant context for workers** (`src/tenancy/tenant-job.runner.ts`, `TenantJobRunner`):
  - [x] `run(orgId, work, actor?)` registers a synthetic request for a fresh DI context, so `TENANT_DATASOURCE` and every tenant repository resolve exactly as in a request.
  - [x] Releases the QueryRunner when `work` settles (also on error).
  - [x] Spec: a job for org A can't see org B's rows. *`test/tenant-job-runner.e2e-spec.ts`, with RLS on.*
- [x] **`jobs` module** (`src/modules/jobs/`): org-scoped `jobs (type, status queued|running|succeeded|failed, progress, result jsonb, error, attempts, created_by, file_id, started_at, finished_at)`; `JobService.start()` creates the row and enqueues; `JobTracker.run()` wraps a handler and keeps the row current; `GET /jobs/:id` (creator or school admin, else 404).
- [x] **`StorageModule`** (`src/shared/storage/`): `put`, `getSignedUrl(key, ttl = S3_SIGNED_URL_TTL)`, `getBuffer`, `delete`; keys are `orgs/<orgId>/<kind>/<uuid>`.
- [x] **`files` module** (`src/modules/files/`):
  - [x] Org-scoped `files (key, original_name, mime, size, sha256, purpose, uploaded_by)`; the id is generated by the app because it is part of the key.
  - [x] Per-purpose allow-list (`file-purposes.ts`) of sniffed types and sizes; `FileUpload(purpose)` interceptor (multer memory storage) for feature endpoints. *No generic `POST /files`: each feature endpoint uploads through `FileService` behind its own permission.*
  - [x] Signed download URLs via `FileService.getDownloadUrl`, called by owning modules after their permission check.
  - [x] Plan storage quota (`EntitlementService.assertLimit(…, 'storageMb', bytes)` in `FileService`, M1).
  - [ ] Virus scanning **(1b)**.
- [x] **`PdfModule`** (`src/shared/pdf/`):
  - [x] One shared headless Chrome, at most `PDF_CONCURRENCY` pages at once; Handlebars templates in `src/shared/pdf/templates/` (copied by `nest-cli.json`).
  - [x] Bundled Noto Sans/Serif Bengali inlined as data URIs; the smoke test checks both fonts are embedded in a Bangla PDF.
  - [x] `render(template, data, { paper: 'A4' | 'A4-landscape' | 'Legal' | 'Legal-landscape' | '80mm' })` and `renderHtml(...)` return a Buffer; 80 mm height follows the content.
  - [ ] Production image includes Chromium. *Moved to M9 (13.1). No production Dockerfile yet; note for deployment: Ubuntu 24+ hosts block Chrome's sandbox for downloaded builds, so run as a non-root user with a system Chromium (`PDF_CHROME_PATH`) or set `PDF_NO_SANDBOX=true` only inside a locked-down container.*
- [x] **Spreadsheet helpers** (`src/shared/spreadsheet/spreadsheet.ts`): `buildTemplate` (headers, example row, dropdowns), `parseSheet` (XLSX/CSV, loose header matching, typed values, all row errors collected), `writeSheet`.
- [x] **`NumberingService`** (`src/modules/numbering/`):
  - [x] Org-scoped `numbering_sequences (org_id, key, scope, next_value)`.
  - [x] `next(key, scope)` is one atomic upsert that row-locks the counter inside the caller's transaction, so a rollback never burns a number.
  - [x] `formatNumber(pattern, seq, ctx)` supports `{YYYY}`, `{YY}`, `{MM}`, `{CLASS}`, `{SEQ}` / `{SEQ:n}`; `assertValidPattern` requires one `{SEQ}`.
  - [x] Unit suite.
  - [x] Concurrency e2e (parallel `next()` calls give distinct, gap-free numbers). *`test/numbering.e2e-spec.ts`.*
- [x] **Field encryption** (`src/shared/crypto/field-encryption.ts`): `EncryptedColumn` transformer, AES-256-GCM, `v1:<keyId>:<iv>:<tag>:<data>`, old keys stay readable via `FIELD_ENCRYPTION_OLD_KEYS`, `needsReencryption()` for rotation.
- [x] **`@Idempotent()`** (`src/modules/idempotency/`): org-scoped `idempotency_keys`, atomic claim (`INSERT … ON CONFLICT`, expired keys reclaimed), replay with the stored status, 422 for a reused key with a different body, 409 while in progress, key freed on failure; hourly cleanup of expired keys.
- [x] **Error `code`** in `GlobalExceptionFilter`: explicit `code` from the exception body, else derived from the status (`NOT_FOUND`, …), `VALIDATION_FAILED`, `UNIQUE_VIOLATION`/`FOREIGN_KEY_VIOLATION`, `INTERNAL_ERROR`.
- [x] Migration `1792330000002-InfrastructureTables` (`jobs`, `files`, `numbering_sequences`, `idempotency_keys`) with RLS and app-role grants. *Written from TypeORM's metadata (`scripts/print-ddl.ts`) since no database was available; confirm with `db:migrate` + `db:generate` (no drift).*

### 4.3 Identity (PRD 5.1, 6.3)

- [x] **Email or phone:**
  - [x] Migration `1792330000003-IdentityAndSessions`: `users.email` nullable (existing emails lower-cased), `phone` varchar(16) unique, `chk_users_email_or_phone`, `phone_verified_at`, `must_change_password`. *Unique constraints stay plain (Postgres allows many NULLs); emails are normalized in the app instead of a `lower()` index.*
  - [x] Normalization in `common/identity/identifier.ts`: emails trimmed + lower-cased; Bangladesh mobiles (`01…`, `8801…`, `+880 1…`) → E.164; other countries need `+<cc>…`. `@IsPhone()` validator.
  - [x] Login DTOs take `identifier` (email or phone) + password in both realms; `email` is still accepted as a deprecated alias so the current frontend keeps working.
  - [x] JWT payload drops `email`; `AuthUser` and both strategies follow (`sessionId`, `mustChangePassword` added).
- [x] **Lockout** (`CredentialService`, shared by both realms): `failed_login_count`, `locked_until`; the 5th wrong password locks for 15 minutes (atomic SQL step), success resets; unknown accounts get the same answer after a dummy bcrypt compare.
  - [x] Lockouts written to the audit log and listable by school admins (`GET /audit-logs?action=auth.account_locked`).
- [x] **Sessions and refresh tokens** (`SessionService`):
  - [x] `user_sessions (user_id, org_id nullable, refresh_hash, family_id, user_agent, ip, created_at, last_used_at, expires_at, revoked_at)`; root connection only (identity data), no RLS.
  - [x] Access JWT carries `sid` (the family id). *Access lifetime stays `JWT_EXPIRES_IN` (long) until the frontend refreshes tokens, then set it to `15m` (decision 2026-10-18).* Refresh tokens (`JWT_REFRESH_TTL`, default 30d) rotate on every use; reusing one, or losing a concurrent refresh, revokes the family (`REFRESH_TOKEN_REUSED`).
  - [x] Both realms: `POST …/refresh`, `POST …/logout`, `GET …/sessions`, `DELETE …/sessions/:id`, `POST …/logout-all` (every school and the platform).
  - [x] Strategies refuse tokens without `sid` or with a revoked one (`SESSION_REVOKED`); positive answers are cached 60 s per process, and revocations clear the local cache at once.
  - [x] Idle timeout from org settings (`security.sessionIdleMinutes`): `SessionService.rotate` refuses and revokes a school sign-in not refreshed within it (`SESSION_IDLE_TIMEOUT`). *Checked at refresh, so it bites once access tokens are short-lived (15m).*
  - [x] A session is only refreshable on its own school (or the platform), so a token from one school can't be refreshed on another.
  - [x] Password reset ends every session; password change ends the others and returns a fresh access token for the current one.
- [x] **Invites** (`POST /users/invite`, `InviteService` in AuthModule because it mints activation tokens):
  - [x] `OrgUserService.addMember` finds the account by email or phone (or creates it), refuses an email + phone of two different accounts, adds the membership and roles.
  - [x] Email → activation link (membership PENDING until used); phone only → a 10-character temporary password returned once for a slip (`must_change_password`); existing account → linked, keeps its password.
  - [x] `POST /users` keeps working: the admin-chosen password is temporary (`must_change_password`), and email or phone is accepted.
  - [x] `OwnerProvisioningService` keeps its activation path; it now skips the email for owners without one.
  - [x] While `must_change_password` is set, both JWT guards answer 403 `PASSWORD_CHANGE_REQUIRED` except on routes marked `@AllowPendingPasswordChange()` (me, change-password, logout, logout-all).
- [x] **Bulk credential slips** (`POST /users/credential-slips`). *Moved to M9 and built there as `POST /sections/:sectionId/credential-slips` (13.2).*
- [x] Tests: identifier, lockout, session rotation/reuse/binding, strategies, forced-change guard, invites, `addMember` (unit); `test/auth-sessions.e2e-spec.ts` (DB) for the PRD 6.3 acceptance flows. *The DB e2e specs haven't run yet (no local database).*
- [x] Fixed on the way: `UserService.findAll` (platform users) passed unset filters as `undefined`, which TypeORM 1.x rejects on unscoped repositories.

### 4.4 RBAC alignment and scope rules (PRD 4.4, 6.3)

- [x] **System roles** per PRD 6.3: `admin`, `principal`, `accountant`, `teacher`, `class_teacher`, `receptionist`, `librarian`, `committee_member`, `student`, `guardian`, with permission sets from the 4.4 matrix (updated as milestones add keys). `committee_member` gets read-only keys only (dashboards, reports, settings, academic setup, finance summaries), never the sensitive student keys (`student_medical:*`, `student_notes:read_sensitive`, guardian details).
  - *Today's keys only: `committee_member` = `domains:read` + academic setup read; dashboards, reports, settings and finance keys join as their milestones add them. Users & roles stay admin-only (no other role has `users:*`/`roles:*`). Roles with student read access but no academic-setup column (accountant, receptionist, librarian) get `academic_years`/`classes`/`sections:read` as lookups. `system-roles.seed.spec.ts` checks the matrix rules.*
- [x] Migration `1792330000004-AlignSystemRoles` for existing orgs: rename `parent` → `guardian`, move `staff` holders to `principal`, insert the missing roles, rewrite permissions (and scope) of `is_system` roles; custom roles untouched (one using a new system name is renamed `<name> (custom)`). *Holds a frozen copy of the role sets; `down` restores the previous ones. Not yet run against a database.*
- [x] `POST /roles/:id/clone { name, description? }` (`roles:manage`): copies permissions and scope into a custom role. `scope` is also settable on create/PATCH.
- [x] **Scope:**
  - [x] `roles.scope` (`school` | `assigned`, default `school`); seeded `teacher` and `class_teacher` use `assigned`.
  - [x] `PermissionResolverService.getPermissionScopes` returns, per permission key, the widest scope among the user's roles that grant it (roles read once per request).
  - [x] Request-scoped `AccessScope` (`src/modules/access-scope/`, its own module because `TeachingModule` depends on `RbacModule`): `can(key)`, `sections(key)` (`null` = unrestricted, else class-sections with a class- or subject-teacher assignment in the current session), `subjectAssignments(key)`, plus `canAccessSection`/`canAccessSubject`. Data from the exported `TeachingService.activeAssignmentsForUser`, cached per request. *Sections are still a global name list shared by classes, so a section is a `{ classId, sectionId }` pair and a subject assignment `{ classId, sectionId, subjectId }`; M2 (per-session sections, `class_subject_id`, effective dates) reduces these to `sectionId` / `(sectionId, classSubjectId)`.*
  - [x] Unit suite for permission evaluation with scopes (PRD 11.1): `access-scope.service.spec.ts`, `permission-resolver.service.spec.ts`, `teaching.service.spec.ts`.
  - [x] Existing student/enrollment/teaching list endpoints filter by `AccessScope`. *They predate it; each is retrofitted when its module is reworked. Sections and class/subject teachers done in M2, students, guardians and enrollments in M3.*
- [x] Guardian and student roles hold only `portal:*` keys (`portal:access`), so their tokens are refused on staff endpoints (portal endpoints in M7).

### 4.5 Audit log (PRD 6.3, 8.1)

- [x] Org-scoped `audit_logs (actor_user_id, actor_type user|platform|system, action, entity_type, entity_id, before jsonb, after jsonb, ip, user_agent, request_id, impersonator_id, created_at)` (`src/modules/audit/`, migration `1792330000005-AuditLogs`). *Actor and entity ids are plain columns (no FK), so rows outlive the user or record; they go with their school. Actions are text, listed in `audit-actions.ts`.*
- [x] `platform_audit_logs` with the same shape plus a nullable `org_id` (no FK, so a school's deletion stays logged), no RLS, root connection only.
- [x] Immutable: the migration grants the app role only `SELECT, INSERT` on `audit_logs` (and nothing on `platform_audit_logs`); dev bootstrap does the same (`APP_ROLE_APPEND_ONLY_TABLES` in `rls.ts`).
- [x] `AuditService.record()` takes actor, IP, user agent and request id from the request context: `RequestContext` (`src/shared/request-context/`) over `nestjs-cls` (open point 15), whose middleware keeps the request; `TenantJobRunner` opens a CLS context per job with its synthetic request. It writes through the tenant connection, so it joins the caller's `ds.runInTransaction`. `PlatformAuditService.record(entry, manager?)` does the same on the root connection. Secret-looking keys are dropped from `before`/`after`.
- [x] Auth events (login, failed login, lock, activation, password change and reset, logout, logout-all, session revoke) in both realms, and role/permission changes (role create/clone/update/delete with before and after, role assign/unassign, member add/update/remove, admin grant/revoke). Platform: organization create/update/delete and ownership transfer, membership create/update/remove.
  - *A failed sign-in names the actor only if they're a member of that school; anyone else is logged anonymously (`unknown_account`), so a school's log never reveals accounts elsewhere. Credential and session changes live on the root connection, so their audit rows follow the change rather than sharing its transaction.*
  - *Not audited yet: token refresh (too frequent) and refresh-token reuse; attempts on an already-locked account.*
- [x] `GET /audit-logs` with filters (`action`, or a prefix like `role.`; `entityType`, `entityId`, `actorUserId`, `from`, `to`; paginated) behind `audit:read` (admin role; existing orgs' admin roles get it in the migration). Also `GET /platform/audit-logs` (`orgId` filter) for super-admins.
- [x] Tests: `audit-entry`, `audit.service`, `platform-audit.service`, `request-context`, `auth-audit` (sign-in events), role and member audit cases (unit); `test/audit-log.e2e-spec.ts` (DB: rows written, isolation, app role can't UPDATE/DELETE). *The e2e spec passes.*

### 4.6 Settings (PRD 6.24)

- [x] Extend `organizations`: `type` (school/college/madrasa/coaching/english_medium), `plan_id`, `trial_ends_at`, `onboarding_completed_at`, `listed_in_directory`, `eiin`, `logo_file_id`, `parent_org_id` (nullable, unused until Phase 3). Add `trial` and `past_due` to `OrganizationStatus` (migration `1792330000006-OrgSettings`).
  - *`plan_id` has no FK until `plans` exists (M1). `trial` and `past_due` schools resolve and work like active ones (`isOperationalOrganization`, used by `TenantMiddleware`, the public resolve endpoints and platform handoff).*
- [x] Org-scoped `org_settings` (one row per org, `uq_org_settings_org`) with a jsonb column per section, each validated by a DTO (`src/modules/settings/`). Types in `settings.types.ts`, defaults in `settings.defaults.ts`; stored values merge over the defaults, so a new field needs no data migration. The row is created with the organization (`OrgSettingsSeeder`, back-filled by `1792330000008-OrgSettingsRows`); writes lock it and store only the fields a school changed.
  - [x] `profile`: Bangla name, address, contact, website, founding year, principal name and signature file, brand colors, letterhead options. *The logo is `organizations.logo_file_id`.*
  - [x] `locale`: language, date format, numerals (bn/en), currency (ISO 4217), time zone (IANA), week start, weekend days. *Defaults: English, `DD/MM/YYYY`, BDT, `Asia/Dhaka`, week from Saturday, Friday off.*
  - [x] `numbering`: patterns for student ID, roll, receipt, invoice, certificate (each needs exactly one `{SEQ}`), plus `allowManualStudentId` (M3).
  - [x] `portal`: `studentAccounts`, `studentMinLevel` (default 6), or an explicit `studentClassIds` list.
  - [x] `results`: `verifyStep` on/off (default off).
  - [x] `attendance`: mode (day/period), lock after N days (default 7), cutoff time.
  - [x] `fees`: billing day (1–28), grace days, block results on dues.
  - [x] `notifications`: in-app/email/SMS per event (absent, fee due, payment received, result published, notice published), SMS sender ID (1b).
  - [x] `security` (added): `sessionIdleMinutes` for the idle timeout from 4.3.
- [x] `GET /settings` (`settings:read`) and `PATCH /settings/<section>` (`settings:update`), one typed route per section so the global ValidationPipe checks each body; nested objects merge, arrays replace, `null` clears a nullable field. Every change is audited (`settings.updated`, entity id = section) with before and after.
  - [x] `PATCH /settings/organization` for the school's own fields (name, type, EIIN, directory listing); `POST /settings/files/logo` and `/settings/files/signature` upload through `FileService` (the old file is removed). `GET` includes signed URLs for both.
  - [x] `GET /settings/display` (any signed-in member): name, logo URL, colors, locale, for branding and formatting pages.
  - [x] Seeds and migration: `admin` gets `settings:read`/`settings:update`; `principal` and `committee_member` get `settings:read`.
- [x] `SettingsService.get()` memoized per request and cached in memory per school (60 s TTL, `settingsCache`), invalidated on write; `OrgSettingsReader.get(orgId)` for singletons, through a tenant-pool connection scoped to the school. *Other processes see a change within the TTL.*
- [x] Tests: defaults and merge, DTO validation, `SettingsService`, `OrgSettingsReader`, session idle timeout (unit); `test/settings.e2e-spec.ts` (DB: defaults, merge, isolation, validation, organization fields, audit). *The e2e spec passes.*

### 4.6a Review fixes (2026-10-20)

A review of 4.1–4.7 found these security gaps; all are fixed, with unit tests and e2e tests that pass against the database:

- [x] **No role escalation:** outside school admins, `RoleService` refuses to create, edit, clone, assign or unassign a role with keys the caller doesn't hold (or school-wide when they only hold it `assigned`). This covers `POST /employees` `createUser.roleIds` and `POST /users`/invite `roleIds` (`findAssignable`). Only school admins change or remove a school admin. System roles: scope locked, `admin` permissions locked, guardian/student portal-only, no role mixes portal and staff keys.
- [x] **Pre-registered accounts:** an invite or `POST /users` for a PENDING (registered, never verified) account resets its password instead of linking it; tenant sign-in refuses PENDING accounts (`ACCOUNT_PENDING`).
- [x] **Activation:** never replaces a password the owner chose (`CredentialService.hasOwnPassword`: active, not temporary, and verified or active in some school); for such accounts it checks that password (with lockout) instead. Only PENDING memberships are activated; the token is consumed atomically; setting a password ends the account's other sessions. `GET /auth/activate` returns `hasPassword`. Platform-admin-created users get `must_change_password`.
- [x] **Sessions end when access shrinks:** removing, suspending or revoking school admin (tenant and platform), demoting/removing an old owner on transfer, and suspending or un-admining a platform user revoke the affected sessions (`SessionService.revokeAllForUserInOrg` / `revokeAllForUser`). `SessionService` moved to `SessionModule`.
- [x] **Client IP:** `req.ip` with Express `trust proxy` (`TRUST_PROXY`) in sessions, audit, request context and the throttler; the raw `X-Forwarded-For` header (forgeable, and longer than the 64-character column) is no longer read.
- [x] **Lockout race:** each attempt claims a slot in `failed_login_count` before the password check, and a right password that finishes after a lock started is refused.
- [x] **Idempotency keys per user** (`<userId>:<key>`, migration `1792330000007-IdempotencyKeyPerUser`).
- [x] **Settings:** nested-object fields reject arrays (`@IsObject`, merge keeps objects); writes lock the row; the row is created with the org (migration `1792330000008-OrgSettingsRows` back-fills); only changed fields are stored; the 60 s cache can't be refilled with stale values (per-org generation) and cached values are frozen; replaced logo/signature files are removed after commit (new uploads removed on failure); an organization field change commits only after its audit row; public resolve endpoints no longer return `status`; `OmitOrValidate` removed.
- [x] **Audit:** `clock_timestamp()` plus a `seq` identity tie-breaker; secret filter by exact keys and suffixes (`passMark` survives); platform email verification records `auth.account_activated`; platform actor type is `platform`/`user`/`system`; strict ISO dates in filters; no-op role updates aren't recorded; migration 0005 resolves the app role like `AppRoleGrants`; the isolation e2e now has rows in both schools; the `RequestContext` param decorator is renamed `ReqContext`; sensitive reads are audited (medical record, health notes).
- [x] **Identity and infra:** BD phone normalization handles `+880 01…`; idempotency replay status verified with an HTTP test; session cache prunes expired entries; job errors shown to users are safe and a failed enqueue marks the job failed; `hashPassword` moved to `common/identity/password.ts`; dead code removed; `FIELD_ENCRYPTION_KEY` required in staging too.
- [x] **RBAC and teaching:** `PATCH /subject-teachers/:id` and `PATCH /class-subject-groups/:id`; the medical upsert accepts `student_medical:create` or `:update`; unused `promotions:update` and `student_subjects:update` removed; migration 0004's `(custom)` rename can't collide and its `down()` is minimal (no broad grants); `TeachingService` returns fresh empty results; unused `AccessScope.can()` removed.
- [x] **Tests and CI:** e2e specs for numbering concurrency, `TenantJobRunner` isolation and the queue/jobs flow (they pass); `test:release:e2e` runs in band; CI drops the unused Redis service and runs frontend lint (its four React Compiler errors fixed). The Bangla PDF check stays in `pdf.service.spec.ts` (real Chrome in the unit job).
- [ ] **Still open:** the storage smoke e2e and branch protection (M9 13.1). TOTP (PRD 6.3) is not scheduled. *Paging reuse, home page settings and extra signatures were done in M9 13.2.* *Disciplinary and counselling notes are sensitive, like health notes (`SENSITIVE_NOTE_TYPES`, M3).*

### 4.7 CI

- [x] GitHub Actions (`.github/workflows/ci.yml`, on every PR and push to `main`): backend `format:check`, `lint:check` (no `--fix`, no warnings), `typecheck`, `npm test`, `npm run build`; `npm run test:e2e --runInBand` with Postgres 17 and Redis 7 service containers (the run creates `school_erp_e2e` and the restricted app role itself); frontend `next build`.
  - [ ] Required on every PR: mark the three jobs as required status checks in `main`'s branch protection (a repository setting, not code).
  - [x] Frontend lint in CI, after fixing its four React Compiler `set-state-in-effect` errors (theme toggles, carousel, `use-mobile`). *The workflow runs `npm run lint` before the frontend build.*
- [x] Tenant-isolation, grading and fee suites named so the PRD 11.5 release criteria can point at them: tests carry `[tenant-isolation]`, `[gpa-regression]` or `[fee-regression]` in their names, and `npm run test:release` runs exactly those (unit and e2e). Tagged so far: the tenant-isolation e2e and repository-scoping suites plus single cross-school cases; the grading and fee tags arrive with M5 and M6. Listed in `backend/README.md` ("Release suites").

### Done when

- [x] Stakeholders are gone and the app boots with no reference to them.
- [x] Email-or-phone login, lockout, refresh/session revoke and invites work end to end (e2e). *`test/auth-sessions.e2e-spec.ts`.*
- [x] Scope rules are covered by the unit suite.
- [x] Audit rows are written for auth and role changes, and the app role can't update or delete them. *`test/audit-log.e2e-spec.ts`.*
- [ ] Queue, storage, PDF (with Bangla text) and numbering have passing smoke e2e tests. *Queue, numbering and PDF (`pdf.service.spec.ts` drives a real Chrome) pass. Storage is tested only in memory; the smoke test against RustFS is in M9.*
- [ ] CI is green on a PR. *Every step passes locally; the workflow has not yet run on GitHub (M9 13.1).*

---

## 5. M1: Platform admin and onboarding

**Scope:** PRD 6.1 Phase 1a (super-admin only), 6.2, Google sign-in from 6.3, 7.1 and `domains-and-routing.md` sections 2–5a.

Migration `1792340000000-PlatformAndOnboarding` holds every schema change below (checked against a database migrated to the previous head: no drift; `down` and `up` again run clean).

### 5.1 Plans and entitlements (PRD 3.3, 6.1)

- [x] Platform table `plans (code, name, price_per_student, min_fee, currency, modules text[], limits jsonb {students, storageMb, users, admins}, is_active, sort_order)`, seeded with Free/Basic/Standard/Premium (`plans.catalog.ts`; the migration holds a frozen copy, `PlanSeeder` inserts missing rows under `DB_SYNC`). Prices are placeholders in poisha until sales sets them. `organizations.plan_id` gets its FK, plus `add_on_modules` and `limit_overrides`; existing schools moved to Standard.
- [x] `EntitlementService` (`src/modules/plans/`, exported, cached per school for 60 s, invalidated on platform changes): `get`, `hasModule`, `assertModule`, `assertLimit(orgId, key, delta)`. A school without a plan is on Free; a running trial grants Standard (never less than the school's own plan); an expired trial falls back to the school's plan.
  - *Limits enforced: active students (`StudentService.create`), storage (`FileService`, the M0 `TODO(M1)`), members (`addMember`), school admins (granting admin). Usage is counted on committed rows, so concurrent requests can overshoot slightly (soft limits).*
- [x] `@RequireModule('fees')` decorator + guard → 403 `MODULE_NOT_IN_PLAN`. Applied to adding/verifying/making primary a custom domain (`custom_domain`) and creating/cloning a role (`custom_roles`); listing and removing stay open after a downgrade.
- [x] Platform endpoints (`PlatformAdminGuard`), each writing `platform_audit_logs` in the same transaction:
  - [x] `PATCH /organizations/:id/plan { planCode, addOnModules? }`
  - [x] `POST /organizations/:id/trial/extend { days }` (from the later of now and the current end; 409 `NOT_ON_TRIAL`)
  - [x] `PUT /organizations/:id/limits` *(PUT, not PATCH: the body replaces the overrides; an omitted key follows the plan, `null` is unlimited)*
  - *`POST /organizations` also takes `planCode` (default Free) and `trialDays`; `GET /platform/plans` lists the catalog.*
- [x] School directory: `GET /organizations` (super-admin) filters by `q`, `plan`, `status`, `type`, `district` (profile settings), `createdFrom`/`createdTo`, paginated, with plan, add-ons, overrides, trial end, district and active student count. *The count is a live subquery, not a cached counter; revisit if the directory gets slow.* Others still get the list of their own schools.

### 5.2 Slugs

- [x] One reserved list in `backend/src/shared/slug/reserved-slugs.ts`, served at `GET /public/slugs/reserved` (with the pattern) for `frontend/src/lib/tenant.ts`.
- [x] Slug rule `^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$` in every DTO (`@IsSlug()`, also refuses reserved slugs); the migration rewrites existing slugs that break it (`_` → `-`, collisions get `-2`, …) and puts the old value in the history, so it keeps redirecting.
- [x] `GET /public/slugs/check?slug=` returns availability, the reason (`invalid`, `reserved`, `taken`) and up to three suggestions; rate-limited (`PUBLIC_LOOKUP_THROTTLE`, 10/min).
- [x] `organization_slug_history (org_id, slug unique, created_at, expires_at)`; a platform table, so `rls.ts` leaves it out (`PLATFORM_TABLES_WITH_ORG_ID`).
- [x] `PATCH /settings/slug` (school admin, once per 30 days: 409 `SLUG_CHANGE_TOO_SOON`) in one transaction with a history row and a platform audit row; the school's own log gets `settings.slug_changed`. A school may reclaim its own old slug.
- [x] `TenantMiddleware` answers an old slug with 410 `TENANT_MOVED` and the current `slug`; `/public/organizations/by-slug` returns the current slug with `movedFrom`. History slugs can't be claimed by another school until they expire (expired rows are removed when the slug is claimed).

### 5.3 Self-serve signup (PRD 6.2, 7.1)

- [x] Platform table `signup_requests (school_name, type, slug, owner_name, email, phone, password_hash, token_hash, expires_at, completed_at, org_id)`; it never reserves the slug. The password hash is cleared once the request is used.
- [x] `POST /public/signup`: validate (a reserved or taken slug is 409 with suggestions), store, email the verification link (`signup-verification` template, on the product domain); the same 202 answer whether or not the email has an account.
- [x] `POST /public/signup/verify { token, slug? }`, in one transaction:
  - [x] Re-check the slug (`slug` replaces it when it was taken in the meantime).
  - [x] Create or link the user: an active account keeps its password; a never-verified (PENDING) one gets the signup's password and its sessions end. A phone already used by another account is left off the new one.
  - [x] Create the org through `OrganizationService.createForSignup` (trial ending in 30 days, Free afterwards, roles, settings row, ACTIVE owner membership, no activation link).
  - [x] Issue a handoff code; the response carries `redirectUrl` = `https://<slug>.<root>/auth/handoff?code=…&next=/onboarding`.
- [ ] SMS OTP step on the same request record **(1b)**.

### 5.4 Onboarding and "Find your school"

- [x] `GET /onboarding/checklist` computes each step from real data (profile address + contact, current session, classes + sections, curriculum for the current session, staff, students) and returns a percentage of the available steps and `canComplete`. *Grading and fee heads are listed as unavailable until M5/M6.* New permission `onboarding:manage` (admin; migration grants it to existing admin roles).
- [x] `POST /onboarding/complete` (required steps done, else 409 `ONBOARDING_INCOMPLETE` with `missing`) and `POST /onboarding/skip` set `onboarding_completed_at` (audited in the school's log); `GET /auth/me` carries `organization.onboardingCompletedAt` for the frontend gate. Existing schools were marked onboarded by the migration.
- [ ] Code-defined templates in `src/shared/templates/`, applied by idempotent "apply" endpoints (`GET /onboarding/templates`, `POST /onboarding/templates/curriculum/:code/apply { academicYearId? }`, matching by name/code and adding only what is missing):
  - [x] NCTB classes and subjects (Class 1–10, SSC subject codes, Science/Business Studies/Humanities groups for 9–10)
  - [x] Cambridge (Year 1–11, IGCSE/O Level codes, Science/Commerce groups)
  - [x] Alia madrasa (Ebtedayee and Dakhil, Science/General groups)
  - [x] Grading templates (BD GPA 5.0 and the others in M5). *M5: BD GPA 5.0, GPA 4.0, Cambridge, percentage/division, Alia madrasa; `POST /onboarding/templates/grading/:code/apply`.*
  - [x] BD government holidays for the year. *M4: the six fixed-date ones (`POST /onboarding/templates/holidays/bd/apply`); the lunar-calendar ones are listed for the school to date each year.*
  - [x] Default fee heads. *M6: `POST /onboarding/templates/fee-heads/apply`.*
  - *The subject lists were written from the published syllabi and should be reviewed by someone who runs a school before the pilot.*
- [x] `POST /public/find-school { email }`: always 202; enqueues a `mail` job that lists every operational school with an ACTIVE membership, each linking to `https://<host>/login?identifier=…` (the primary verified custom domain, else the subdomain); nothing is sent to unknown addresses; rate-limited per IP (10/min) and per recipient (3/hour, in memory per process). Phone input **(1b)**.
- *Sample data (`POST /onboarding/sample-data`) moved to Phase 2 (section 15). Pilot schools start empty, and the performance seed covers demos.*

### 5.5 Google sign-in (PRD 6.3, `domains-and-routing.md` 5a)

- [x] Env `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional: the routes answer 404 `GOOGLE_SIGNIN_DISABLED` when unset); callback `${APP_URL}/api/oauth/google/callback` (`GOOGLE_REDIRECT_URI` overrides).
- [x] Platform tables `user_identities (user_id, provider, subject, email, linked_at, last_used_at)`, unique `(provider, subject)` and `(user_id, provider)`, and `oauth_states (state_hash, code_verifier, nonce, return_host, org_id, next, intent, user_id, expires_at, used_at)`; `users.password_set` (false for accounts created through Google signup).
- [x] `GET /oauth/google/start?return=&next=&intent=signin|signup`: return-host allow-list (root subdomains of operational schools, `verified`/`active` custom domains, the admin host, the product domain for signup and platform sign-in), same-host `next` only (`safeNext`), single-use state (10 min), PKCE S256, nonce. Excluded from `TenantMiddleware`; rate-limited. *Linking starts from `POST /auth/identities/google/link` or `POST /platform/auth/identities/google/link` (signed in), which return the Google URL.*
- [x] `GET /oauth/google/callback`: consume state, exchange code, verify the ID token (RS256 signature against Google's published keys, issuer, audience, expiry, nonce, `email_verified`) with Node's crypto (no new dependency); store no Google tokens.
- [x] Account match: linked identity, else verified email (link it, set `email_verified_at`; a PENDING account gets a fresh unknown password and its sessions end); never create a membership. No match → `/login?error=google_no_account` on the starting host (the same for non-members), or continue signup with a signed 30-minute ticket (`/signup?google_ticket=…`, then `POST /public/signup { googleTicket }`).
- [x] School sign-in: the existing `issueHandoff` checks (active account, operational school, ACTIVE membership), then a handoff code and a redirect to the return host's `/auth/handoff`; `POST /auth/handoff` runs the full sign-in checks. Platform sign-in: a platform handoff code redeemed by new `POST /platform/auth/handoff/exchange`.
- [x] Link (signed-in `intent=link`) and unlink (`DELETE /auth/identities/google`, `DELETE /platform/auth/identities/google`; 409 `PASSWORD_REQUIRED` without a password); identities listed in `GET /auth/me` and `GET /platform/auth/me`.
- [x] Audit events: `auth.google_signin` and `auth.identity_linked` in the platform log (the callback isn't a school request; the school session itself is logged as `auth.login` at the handoff), `auth.identity_unlinked` in the realm's log.
- [x] Tests: ID-token verification (signature, unknown key, `alg`, issuer, audience, nonce, expiry, issue time, unverified email), PKCE, `safeNext` (unit, `FakeGoogle`); `test/google-signin.e2e-spec.ts`: start → callback → handoff → session from a subdomain and a custom domain, non-member vs unknown account, unverified email, state reuse, open-redirect attempts, platform sign-in, link conflicts, unlink without password, Google signup.

### Done when

- [x] A school signs up, verifies by email and lands signed in on its own host (`test/signup.e2e-spec.ts`).
- [x] The NCTB template applies and the checklist shows the right percentage (`test/onboarding.e2e-spec.ts`).
- [x] Reserved and taken slugs are rejected with suggestions; an unverified signup reserves nothing (`signup`, `slugs` e2e).
- [x] "Find your school" gives the same response for known and unknown emails (`onboarding` e2e).
- [x] Only a super-admin can create schools, change plans and extend trials, and each action is in the platform audit log (`test/organization.e2e-spec.ts`, rewritten against the database).
- [x] A member signs in to their school with Google from its subdomain and from its custom domain; a non-member gets the same error as an unknown account (`google-signin` e2e).

---

## 6. M2: Academic structure and staff directory

**Scope:** PRD 6.4 (without batch mode) and the staff directory (decision 4 of PRD v1.3).

*Implemented 2026-10-24 (staff import with M3). Migrations `1792350000000-AcademicSetup` and `1792350000001-PerSessionSections` ran (up, down, up) on a copy of the migrated schema seeded with legacy sections, links, enrollments, teachers and promotions, and `db:generate` finds no drift afterwards. Unit suites and the e2e suite (`test/academic-structure.e2e-spec.ts`) pass against Postgres 18.*

### 6.1 Sessions, terms, shifts, rooms

- [x] Academic years: validate `start < end` and no overlap; `GET /academic-years/current`. Keep the `academic_years` table name; the UI calls them sessions. *Dates are now required on create (`@IsDateOnly`), checked again on update; soft-deleted sessions don't count. `SESSION_OVERLAP` (409), `INVALID_DATE_RANGE` (400), `NO_CURRENT_SESSION` (404).*
- [x] `terms (academic_year_id, name, start_date, end_date, sort_order)` with CRUD. *Inside the session's dates; unique name per session.*
- [x] `shifts (name, start_time, end_time, sort_order)` with CRUD. *Deleting one leaves its sections without a shift.*
- [x] `rooms (name, building, capacity, type)` with CRUD (used by exams and timetable later). *Unique name per school; `type` classroom/lab/hall/library/office/other.*
- [x] Catalog keys and seed updates for the three new resources. *`terms:*`, `shifts:*`, `rooms:*`, plus `academic_years:rollover` (principal and admin). Readers of academic setup (teacher, class teacher, committee member) get the read keys; the migration adds them to existing orgs.*

### 6.2 Per-session sections

- [x] New `sections (academic_year_id, class_id, shift_id nullable, name, capacity, room_id nullable, is_active)`, unique `(org_id, academic_year_id, class_id, name)`, with RLS and grants. *Rebuilt in place, so the table keeps its policy and grants.*
- [x] Migration `PerSessionSections`:
  - [x] For each `class_sections` row, create a section in every year that has enrollments, teacher assignments or timetable rows for that class + section; otherwise in the current year. *Promotions count as use too. A link nothing used, in a school with no current session, is dropped.*
  - [x] Repoint `student_enrollments`, `class_teachers`, `subject_teachers` and `class_timetables` `section_id` to the new rows (match on class + old section + year). *And `student_promotions` from/to. The migration stops if any row still points at a global section.*
  - [x] Drop `class_sections` and the old `sections`.
- [x] Remove the global section-name CRUD and `classes/:classId/sections` routes. *`ClassModule` is flat now (one controller, service, repository).*
- [x] New routes: `GET/POST /sections?academicYearId=&classId=`, `PATCH/DELETE /sections/:id`. *Reads follow `AccessScope`. Enrollments must use a section of their class and session (`SECTION_NOT_IN_CLASS`) and block deleting it (FK `RESTRICT` → 409).*

### 6.3 Curriculum and subject components

- [x] `subjects`: keep `(org, code)` unique; drop `is_optional`.
- [x] `class_subjects`: add `subject_type` (compulsory/optional/fourth/elective) and `subject_group_id` nullable; drop `is_compulsory`. *Back-filled: compulsory → `compulsory`, else `optional`.*
- [x] `class_subject_components (class_subject_id, component cq|mcq|practical|written|oral, full_marks, pass_marks, sort_order)` with CRUD under the class subject. *`/class-subjects/:id/components` (class subject read/update keys); one per kind; pass ≤ full. `POST /class-subjects` also takes `components` and totals `full_marks` from them.*
- [x] Enrollments gain `subject_group_id`. *Must be a group the class offers in the session (`GROUP_NOT_OFFERED`).*
- [x] `student_subjects` gains `is_fourth_subject`; at most one per enrollment, and only for a `fourth`/`optional` class subject. *Partial unique index plus service check (`FOURTH_SUBJECT_TAKEN`, `NOT_A_FOURTH_SUBJECT`).*
- [x] Add the missing PATCH on `class-subject-groups`. *It already existed.*
- [x] *Templates: class lists are typed (compulsory / optional / `fourth`), group subjects become class subjects (tagged with their group when only one group lists them), and NCTB Class 9–10 subjects get the SSC split (CQ/MCQ, or CQ/MCQ/practical; pass 33%).*

### 6.4 Effective-dated teacher assignments

- [x] `class_teachers` and `subject_teachers`: add `effective_from` (default session start) and `effective_to` (nullable); current-assignment unique keys become partial (`WHERE effective_to IS NULL`). *Both drop `class_id` / `academic_year_id` (the section implies them). Days are inclusive. Existing rows start on their session's first day.*
- [x] `subject_teachers` references `class_subject_id` instead of `class_id + subject_id`. *The migration creates a missing class subject rather than lose an assignment.*
- [x] Changing a teacher closes the old row and opens a new one in one transaction. *`PATCH { employeeId, effectiveFrom? }` (default today in the school's zone): the old row ends the day before. On the row's own first day it re-points instead. Only active or on-leave staff can be assigned.*
- [x] Delete only for a row created in error (no dependent data); otherwise end-date it. *`POST …/:id/end { effectiveTo? }`. Ended rows are history: no edit (`ASSIGNMENT_ENDED`), no delete (`ASSIGNMENT_HISTORY`). M4/M5 add their dependent-data checks to delete.*
- [x] Add the missing PATCH on `subject-teachers`.
- [x] `TeachingService.activeAssignments(employeeId, date)` (feeds `AccessScope`) and `assignmentOn(sectionId, classSubjectId, date)` (history). *Lists take `?on=YYYY-MM-DD` and `?current=true|false`. `AccessScope` now answers in section ids and `(sectionId, classSubjectId)`, for assignments in effect today.*

### 6.5 Session rollover

- [x] `POST /academic-years/:targetId/rollover { fromYearId, include: { sections, curriculum, teachers }, mode? }` as a job, in one transaction. *202 with the job (`GET /jobs/:id`), `academic` queue, `academic_years:rollover`. The request is checked before queuing and again in the job's transaction; audited as `academic_year.rolled_over`.*
- [x] Copies sections, class subjects with components and groups, and current teacher assignments, with new ids. *Teachers start on the target's first day; skipped when their section or subject has no copy, or they're no longer active. A primary class teacher stays primary unless the target section already has one. Teachers only: matched onto existing target sections and subjects.*
- [x] Refuses when the target already has rows of an included kind, unless `mode: 'merge'` (skips existing names). *409 `ROLLOVER_TARGET_NOT_EMPTY` with `taken: [...]`.*
- [x] Never touches enrollments.

### 6.6 Staff directory

- [x] `employees`: generated `employee_number` via `NumberingService` (overridable), Bangla name, NID (encrypted), photo file, employment type. *Pattern setting `numbering.employeeId` (default `EMP-{SEQ:4}`); numbers typed in by hand are skipped. `POST /employees/:id/photo` (`employee_photo` purpose); `GET /employees/:id` adds a signed `photoUrl`. Employment type permanent/contract/part_time.*
- [x] `POST /employees/:id/invite` uses the M0 invite flow with the employee's email or phone and a default role by designation. *`designations.default_role_id` (a staff role the user may assign); `roleIds` overrides. Email → activation link, phone only → slip. Needs `users:create`; links `employees.user_id`; audited as `employee.invited`. The old `createUser` option (admin-chosen password) is gone.*
- [x] Staff Excel import through the import framework (M3) with type `staff`. *Landed with M3 (`StaffImporter`); logins come from the invite afterwards.*

### Done when

- [x] A session with shifts, terms, per-session sections and curriculum with components can be built from the NCTB template (e2e).
- [x] The section migration runs cleanly on a copy of the dev database with existing data. *Run on a seeded copy of the migrated schema (see the note above); repeat on the real dev database before deploying.*
- [x] Teacher changes keep history, and `assignmentOn` answers who taught a subject on a past date.
- [x] Rollover copies a session and refuses to overwrite.
- [x] A scoped teacher sees only their own sections (e2e).

---

## 7. M3: Student information system

**Scope:** PRD 6.6 (transfers within the school) and the Excel import from 6.2.

*Implemented 2026-10-24. Migration `1792360000000-StudentProfileAndGeo` ran (up, down, up) on a seeded copy of the M2 schema, and `db:generate` finds no drift. Unit suites and `test/student-information.e2e-spec.ts` pass against Postgres 18; the e2e specs use an in-memory `StorageService` (`test/support/storage.ts`) and real headless Chrome for PDFs.*

### 7.1 Profile and status

- [x] `students`: add `name_bn`, `birth_reg_no`, `blood_group`, `previous_school`; `photo_file_id` replaces `photo_url`. *Blood group moves off the medical record (copied over). `POST /students/:id/photo`; `GET /students/:id` adds a signed `photoUrl`. Phones are stored normalized.*
- [x] Platform `geo_divisions`, `geo_districts`, `geo_upazilas` seeded from BBS data; `GET /public/geo/...`; addresses gain `division_id`, `district_id`, `upazila_id`. *Data in `shared/geo/bd-geo.data.ts` (8 / 64 / 494 units, from nuhil/bangladesh-geocode, MIT), seeded by the migration and, with sync, `GeoSeeder`. A lower unit fills its parents; mismatches are `INVALID_GEO`.*
- [x] **Student ID:** `admission_number` generated from the org pattern (`{YY}{CLASS}{SEQ:4}` default) at create or import; manual value only when the setting allows it. *Counted per rendered prefix (`patternScope`), so each year and class starts at 1; `{CLASS}` is the class code, else its level padded (`06`). `POST /students` takes `classId` for it (`CLASS_REQUIRED`). Typed IDs need `allowManualStudentId` (`MANUAL_ID_NOT_ALLOWED`).*
- [x] **Status lifecycle:**
  - [x] Enum `active`, `suspended`, `transferred`, `left`, `graduated`, `dropped_out` (`applicant` comes with admissions); migration maps `inactive` → `left`.
  - [x] `POST /students/:id/status { status, reason, effectiveDate }` validates transitions and writes `student_status_history`. *Leaving statuses close the current enrollment (transferred / left / completed); re-admission reopens it and counts against the plan again. In EnrollmentModule because it touches both.*
  - [x] Plain PATCH can no longer change status.
- [x] **Search:** `pg_trgm` GIN indexes on English and Bangla names; search by name, ID, phone and guardian phone; filters by class, section, status, gender, religion. *`?q=`; class/section filters use the given or current session. The indexes are `synchronize: false` and created by the migration (prod) or `StudentSearchBootstrap` (sync).*
- [x] Student list export (Excel/PDF) as a job. *`POST /students/export` (`students:export`), audited as `data.exported`; the requester's scope is fixed when it is asked for. `GET /jobs/:id` now returns a signed `downloadUrl` for jobs that made a file.*
- [x] *Scope: student endpoints (and every `/students/:id/...` sub-resource, guardians, enrollments) follow `AccessScope`: a scoped teacher reaches students enrolled in the sections they teach (`StudentScope`).*

### 7.2 Guardians and portal accounts

- [x] Relation enum `father`, `mother`, `local_guardian`, `brother`, `sister`, `other`; add `occupation`, `income`, `nid` (encrypted), `name_bn`. *`income` is monthly, in minor units.*
- [x] Partial unique `(org_id, phone) WHERE deleted_at IS NULL` on guardians (also the import match key). *Normalized phones; the migration clears the phone of a later duplicate. Creating inline with a known phone links that guardian.*
- [x] Every guardian gets a user account (email or phone) and an ACTIVE guardian membership on create or import. *Email: an activation link (sent after commit). Phone only: no password until `POST /guardians/:id/portal-slip` prints one. Someone already a member (a teacher) keeps their account and gains the guardian role.*
- [x] Students get an account only when their class qualifies under `org_settings.portal` (re-checked at promotion). *At enrollment, when the student has their own email or phone; skipped when it belongs to a member already (often a guardian's phone). `POST /students/:id/portal-slip`.*
- [x] All account creation goes through `OrgUserService` and the invite flow; no hand-set passwords. *`InviteService.provision` (mail deferred to after commit) and `issueSlip`; `RoleService.assignPortalRole` gives the portal-only roles without the escalation check. Accounts without a password share an unusable hash with `password_set = false`, so bulk imports skip bcrypt. The old `createUser` options on students and guardians are gone.*

### 7.3 Enrollment, transfers, promotion

- [x] Enrollment validation: section belongs to the class and year; capacity (override with `enrollments:override_capacity`); student active; roll unique per section. *`SECTION_FULL`, `CAPACITY_OVERRIDE_FORBIDDEN`, `STUDENT_NOT_ACTIVE`, `ROLL_TAKEN`.*
- [x] **Transfers:** `POST /enrollments/:id/transfer { sectionId, reason, effectiveDate }` writes `enrollment_changes` and updates the enrollment. *Same class and session; the roll moves when free there, else is cleared. `GET /enrollments/:id/transfers`.*
- [x] **Promotion** (replaces `student_promotions`):
  - [x] `promotion_batches (from_year_id, to_year_id, class_id, status draft|committed|rolled_back, options jsonb {rollBy merit|keep|alphabetical, shuffleSections}, committed_at, committed_by)`.
  - [x] `promotion_batch_items (enrollment_id, outcome promote|detain|conditional|graduate, to_class_id, to_section_id, new_roll, overridden, note)`.
  - [x] `POST /promotions/batches` builds the draft (outcome from the published combined result when it exists, else promote) and computes rolls and sections; `GET` is the preview. *No results yet (M5): everyone is promoted, merit uses the old roll. The next class is the next level up; the final class graduates. Same-name sections, or spread evenly with `shuffleSections`.*
  - [x] `PATCH /promotions/batches/:id/items/:itemId` for manual overrides.
  - [x] `POST /promotions/batches/:id/commit` (job, one transaction): create next-year enrollments, mark old ones `promoted`/`completed`, graduate the final class. *`promotions:commit`; refused (`PROMOTION_NOT_READY`) while a student has no section, a roll repeats or someone is already enrolled.*
  - [x] `POST /promotions/batches/:id/rollback` within 24 hours, only if nothing references the new enrollments. *Checks subject choices, transfers, attendance (M4) and marks (M5).*
  - [x] Migration drops `student_promotions` (moving any rows into a closed legacy batch).

### 7.4 Excel import (PRD 6.2)

- [x] `src/modules/imports/`: `imports (type students|guardians|staff|marks, file_id, status uploaded|validating|validated|committing|done|failed, mode all_or_nothing|valid_only, totals jsonb, errors jsonb [{row, column, code, message}])`. *Types `students` (with guardians), `staff` and `marks` (M5); `guardians`-only plugs into the same `Importer` contract.*
- [x] `GET /imports/templates/:type`: a generated workbook with headers, examples and data-validation lists.
- [x] `POST /imports` (upload) → validation job: required fields, formats, phone normalization, duplicates in the file and against the DB, class/section existence. *Also rolls, groups, capacity and the manual-ID setting.*
- [x] `GET /imports/:id`: row-level preview.
- [x] `POST /imports/:id/commit` (job): students, guardians (matched by phone), links, enrollments and portal accounts; one transaction for `all_or_nothing`, per-row savepoints for `valid_only`.
- [x] 500 students validate and commit in well under a minute. *About 30 s for the whole e2e spec, 500 rows included.*

### 7.5 Documents, health, notes

- [x] Documents: `file_id` replaces `file_url`; `verification_status` (pending/verified/rejected) with `verified_by`/`verified_at`. *Multipart upload; `POST …/:id/verify`, `GET …/:id/download`.*
- [x] Health: medical record fields encrypted; the student 360 view omits health without `student_medical:read`. *Plus `medications`, `vaccinations`; the migration encrypts existing rows.*
- [x] Notes: `health`, `disciplinary` and `counselling` types need `student_notes:read_sensitive`, enforced in the repository query. *Writing them needs it too (`SENSITIVE_NOTE_FORBIDDEN`). Principal and admin hold it.*

### 7.6 Certificates, ID cards, student 360

- [x] `certificates (student_id, type tc|testimonial|character|study, serial, issued_at, issued_by, data jsonb, status valid|revoked, revoke_reason, verify_token)`; serial from `NumberingService`. *`data` freezes the student's details (names, parents, class, roll, session) and the verify URL.*
- [x] One fixed PDF layout per certificate type, with a QR code to `https://<host>/verify/<token>`. *`POST /certificates/:id/pdf` (job); a revoked one prints a REVOKED stamp.*
- [x] `GET /public/certificates/verify/:token` returns name, type, issue date and status only.
- [x] ID cards: one fixed layout, bulk PDF per section with photo and QR; `students.rfid_card_no` column. *`POST /sections/:id/id-cards` (`id_cards:print`); the QR holds the student ID.*
- [x] `GET /students/:id/overview` (student 360): profile, enrollment, guardians; attendance, results and fees summaries added as M4–M6 land. *Each part appears only with its permission. Attendance (the current session so far) landed with M4.*

### Done when

- [x] 500 students with guardians import from the template, showing row errors before commit, in both modes (e2e).
- [x] Promotion previews, commits and rolls back within 24 hours (e2e).
- [x] Student IDs follow the configured pattern with no duplicates under concurrency.
- [x] Sensitive notes and health data are hidden without the permission (e2e).
- [x] A certificate QR code verifies on the public endpoint, and a revoked one shows as revoked.

---

## 8. M4: Attendance and student leave

**Scope:** PRD 6.7 student attendance, online only (offline sync and alerts are 1b).

*Implemented 2026-10-24. Migration `1792370000000-AttendanceAndLeave` ran (up, down, up) on the migrated M3 schema, and `db:generate` finds no drift. Unit suites and `test/attendance.e2e-spec.ts` pass against Postgres 18 with RLS on, headless Chrome for the register PDF.*

### 8.1 Model

- [x] `holidays (date_from, date_to, name, type public|school|religious, applies_to all|class ids)`; the BD template from M1 applies. *`class_ids uuid[]`, empty = the whole school; unique `(org_id, name, date_from)`. `POST /onboarding/templates/holidays/bd/apply { year? }` adds the six fixed-date government holidays idempotently and returns the moon-dependent ones (`toConfirm`) for the school to add once announced. CRUD on `/holidays`.*
- [x] `attendance_statuses (code, label_en, label_bn, counts_as present|absent|late|leave|half_day, is_system, sort_order)`, seeded with Present, Absent, Late, Leave, Half-day. *The five system statuses are code-defined (`SYSTEM_STATUSES`, like the permission catalog), so nothing is seeded per school; the table holds the school's own (`symbol` for the register grid, `is_active`; delete only while unused, `STATUS_IN_USE`). `GET /attendance/statuses` returns both.*
- [x] `attendance_registers (section_id, date, period_id nullable, taken_by, submitted_at, client_request_id)`, unique `(org_id, section_id, date, coalesce(period_id))`. *Two partial unique indexes (day: `period_id IS NULL`; period). A register exists once submitted.*
- [x] `attendance_records (register_id, enrollment_id, status_code, remark, updated_by, updated_at)`, unique `(register_id, enrollment_id)`. *One row per student on the roster, not only the exceptions, so reports are plain counts. An enrollment with records can't be deleted (409).*
- [x] `attendance_corrections (record_id, old_status, new_status, changed_by, changed_at, reason, source manual|sync_overwrite)`. *Plus `leave_approval`.*

### 8.2 Marking

- [x] `GET /attendance/sections/:sectionId?date=`: roster of active enrollments on that date with current statuses, defaulting to Present. *Active enrollments now, plus anyone already recorded in the register; Leave by default for approved leave. Shows `dayOff` (holiday/weekend), `locked` and the register.*
- [x] `PUT /attendance/sections/:sectionId?date=`: exceptions only, `Idempotency-Key`, one-transaction bulk upsert (< 1 s for 50 students). *Register row-locked (`INSERT … ON CONFLICT DO NOTHING` then `FOR UPDATE`), so concurrent submits queue. Unlisted students keep their status on a taken register. 50 students save in well under a second in e2e.*
- [x] Rejected on holidays and weekend days (`ATTENDANCE_HOLIDAY`). *Also future days (`ATTENDANCE_FUTURE_DATE`) and days outside the section's session (`DATE_OUTSIDE_SESSION`).*
- [x] Rejected outside the user's scope (`attendance:take`, assigned sections). *404, like the other scoped single-section endpoints.*
- [x] Changes to submitted records require a reason and write a correction. *`CORRECTION_REASON_REQUIRED` (nothing written); one `attendance.corrected` audit row per submission. `GET /attendance/sections/:id/corrections?date=` lists them.*
- [x] Records older than the lock window require `attendance:edit_locked`. *`ATTENDANCE_LOCKED` (403); with `lockAfterDays` 7, today and the 7 days before stay open. Applies to first submissions too.*
- [x] `GET /attendance/submission-status?date=` lists sections not yet submitted. *Every active section of the session (scope applies) as `submitted`, `pending` or `holiday`, with totals.*
- [x] Domain event `attendance.submitted` recorded for the 1b absentee-alert job; nothing is sent in 1a. *New outbox table `domain_events` (`DomainEventService.record`, same transaction); payload has the absent enrollments.*
- *Period mode: `?periodId=` is required when `attendance.mode` is `period` (`PERIOD_REQUIRED`) and refused in day mode (`PERIOD_MODE_OFF`). A student's day status in reports is the day register, or the first period taken that day.*

### 8.3 Student leave

- [x] `student_leave_requests (enrollment_id, from_date, to_date, reason, attachment_file_id, status pending|approved|rejected, applied_by_user_id, decided_by, decided_at)`. *Plus `student_id`, `decision_note` and `cancelled`; overlapping open requests are refused (`LEAVE_OVERLAPS`). Attachment: `POST /student-leaves/:id/attachment` (image or PDF).*
- [x] Guardians apply through `/portal` (M7); the class teacher (scope) approves or rejects. *`POST /portal/children/:id/leave` (M7). Staff side: `/student-leaves` (list, create on a guardian's behalf, approve, reject, cancel). Deciding needs `student_leaves:approve` and, for assigned-scope roles, being the section's class teacher (`AccessScope.homeSections`; else 403 `NOT_CLASS_TEACHER`). The portal endpoint arrives with M7 and calls `StudentLeaveService.create`.*
- [x] Approval pre-fills Leave in the registers for those dates; overwriting it with Absent needs a correction. *Registers already taken get Leave as `leave_approval` corrections; later ones default to Leave, and anything else then needs a reason.*

### 8.4 Reports

- [x] Daily summary by class and section. *`GET /attendance/reports/daily?date=`: enrolled, submitted, counts and percentage per section, class and school.*
- [x] Monthly register PDF in the paper register layout (A4/Legal landscape). *`GET /attendance/reports/monthly-register?sectionId&month` (grid as JSON) and `POST` (PDF job, `paper`); holidays and weekends shaded, daily present totals, signature lines.*
- [x] Defaulters below X%. *`GET /attendance/reports/defaulters?threshold=75&from&to&classId&sectionId`.*
- [x] Late-comers. *`GET /attendance/reports/late-comers?minLate=1&…`.*
- [x] Unit suite for summary and percentage math. *`attendance-math.spec.ts`: late counts as present, a half-day as half, leave as a day not attended, one decimal.*
- *All reports follow `attendance:read` scope. The student 360 view now carries the current session's attendance; promotion rollback is refused once a new enrollment has attendance.*

### Done when

- [x] The 1a acceptance criteria of PRD 6.7 pass in e2e: holiday block, lock, correction audit, scope, submission tracking.
- [x] Saving 50 students takes under 1 second on the performance seed. *90–164 ms (`npm run perf:seed`).*
- [ ] The monthly register PDF matches the paper layout (checked against a sample register). *Renders; still to be compared with a school's paper register.*

---

## 9. M5: Exams and results

**Scope:** PRD 6.9 core cycle. Exam routine, seat plans, admit cards, invigilators and the report-card designer are Phase 2.

*Implemented 2026-10-24. Migration `1792380000000-ExamsAndResults` ran (up, down, up) on the migrated M4 schema, and `db:generate` finds no drift. Unit suites (the engine's `[gpa-regression]` suite included) and `test/exams-results.e2e-spec.ts` pass against Postgres 18 with RLS on, headless Chrome for the PDFs.*

### 9.1 Grading engine (pure TypeScript)

- [x] `src/modules/grading/engine/` with no Nest or DB dependencies.
- [x] Per-subject: component marks → marks, grade, point, pass/fail per component (minimum pass per component). *Plus the subject pass mark and the scale's pass band; fractional totals rounded per the rules (BD: up).*
- [x] Overall: total, GPA, grade, failed-subject count; F in any compulsory subject → overall F. *Any subject that counts (all but exempt ones and the 4th) fails the result, so optional/elective choices count too.*
- [x] 4th-subject bonus: point − 2.0 when above 2.0, GPA capped at 5.00.
- [x] Grace marks (max per subject and total, only to reach pass); absent and exempt handling; rounding to 2 decimals. *Grace goes to the smallest needs first and lifts failing components; absent subjects get none; exempt subjects leave totals and GPA.*
- [x] Combined results: weighted per-subject marks across exams, then graded. *Per component, scaled to the heaviest exam's full marks.*
- [x] Positions: section and class merit with configurable tie-breakers (GPA, total, compulsory total, roll). *`results.tieBreakers` setting (also `percentage`); passed first, then failed by fewest failed subjects; full ties share a position.*
- [x] **Regression suites** (PRD 11.5): *`engine.spec.ts`, tagged `[gpa-regression]`.*
  - [x] BD GPA 5.0: board cases for 4th subject, compulsory F, component pass and grace.
  - [x] GPA 4.0 *(UGC uniform scale)*
  - [x] Cambridge A*–U *(IGCSE A*–G, U)*
  - [x] Percentage/division
  - [x] Alia madrasa *(the board's GPA 5.0 rules)*
  - *The templates (`shared/templates/grading.ts`) were written from the published rules and should be checked against a board result sheet before the pilot.*

### 9.2 Model

- [x] `grading_systems (name, kind gpa|letter|percentage, rules jsonb)` and `grade_scale_items (grading_system_id, letter, min_mark, max_mark, point, is_fail)`, created from templates. *`min_percent`/`max_percent`; one default system per school (`is_default`). `/grading-systems` (CRUD, `templates/:code`, `PUT :id/scale`); onboarding `POST /onboarding/templates/grading/:code/apply` (idempotent) and the checklist's grading step is live.*
- [x] `class_grading (academic_year_id, class_id, grading_system_id)`. *`/class-grading`; classes without one use the default (`NO_GRADING_SYSTEM` when there is none).*
- [x] `exam_types (name, default_weight)`.
- [x] `exams (academic_year_id, term_id, exam_type_id, name, weight, start_date, end_date, status)`. *Status `draft` → `open` (`POST /exams/:id/open` creates the sheets and the exam's own result definition per class); deleting needs no marks.*
- [x] `exam_subjects (exam_id, class_subject_id, full_marks, pass_marks)` and `exam_subject_components` copied from the class subject, editable per exam. *`POST /exams/:id/subjects { classIds | classSubjectIds }`; a subject without components gets one `written` part. Edits and removal stop once marks exist (`MARKS_EXIST`).*
- [x] `mark_sheets (exam_subject_id, section_id, status draft|submitted|verified|approved|published, submitted/verified/approved/reopened by and at, reopen_reason)`, unique per exam subject and section. *Plus `first_submitted_at`, `published_at`.*
- [x] `marks (mark_sheet_id, enrollment_id, component_id, value numeric(6,2) nullable, absent, exempt)`, unique `(mark_sheet_id, enrollment_id, component_id)`.
- [x] `result_definitions (academic_year_id, class_id, name, items [{exam_id, weight}])`; single-exam results use an implicit definition. *The implicit one is a row with `exam_id` set, made when the exam opens.*
- [x] `results (result_definition_id, enrollment_id, total, gpa, grade, position_section, position_class, failed_count, computed_at, published_at)` and `result_subjects (result_id, class_subject_id, marks, grade, point, passed)`. *Plus section, percentage, GPA without the 4th, grace, remarks, report card file; subjects keep their component marks.*

### 9.3 Workflow

- [x] `GET/PUT /mark-sheets/:id/marks` for the grid; the response includes engine-computed grades. *The roster is who sits the subject: compulsory subjects for everyone (in their group), optional/4th/elective for those who chose them. `MARK_OUT_OF_RANGE`, `NOT_IN_ROSTER`; `Idempotency-Key` accepted.*
- [x] Marks Excel import through the import framework (type `marks`). *`GET /imports/templates/marks?markSheetId=` is prefilled with the sheet's students and entered marks; cells take a mark, `AB` or `EX`. `imports.mark_sheet_id`; importers can now prefill templates and add access checks.*
- [x] Transitions:
  - [x] submit (`results:enter`, subject-teacher scope) *(`MARKS_INCOMPLETE` until every cell is entered; others' subjects 403 `NOT_SUBJECT_TEACHER`)*
  - [x] verify (`results:verify`, only when `verifyStep` is on) *(`VERIFY_STEP_OFF`; with it on, approve needs it: `NOT_VERIFIED`)*
  - [x] approve (`results:approve`); approved sheets are read-only *(also `POST /mark-sheets/approve { markSheetIds }` for a whole class; edits 409 `MARK_SHEET_LOCKED`)*
  - [x] publish (`results:publish`, per result definition and class)
  - [x] `POST /mark-sheets/:id/reopen { reason }` (`results:reopen`) back to draft
- [x] Every value change after first submission writes an audit row with old and new values. *`marks.changed` per save; reopen is `mark_sheet.reopened` with the reason.*
- [x] Tabulation job runs when all sheets of a definition are approved, and again after reopen and re-approval; publish is blocked until results are current. *Queued after the approving transaction commits; "current" = every sheet approved and tabulated after the last approval (`RESULTS_NOT_CURRENT`). `POST /result-definitions/:id/tabulate` runs it by hand. A re-tabulation unpublishes until published again. Combined definitions: `POST /result-definitions`.*
- [x] Publishing makes results visible on the portal and notifies guardians (M7 notifications). *The `results.published` event becomes a notification per child (M7).*
- *Promotion (M3) now takes outcomes from the class's published session result (combined if published, else the latest exam): failed students are detained and merit order is the class position. Rollback is refused once marks exist on the new enrollments. The student 360 view lists published results.*

### 9.4 Report cards and sheets

- [x] Two fixed layouts (Bangla and English variants), with options from settings: logo, letterhead, signatures, remarks, attendance summary, co-curricular grades. *One layout with Bangla and English labels; `results.reportCard` sets language, position, attendance, remarks and signature lines. Logo and co-curricular grades are not printed yet (no co-curricular data until P1).*
- [x] `PUT /results/:id/remarks` for the class teacher. *(`results:remarks`, own sections)*
- [x] Bulk generation per section on the `pdf` queue: one PDF per student (stored, signed URL) plus a merged section PDF. *`POST /result-definitions/:id/report-cards { sectionId, language }` (plan module `report_cards`); `GET /results/:id/report-card`.*
- [x] Merit list, tabulation sheet, failed list and subject-wise analysis as Excel and PDF. *JSON at `GET /result-definitions/:id/{results,merit-list,failed,analysis}`; files via `POST …/exports { type, format }`.*

### Done when

- [x] Every grading regression suite passes 100%.
- [x] A mark sheet goes draft → published, with and without the verify step (e2e).
- [x] Approved marks can't be edited; reopen is audited with old and new values (e2e).
- [x] 500 report cards render in under 2 minutes on the performance seed. *91–97 s on 4 cores (`npm run perf:seed`). It is tight; see M8.*

---

## 10. M6: Fees

**Scope:** PRD 6.10 with counter collection (online payments and reconciliation are 1b).

*Implemented 2026-10-24. Migration `1792390000000-Fees` ran (up, down, up) on the migrated M5 schema, and `db:generate` finds no drift. Unit suites (the `[fee-regression]` suite included) and `test/fees.e2e-spec.ts` pass against Postgres 18 with RLS on. Money is `bigint` minor units (poisha) in the database and the API. Everything is behind the `fees` plan module.*

### 10.1 Setup

- [x] `fee_heads (name, name_bn, frequency monthly|quarterly|yearly|one_time, is_active)`. *`POST /onboarding/templates/fee-heads/apply` adds the default heads (idempotent); the checklist's fee step is live.*
- [x] `fee_structures (academic_year_id, class_id, subject_group_id nullable, shift_id nullable, effective_from, effective_to)` and `fee_structure_items (fee_structure_id, fee_head_id, amount, due_day, months int[] nullable)`. *Per head, the most specific structure in effect wins (group and shift, then either, then neither). Without `months`: monthly bills every month of the session, quarterly every third month from its start, yearly and one-time in its first month.*
- [x] `discount_types (name, kind percent|fixed, value, applies_to_head_ids, code sibling|merit|staff_child|freedom_fighter|custom)`. *Percent `value` is basis points (1000 = 10%), fixed is minor units per fee line; discounts add on the full amount (no compounding), capped at it, rounded down.*
- [x] `student_discounts (student_id, discount_type_id, value_override, from_period, to_period, status pending|approved|rejected, requested_by, decided_by)`; only approved discounts apply (`fees:approve_waiver`). *They apply to invoices generated afterwards; existing bills change through adjustments.*
- [x] `late_fine_rules (fee_head_id nullable, kind fixed|per_day, amount, grace_days, max_amount)`. *`grace_days` null = `fees.graceDays`.*

### 10.2 Invoices

- [x] `invoices (number, student_id, enrollment_id, period, issue_date, due_date, status open|partially_paid|paid|cancelled, total, discount_total, fine_total, net_total, allocated_total, bank_reference)`. *Plus `kind` (generated|adhoc), `adjusted_total`, `refunded_total`, reminder count and cancellation fields. The bank reference is a sequence with a Luhn check digit. One generated invoice per enrollment and period.*
- [x] `invoice_lines (invoice_id, fee_head_id, period, description, amount, discount, fine, net, allocated)`, unique `(org_id, student_id, fee_head_id, period)`. *Fines are their own lines (`kind` fine, one per rule and invoice) instead of a `fine` column; lines also carry the discount breakdown (`discounts` jsonb), `adjusted` and `refunded`. Outstanding = net − adjusted − allocated + refunded.*
- [x] Monthly generation: scheduled per org on the billing day, plus `POST /invoices/generate { period, classIds? }` (job with progress), applying structures and approved discounts. *`FeeScheduler` (hourly) bills the current month once the billing day has come (one automatic `billing_runs` row per period). Generation is idempotent: re-running bills only what is new. Due date: the items' `due_day`, else `fees.dueDay` (new setting, default 10).*
- [x] Ad-hoc invoices (fines, events): `POST /invoices`. *Cancelling an invoice needs no live allocations (`INVOICE_HAS_PAYMENTS`).*
- [x] Daily late-fine job adds fine lines once per rule and invoice. *Per-day fines grow to today's amount, up to the cap, while the fees are unpaid.*
- [x] Cached totals updated only inside the allocation transaction; a nightly job recomputes them from allocations and alerts on drift. *`InvoiceTotalsService.refresh` runs in every transaction that changes lines; `FeeIntegrityService` runs at 02:00 school time (and `POST /fees/integrity-check`), logs drift as an error and corrects it.*

### 10.3 Collection, allocation, receipts

- [x] `payments (number, student_id nullable, payer_guardian_id nullable, channel cash|cheque|card|bank_slip, amount, reference, received_by, received_at, status completed|reversed, idempotency_key)`. *No payment number: the receipt number is the one people see. Idempotency is the `Idempotency-Key` header (`@Idempotent`), not a column. Plus `received_on` (school day) for the collector report.*
- [x] `payment_allocations (payment_id, invoice_line_id, amount)`. *Plus `invoice_id` and `reversed_at`.*
- [x] `POST /payments { amount, allocations? }` (`fees:collect`):
  - [x] Locks target lines with `SELECT … FOR UPDATE`. *In id order, so concurrent collections can't deadlock.*
  - [x] Allocates oldest-due first by default, or as given.
  - [x] Rejects over-allocation of the payment or of a line. *`ALLOCATION_EXCEEDS_LINE`, `ALLOCATION_EXCEEDS_PAYMENT`, `PAYMENT_NOT_ALLOCATED`; a payment above what is due is refused (`PAYMENT_EXCEEDS_DUE`), so there is no unallocated credit.*
  - [x] Can span several invoices and several children of one guardian. *`guardianId` instead of `studentId`.*
- [x] `receipts (number, payment_id, issued_at, issued_by, status valid|cancelled, cancel_reason, cancelled_by)`; number from `NumberingService` in the payment transaction (gap-free).
- [x] Receipt cancellation (`fees:cancel_receipt`) needs a reason and creates `payment_reversals`, which releases the allocations; the original stays visible. *Refused once part of the payment was refunded (`PAYMENT_REFUNDED`).*
- [x] Receipt PDF in thermal 80 mm and A4; in-app/email confirmation to the guardian. *PDFs: `POST /receipts/:id/pdf { paper }`; the `payment.received` event becomes the family's confirmation (M7).*
- [x] `adjustments (type refund|waiver|correction, invoice_line_id, amount, reason, status pending|approved|rejected, requested_by, decided_by)`; only approved adjustments change balances. *A refund lowers both what the line owes and what was collected (its balance stays) and writes a ledger expense; a correction is signed.*

### 10.4 Dues and reports

- [x] Due list by class and section with aging buckets (0–30, 31–60, 61–90, 90+ days). *`GET /fees/dues` (plus `current`, not yet due); class teachers see their sections.*
- [x] Email/in-app due reminders on a configurable schedule (SMS **(1b)**). *`fees.reminderDays` (default 3 and 15 days after the due date): one `fees.due_reminder` event per invoice and offset, delivered by M7's dispatcher.*
- [x] `blockResultsOnDues` setting hides published results on the portal until dues are cleared. *`FeeReportService.hasDues`, applied by the portal (M7).*
- [x] Reports: collection vs. demand, head-wise collection, discount report, defaulters, daily collection per collector. *`/fees/reports/*`; finance totals need `fees:read` school-wide.*
- [x] **Fee regression suite** (PRD 11.5): discounts, fines, generation, allocation, plus property-based tests of "billed − discounts − collected = outstanding" and "line outstanding = net − allocations" over random payment sequences. *`domain/fee-math.spec.ts`, tagged `[fee-regression]`: seeded random histories of billing, payments, reversals, waivers and refunds (adjustments and refunds included in the identities).*

### 10.5 Expenses and ledger

- [x] `expense_categories` and `expenses (voucher_no, category_id, amount, paid_from cash|bank, date, note, attachment_file_ids)`. *Voucher numbers from the new `numbering.voucher` pattern; vouchers are voided with a reason, never edited.*
- [x] Single-entry `ledger_entries (date, direction income|expense, account cash|bank, amount, source_type, source_id)` written by payments, reversals, refunds and expenses. *Cash payments go to cash, cheques/cards/bank slips to bank.*
- [x] Cash book and bank book reports. *`GET /ledger/book?account&from&to` with opening, running and closing balances.*

### Done when

- [x] Receipts are gap-free under concurrent collection (e2e).
- [x] Cancellation needs a reason and permission, and the cancelled receipt stays visible.
- [x] Each collector's daily report reconciles to their receipts.
- [x] The outstanding invariants hold, and completed payments can't be edited or deleted. *Checked after every e2e step against the collection-vs-demand report and the student statements; there are no edit or delete routes for payments.*
- [x] The fee regression suite passes 100%.

---

## 11. M7: Notices, notifications, portal, dashboards

**Scope:** PRD 6.13 Phase 1a, 6.14 web portal, 6.22 Phase 1a set.

*Implemented 2026-10-24. Migration `1792400000000-NoticesAndNotifications` ran (up, down, up) on the migrated M6 schema, and `db:generate` finds no drift. Unit suites and `test/portal-communication.e2e-spec.ts` pass against Postgres 18 with RLS on.*

### 11.1 Notices

- [x] `notices (title, body, attachment file ids, audience jsonb {type all|role|class|section|group|users, ids}, publish_at, expires_at, pinned, is_public, created_by)` and `notice_reads (notice_id, user_id, read_at)`. *Audience types also `staff`, `guardians`, `students`; `group` is a subject group. Plus `notified_at`. Teachers (assigned scope) post only to their sections (`AUDIENCE_OUT_OF_SCOPE`) and edit only their own.*
- [x] `GET /notices/feed` resolves the audience for the viewer (roles, own or children's sections, staff assignments). *`AudienceService.viewer`; `GET /notices/:id/reads` gives the audience size and readers; `/portal/notices` is the same feed. Publishing (now, or when a scheduled notice comes due) notifies the audience once.*
- [x] Public notices on the school home page: `GET /public/organizations/:slug/home`. *With name, branding and contact; read as the school through `TenantJobRunner`.*

### 11.2 Notifications

- [x] `NotificationService.notify({ recipients, templateKey, vars, channels })` writes in-app rows and enqueues email; SMS and push plug into the same call **(1b)**. *Channels come from `notifications.events` in settings; the language from `locale.language`.*
- [x] `notifications (user_id, type, title, body, link, read_at)`; `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`. *Plus `GET /notifications/unread-count`.*
- [x] `notification_templates (key, channel, locale, subject, body)` per org overriding code defaults (absent, fee due, payment received, result published, notice published), in Bangla and English. *`GET/PUT /notification-templates`, `DELETE` resets to the default; `{variable}` placeholders.*
- [x] `delivery_logs (channel, recipient, template_key, status queued|sent|failed, provider_message_id, error, created_at)`; `GET /communication-log`. *In-app messages are logged too.*
- [x] Queue retries with backoff. *The `notifications` queue job retries 3 times; the last failure marks the log `failed` with the error.*
- *Automated notifications: `CommunicationScheduler` (every minute) turns `results.published`, `payment.received` and `fees.due_reminder` events into notifications for each student's family, once per event. `attendance.submitted` stays pending for the 1b absentee alerts.*

### 11.3 Portal API (`/portal/*`)

- [x] `PortalAccessService.linkedEnrollments(userId)`: guardian links via `guardians.user_id` → `student_guardians`, or the student's own `students.user_id`. Every portal query filters by it. *`children()` / `child(id)` (404 for anyone else).*
- [x] `GET /portal/children`: this school's children, plus children at other schools (from the user's other memberships) with their host. *Other schools at `GET /portal/schools`.*
- [x] `POST /portal/handoff { orgId }`: handoff code for another school where the user has an active membership. *Returns `redirectUrl` to that host's `/auth/handoff`.*
- [x] `GET /portal/children/:id/dashboard`: today's attendance, upcoming exams, dues, latest notices.
- [x] Attendance history. *`GET /portal/children/:id/attendance?month=`.*
- [x] Results and report-card download (signed URL; respects the dues block). *`fees.blockResultsOnDues` hides results while an overdue invoice is unpaid (`blocked: true`, report card 403 `RESULTS_HELD_FOR_DUES`).*
- [x] Invoices, payment history and receipt PDFs. *`/portal/children/:id/fees`, `/portal/payments`, `POST /portal/receipts/:id/pdf` (job).*
- [x] Notices.
- [x] `POST /portal/children/:id/leave`. *Plus `GET` for the child's requests.*
- [x] IDOR e2e suite: a guardian can't reach another family's student on any portal or staff endpoint. *Tagged `[tenant-isolation]`.*

### 11.4 Dashboards and reports

- [x] `GET /dashboards/admin`: enrollment, attendance today, collection today and month-to-date, dues, staff count, upcoming events. *Upcoming: holidays and exams in the next 30 days (events arrive with 6.19).*
- [x] `GET /dashboards/teacher`: today's sections, pending attendance and mark sheets.
- [x] `GET /dashboards/accountant`: collection, dues. *Plus expenses month-to-date and recent payments.*
- [x] Redis cache for 60 seconds per org. *`CacheStore` (`~/shared/cache`): Redis alongside BullMQ, memory with the inline queue; the teacher dashboard is cached per user.*
- [x] Large exports through `report_exports` jobs and signed URLs. *`POST /reports/exports { report, params }` for fee dues and defaulters and attendance defaulters and late-comers (Excel), audited; results and attendance PDFs/sheets already export through their own jobs.*

### Done when

- [x] A guardian with two children sees only them, and is notified when results are published (e2e).
- [x] A guardian with children at two schools can switch between them through a handoff (e2e).
- [x] Dashboards load in under 2 seconds on the 5,000-student performance seed. *Under 0.5 s cold (`npm run perf:seed`).*
- [x] The communication log shows every email sent, with its status.

---

## 12. M8: Settings completion and pilot hardening

**Scope:** the rest of PRD 6.24 Phase 1a, and the "Pilot hardening" row of PRD 12.2.

- [x] **Data export:** `POST /settings/export` (owner/admin, audited) job writes one CSV per tenant table through the tenant connection, plus a manifest, into a zip in storage, then emails a signed link. *`modules/data-export/`: the tables are exactly those under RLS (`orgScopedTables`), working tables (`jobs`, `domain_events`, `idempotency_keys`, `user_sessions`) are skipped and hash/token/secret/password columns left out (both listed in `manifest.json`), soft-deleted rows included, plus `members.csv` with roles. The link goes to `/app/settings/export`, which lists the latest five (`GET /settings/export`); a second start while one is being made answers with the first. CSVs start with a BOM so Excel reads Bangla. Non-admins get 403 `SCHOOL_ADMIN_ONLY`.*
- [x] **Localization:** every mail, notification and PDF template in Bangla and English; Bangla numerals and lakh-grouped BDT in PDFs; error codes documented for the frontend. *Account mails are bilingual (subject, body, button); notification templates already had both languages. `~/shared/locale/format` (`formatMoney`, `formatNumber`, `toBanglaDigits`, lakh grouping) is used by receipts, report cards (Bangla cards use Bangla digits; English ones follow `locale.numerals`), the attendance register and notification amounts. `doc/error-codes.md` is generated (`npm run docs:error-codes`) and a unit spec fails when it is out of date.*
- [x] **Security review** against PRD 11.4 (`test/security.e2e-spec.ts`; the full mapping is in `doc/release-checklist.md`):
  - [x] Cross-tenant and IDOR suites over students, invoices, documents and exports. *Students, documents, downloads, jobs and exports in the security spec; invoices and receipts in `fees.e2e-spec.ts`. Writing it found the export reading `oauth_states`, a platform table; fixed.*
  - [x] Platform tokens on school APIs and school tokens on platform APIs.
  - [x] Rate limits on login, signup, find-school, slug check and uploads. *`UPLOAD_THROTTLE` (20 a minute) on every upload handler, checked by `upload-throttle.spec.ts`.*
  - [x] Upload type and size checks.
  - [x] Helmet and secure headers reviewed. *`helmet()` moved into `configureApp` so tests see it too, plus `Cache-Control: no-store` on every API response.*
  - [x] `npm audit` clean of high/critical issues. *Puppeteer 25 (ESM-only, so Jest runs with `--experimental-vm-modules`), `multer` pinned to 2.5.0 via `overrides`; 4 moderate advisories remain in dev tooling. CI runs `npm audit --omit=dev --audit-level=high`.*
- [x] **Ops** (`doc/operations.md`):
  - [x] Error tracking (Sentry or similar). *`~/shared/observability/error-tracking`: on with `SENTRY_DSN`; 5xx responses and jobs failing their last attempt, tagged with ids only.*
  - [x] Metrics for queue depth and job failures. *`GET /api/metrics` (Prometheus text, `METRICS_TOKEN` bearer, 404 without it): queue jobs per state, tracked jobs and notification deliveries over 24 hours, process stats.*
  - [x] Health checks for Redis and S3.
  - [x] Postgres PITR backups documented, with a restore drill (RPO 15 minutes). *WAL archiving with `archive_timeout = 60`. A local drill on Postgres 18 (2026-10-24) restored to just before a mass delete; it is logged in `doc/operations.md`. The drill on the pilot environment is still to do.*
- [x] **Performance seed:** a script that creates a 5,000-student school with a year of attendance, one exam cycle and a month of fees. *`npm run perf:seed` (`scripts/perf-seed.ts`, own database `school_erp_perf`, RLS on, `--measure-only` re-measures).*
  - *What it seeds: 10 classes × 10 sections × 50 students, imported through the real importer; about 1M attendance records over 200 days (SQL); one exam with 35,000 marks, tabulated by the job; 5,000 invoices from the billing job, 40% of them paid.*
  - *Measured 2026-10-24 on a 4-core machine: admin dashboard 343–486 ms cold and about 10 ms warm, teacher and accountant dashboards under 110 ms, saving 50 attendance records 90–164 ms, 500 report cards 91–97 s.*
  - *Report cards are the tight target: each section renders its cards twice, once as single PDFs and once merged. Render once and split or merge with `pdf-lib` before running on a 2-core host.*
- [x] **Pilot onboarding:** platform admin creates the pilot schools, assigns plans, extends trials; sample data off. *The endpoints existed. The steps are in `doc/operations.md` §4; there is no sample-data mode.*

### Done when

- [x] Every PRD 11.5 release criterion has a passing suite or a documented check. *`doc/release-checklist.md`.*
- [ ] A restore from backup has been tested. *Locally, yes (`doc/operations.md` §3); the pilot environment drill is still to do.*
- [ ] 3–5 pilot schools are created and onboarded. *An operator task, following `doc/operations.md` §4.*

---

## 13. M9: Pilot readiness

**Scope:** everything between "Phase 1a is built" and "3–5 pilot schools use it every day" (PRD 12.2, 12.3): deployment, the backend gaps found in the 2026-10-24 review, checks only a school can do, and security and operations. The frontend is being rebuilt from scratch and is planned separately; it is not tracked here.

### 13.1 Deployment and CI

- [ ] Push and run CI on GitHub; then mark the three jobs as required status checks in `main`'s branch protection.
- [ ] Production `Dockerfile` for the backend:
  - multi-stage, `npm ci --omit=dev`, `node dist/main`, non-root user;
  - a system Chromium (`PDF_CHROME_PATH`) with the Bengali fonts, so PDFs render with Chrome's sandbox on.
- [ ] Separate worker process. Today every BullMQ queue runs inside the API process. Add a worker entry point (or `QUEUE_ROLE=api|worker`) so PDF and import jobs can't slow requests, and scale the two apart.
- [ ] Deploy pipeline:
  - `npm run db:migrate:prod` before the new version takes traffic;
  - the app role created out of band (LOGIN NOSUPERUSER NOBYPASSRLS);
  - secrets: `FIELD_ENCRYPTION_KEY`, JWT, S3, `SENTRY_DSN`, `METRICS_TOKEN`;
  - health-checked rollout (`doc/operations.md` §5).
- [ ] Storage smoke e2e against a RustFS service container in CI: put, sign, get and delete. Every spec today uses `MemoryStorage`.
- [ ] Staging environment with the performance seed, used for the restore drill and the release-candidate e2e run.

### 13.2 Backend gaps from the review

- [x] Report-card rendering. Each card now renders once, and the section PDF joins those pages with `pdf-lib` (`~/shared/pdf/pdf-merge`), which halves the Chrome work. The section's attendance comes from one query (`AttendanceReportService.enrollmentSummaries`) instead of one per student. *Re-measuring on the production instance size is in 13.4.*
- [x] Bulk credential slips. `POST /sections/:sectionId/credential-slips { audience: guardians|students|all, includeEmailAccounts? }` runs a `pdf` job (one attempt, since a retry would void the printed passwords) and makes one A4 PDF of cut-out slips: login, temporary password and sign-in link, in Bangla and English. *`modules/credential-slips/`.*
  - *A guardian of siblings gets one slip naming them all.*
  - *Accounts whose owner chose a password are skipped, and so are accounts with an email unless asked. The job result lists who was skipped and why.*
  - *Needs `guardians:update` or `students:update` for the audience, within the section's scope.*
  - *`InviteService.issueSlips` is the batch form of `issueSlip`: audited, and older slips stop working.*
- [x] Admin dashboard: students per class are counted with a `GROUP BY` (`EnrollmentService.countActiveByClass`) instead of loading every enrollment.
- [x] Paging reuse. `findPage(repo, options, pagination)` lives in `~/common/dto/paginated.dto`; `BaseTenantRepository.findPage` and `PlatformAuditService.findFiltered` both use it.
- [x] PRD 6.24 leftovers:
  - *Public home page settings: `profile.homePage` (`enabled`, `about`/`aboutBn`, `showContact`, `showAddress`, `showNotices`, `noticeLimit`), applied by `GET /public/organizations/:slug/home`. With the page off it returns only the name, logo, colors and `enabled: false`; the address moved out of `contact` into its own field.*
  - *Signatures: the exam controller joins the principal (`profile.examControllerName`, `POST /settings/files/signature/:role`; `GET /settings` signs both URLs). `results.reportCard.signatureSigners` says, by position, whose signature image prints above each report-card line (default: the principal above "Head teacher"). Certificates print the principal's signature.*
  - *The class teacher has no uploaded signature: it differs per section and is signed by hand.*
- [x] `.http` samples for the Phase 1a flows: `attendance.http`, `exams.http`, `fees.http`, `portal.http`, `credential-slips.http` (plus the existing auth, organization, role, settings, audit and membership files). *The Definition of Done rule stays for new modules.*

### 13.3 Checks by school staff

- [ ] The monthly attendance register PDF compared with a school's paper register (M4).
- [ ] Curriculum templates (NCTB, Cambridge, Alia madrasa) and grading templates reviewed by someone who runs a school (M1 5.4, M5).
- [ ] Bangla copy in mail, notification and PDF templates proofread by a native speaker.

### 13.4 Security and operations

- [ ] External penetration test, with findings resolved (PRD 12.3).
- [ ] Restore drill and migration rehearsal on staging with production-sized data (`doc/operations.md` §3).
- [ ] Alerts wired to on-call: Sentry rules, Prometheus alerts and the WAL-archive lag alert (`doc/operations.md` §1–2).
- [ ] Re-run `npm run perf:seed` on the production instance size.

### Done when

- [ ] CI is green on GitHub and required on `main`, and a tagged release deploys to staging and production through the pipeline.
- [ ] Report cards meet the 2-minute target on the production instance size.
- [ ] The pen test has no open critical or high findings.
- [ ] 3–5 pilot schools run daily attendance, one exam cycle and one month of fees (PRD 12.3 starts with these; 10 schools by the end of 1b).

---

## 14. Definition of done (every module)

A per-module checklist for reviews, not a tracker, so it has no boxes.

- Entities extend `OrgScopedEntity` (tenant data) with per-org unique keys; the migration enables RLS, creates the policy and grants the app role.
- Every endpoint has `@RequirePermissions` with catalog keys, and system-role seeds are updated.
- Section or subject data is filtered through `AccessScope`; query builders filter by `orgId`.
- Audited actions call `AuditService.record` inside the transaction.
- DTOs validate every input; list endpoints paginate with `findPage`.
- Swagger decorators (`@ApiBearerAuth('tenant-jwt')`, `@ApiHeader({ name: 'x-tenant-id' })`) and response messages are in place.
- Unit specs cover the service rules; e2e specs cover the PRD acceptance criteria plus a cross-tenant case.
- The module is imported in `app.module.ts`, and `app.module.spec.ts` passes.
- A `.http` sample file sits next to the controller.
- This plan is ticked and updated to match what was built.

---

## 15. Phase 1b outline

Tracked here so Phase 1a leaves room for it. Each becomes a full milestone when 1b planning starts.

- [ ] **Online payments:** `payment_intents`, SSLCommerz and bKash adapters behind a `PaymentGateway` interface; success only from a verified webhook or server-side status check; idempotent on the provider transaction id; reconciliation status and a mismatch screen; bank statement import.
- [ ] **SMS:** `SmsProvider` interface with a BD provider and failover; `sms_wallets` and `sms_ledger` with balance checks and an emergency-broadcast overdraw limit; masking sender IDs; absentee alerts on `attendance.submitted` (once per student per day); SMS OTP for signup, activation, passwordless login and phone "Find your school".
- [ ] **Push:** Web Push subscriptions per session as a `NotificationService` channel.
- [ ] **Offline attendance sync:** the idempotent `PUT` with `client_request_id` and device timestamps; overwrites write a `sync_overwrite` correction.
- [ ] **Subscription billing:** platform invoices from active-student counts, proration, gateway payment, past-due → suspended job, read-only enforcement for suspended schools (fee payment still allowed).
- [ ] **Platform roles and impersonation:** support/sales/finance roles; consent windows granted by a school admin; `impersonator_id` in `audit_logs`.
- [ ] **Staff attendance and leave:** staff registers on the attendance model; leave types with quotas and multi-level approval.
- [ ] **File virus scanning** for uploads.

### Deferred past Phase 1b

- **Sample data** (`POST /onboarding/sample-data`, removed by `sample_batch_id`), moved from M1. Phase 2, for sales demos. Until then the performance seed covers demos.
- **Timetable.** The `timetable` module is still in the code but dormant: only `admin` holds its keys, and it has no menu entry. The PRD puts the timetable builder in Phase 2. Either build on it then, or drop it with a migration when Phase 2 planning starts.
- **TOTP two-factor sign-in** (PRD 6.3). Not scheduled.

---

## 16. Open points to confirm during M0

- [x] **Existing data:** is there production or pilot data yet? If not, the M2 section refactor, the M3 promotion replacement and the M0 identity change can skip their data back-fill steps. *No: only dev and test data until the pilot. The migrations kept simple back-fills anyway.*
- [x] **Certificates and ID cards** (7.6) are P0 in PRD 6.6 but not in the PRD 12.2 timeline. Kept in M3 with fixed layouts; could move to 1b if the pilot doesn't need them. *Kept and built in M3 (`modules/certificates/`).*
- [x] **Expenses and ledger** (10.5) may slip to the start of Phase 1b. *Built in M6.*
- [x] **Request context library:** `nestjs-cls` (`RequestContext`), since `PlatformAuditService` and job handlers aren't request-scoped and pino's context isn't readable from app code.
