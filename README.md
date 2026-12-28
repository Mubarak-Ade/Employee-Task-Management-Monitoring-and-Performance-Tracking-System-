# Employee-Task-Management-Monitoring-and-Performance-Tracking-System-

## Documentation

- [Project Handover](./docs/HANDOVER.md) — current state, setup, architecture, API/RBAC notes, known WIP and next steps.
- [Engineering Planning Package](./docs/engineering-planning-package.md) — SRS, business rules, architecture, database design, RBAC, API, testing, deployment and roadmap (Engineering Blueprint v1.0, 17 December 2026).
- [PostgreSQL Database Blueprint](./docs/database-blueprint.md) — Database Design v1.0: entity relationship model, table definitions, enums, constraints, indexes and Drizzle ORM structure.
- [Phase 4 & 5 Implementation Plan and Specification](./docs/phase-4-5-implementation-plan.md) — detailed schema, API, permissions, workflows, migration and testing plan for task execution/time tracking and reporting/approvals.

## Workspace

npm workspaces monorepo with two packages:

- `backend/` — Node.js + Express 5 + TypeScript API (Drizzle ORM configured, module folders scaffolded).
- `frontend/` — React + TypeScript + Vite app with Tailwind CSS, React Router, TanStack Query, React Hook Form and Zod installed.

### Scripts

Run from the repository root:

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Start backend and frontend dev servers together |
| `npm run dev:backend` | Start the API only with nodemon (`http://localhost:4000`), restarting on backend source changes |
| `npm run dev:frontend` | Start the Vite app only (`http://localhost:5173`) |
| `npm run build` | Build backend and frontend |
| `npm run typecheck` | Type-check both packages |
| `npm test` | Run backend tests |
| `npm run db:migrate --workspace backend` | Apply database migrations |
| `npm run db:seed --workspace backend` | Seed the seven departments, initial super_admin and demo users/workflow data (see [Demo seed data](#demo-seed-data)) |

### Demo seed data

`npm run db:seed --workspace backend` runs in one transaction and is idempotent: rerunning it adds no duplicate records. It preserves the seed super_admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`) and creates or updates:

- The 7 baseline departments (Documentation `DOC`, Customs Clearance `CUS`, Operations `OPS`, Logistics `LOG`, Warehousing `WHS`, Accounts `ACC`, Customer Service `CS`) with descriptions. Seeded supervisors become the baseline departments' managers so daily-report review routing works out of the box. Extra departments are left untouched.
- 23 deterministic demo users at `@company.local`: 7 supervisors (`daniel.reyes@`, `ava.thompson@`, `marcus.bennett@`, `priya.nair@`, `elena.vasquez@`, `samuel.okafor@`, `hannah.kim@company.local`) and 16 staff (for example `liam.carter@company.local`, `ryan.foster@company.local`). Demo users share `SEED_DEMO_PASSWORD` when set, otherwise `SEED_ADMIN_PASSWORD` (minimum 8 characters).
- Demo workflow data across all departments: 20 tasks (active/completed/cancelled, all priorities and responsibility modes) with assignments in every lifecycle state (including a reassignment replacement), task history, time entries (timer/manual/open), pending/approved/rejected time adjustments, versioned task reports with reviews, reassignment requests, 13 daily reports with draft/submitted/approved/changes-requested/rejected states, previous-month performance evaluations for every demo staff member plus one `ownerIntervention` evaluation, and seeded notifications with read state.

Existing records are matched by stable keys (task title + creator, demo employee daily reports, employee/evaluator evaluation pairs, notification dedupe keys), so the seed is safe to rerun on a populated database.

## API response format

All JSON responses use the shared envelope helpers in `backend/src/shared/http/api-response.ts`.

Success:

```json
{
  "success": true,
  "data": {},
  "meta": { "requestId": "..." }
}
```

Paginated success (`data` is the item array):

```json
{
  "success": true,
  "data": [],
  "meta": {
    "requestId": "...",
    "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
  }
}
```

Error:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] },
  "meta": { "requestId": "..." }
}
```

`POST /api/v1/auth/logout` returns `204 No Content` with no body.

## Organizational endpoints

All organizational routes require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/departments` | `super_admin` (all), `supervisor` (own department) | Supports `page`, `limit`, `search` and `isActive`. Staff receives `403`. |
| `POST` | `/api/v1/departments` | `super_admin` | `name` and `code` must be unique; codes are normalized to uppercase. |
| `PATCH` | `/api/v1/departments/:id` | `super_admin` | Updates details, active state, or the department manager. |

Manager rules:

- A manager must be an active `supervisor` who belongs to that department.
- A supervisor can manage only one department.
- Assign `managerId` after the department and its supervisor exist.
- A department manager cannot be demoted, moved to another department, or deactivated until a replacement is assigned.

## Task endpoints

All task routes require `Authorization: Bearer <accessToken>`.

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/tasks` | scoped: `super_admin` all, `supervisor` managed, `staff` assigned | Pagination plus `status`, `priority` and `search` filters. |
| `POST` | `/api/v1/tasks` | `supervisor` only | Creates a task and its assignments atomically. Requires `tasks:create` and `tasks:assign`. `super_admin` receives `403`. |
| `GET` | `/api/v1/tasks/:id` | scoped creator, assignee, or `super_admin` | Returns the task with assignments. |
| `GET` | `/api/v1/tasks/:id/history` | same view scope as `GET /tasks/:id` | Chronological task and assignment history entries with actor details. |
| `POST` | `/api/v1/tasks/:id/assignments` | creating `supervisor` | Adds one or more assignments to an active task (`{ assignments: [...] }`). |
| `PATCH` | `/api/v1/tasks/:id` | creating `supervisor` | Active tasks only. Deadline changes require `reason`, update `currentDeadline`, preserve `originalDeadline`, and record history. |
| `POST` | `/api/v1/tasks/:id/cancel` | creating `supervisor` or `super_admin` | Requires `{ reason }`; cancels active assignments with the parent task transactionally. |

Assignment endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `PATCH` | `/api/v1/assignments/:id` | creating `supervisor` | Updates `responsibilityTitle`, `responsibilityDescription` and/or `assignmentType` on an active assignment; optional `reason`. |
| `POST` | `/api/v1/assignments/:id/start` | assigned `staff` | `assigned` → `in_progress`; starts a server-side timer and sets `tasks.startedAt` on the task's first start. |
| `POST` | `/api/v1/assignments/:id/pause` | assigned `staff` | `in_progress` → `paused`; closes the assignment's open timer when present. |
| `POST` | `/api/v1/assignments/:id/resume` | assigned `staff` | `paused` → `in_progress`; starts a new server-side timer. |
| `PATCH` | `/api/v1/assignments/:id/progress` | assigned `staff` | Body: `{ progressPercent: 0..100, note? }`. Allowed while `in_progress`; records previous/new progress in task history. |
| `POST` | `/api/v1/assignments/:id/cancel` | creating `supervisor` or `super_admin` | Requires `{ reason }`; cancels only that assignment and closes any open timer. |
| `POST` | `/api/v1/assignments/:id/reassign` | creating `supervisor` or `super_admin` intervention | Body: `employeeId`, `reason`, optional responsibility details and type. Cancels the old assignment row, closes its open timer, creates a replacement row, and records history in one transaction. |

Time entry endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/assignments/:id/time-entries` | assigned employee, task-creating `supervisor`, or `super_admin` | Paginated (`page`, `limit`) entries newest first with computed `durationSeconds` (closed) / `elapsedSeconds` (open), assignment-wide `summary` in `data`, and pagination in `meta.pagination`. |
| `POST` | `/api/v1/assignments/:id/time-entries` | assigned `staff` only | Body: `{ startedAt, endedAt }` ISO-8601. Creates a closed `manual` entry; rejects future/invalid intervals (`400 TIME_ENTRY_INVALID_INTERVAL`) and overlaps across all of the employee's assignments (`409 TIME_ENTRY_OVERLAP`). Records `time_entry_added` history. |

Time adjustment endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/time-entries/:id/adjustments` | same scope as the time entry | Returns the chronological adjustment history including requester, reviewer, status, reason, decision note and previous/new intervals. |
| `POST` | `/api/v1/time-entries/:id/adjustments` | assigned `staff` (requires own closed entry); task-creating `supervisor` or `super_admin` for direct approval | Body: `{ newStartedAt, newEndedAt, reason }`. Staff requests create a `pending` adjustment (`409 TIME_ADJUSTMENT_EXISTS` if one is pending); manager/admin adjustments apply immediately as `approved`. Rejects open entries (`409 TIME_ENTRY_OPEN`), invalid/future intervals and overlaps. |
| `PATCH` | `/api/v1/time-adjustments/:id` | requester for withdrawal; task-creating `supervisor` or `super_admin` for approve/reject | Body: `{ status: "approved" \| "rejected" \| "withdrawn", decisionNote? }`. Pending only (`409 TIME_ADJUSTMENT_NOT_PENDING`). Approval revalidates overlap and stale entry state (`409 TIME_ADJUSTMENT_STALE`), then updates the time entry. |

Reassignment request endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/reassignment-requests` | scoped: `super_admin` all, `supervisor` managed tasks, `staff` own requests | Pagination plus `status` filter. |
| `POST` | `/api/v1/reassignment-requests` | assigned `staff` | Body: `{ assignmentId, reason }`. One pending request per assignment. |
| `PATCH` | `/api/v1/reassignment-requests/:id` | responsible `supervisor`, `super_admin` oversight; requester for withdrawal | Body: `{ status: "approved" \| "rejected" \| "withdrawn", decisionNote? }`. Approval does **not** automatically reassign; the manager must call the reassign endpoint. |

Task report and review endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `POST` | `/api/v1/assignments/:id/reports` | assigned `staff` (`task_reports:submit`) | Assignment must be `in_progress`. Creates an immutable, versioned report; accepts `{ workPerformed, challenges?, accomplishments?, remarks?, attachmentIds? }`. Auto-closes open timers and records `task_report_submitted` history. Returns `409 REPORT_PENDING_REVIEW` while the latest report is unreviewed. |
| `GET` | `/api/v1/assignments/:id/reports` | assigned employee, task creator, or `super_admin` | All report versions oldest-first with reviews and attachment metadata. |
| `POST` | `/api/v1/task-reports/:id/reviews` | task-creating `supervisor` or `super_admin` oversight | Body: `{ decision: "approved" \| "rejected" \| "changes_requested", feedback? }`. Only the latest version can be reviewed once; feedback is required for rejection/change requests. Approval completes the assignment at 100% and auto-completes the parent task once all non-cancelled assignments are complete. |
| `GET` | `/api/v1/task-reports/:id/reviews` | same scope as task report viewing | Review history. |

Daily report and review endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `POST` | `/api/v1/daily-reports` | `staff` for self (`daily_reports:submit`) | Body: `{ reportDate: "YYYY-MM-DD", accomplishments?, challenges?, outstandingActivities?, remarks?, entries?, attachmentIds? }`. Creates the draft or opens a new draft revision after rejection/changes requested; copies previous content/entries unless overridden. |
| `PATCH` | `/api/v1/daily-reports/:id` | owning `staff` | Updates the active draft's content, entries and/or `attachmentIds` (replaces the draft's linked attachment set). At least one field is required. |
| `POST` | `/api/v1/daily-reports/:id/submit` | owning `staff` | Submits the active draft; requires non-empty `accomplishments`. |
| `GET` | `/api/v1/daily-reports` | `staff` own; department manager (`daily_reports:review_department`) employees in managed department; `super_admin` all | Pagination plus `reportDateFrom`, `reportDateTo`, `employeeId`, `status` filters. Non-manager supervisors see no department reports. Staff filtering another employee returns `403`. |
| `GET` | `/api/v1/daily-reports/:id` | same scope as list | Logical report with all versions ascending, entries, reviews, attachment metadata and derived version `reviewState` (`draft`, `pending`, or decision). |
| `POST` | `/api/v1/daily-reports/:id/reviews` | designated department manager (`departments.manager_id`) or `super_admin` oversight | Body: `{ decision: "approved" \| "rejected" \| "changes_requested", feedback? }`. Only the latest submitted version can be reviewed once; feedback required unless approved. |
| `GET` | `/api/v1/daily-reports/:id/reviews` | same scope as daily report viewing | Review history across versions. |

Attachment endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `POST` | `/api/v1/attachments` | `staff` (`attachments:upload`) | Multipart field `file` (max 10 MB by default). Detects type from bytes using the allow-list; returns metadata only (`id`, `fileName`, `mimeType`, `fileSize`, `uploadedBy`, `createdAt`). `super_admin` and supervisors receive `403`. |
| `GET` | `/api/v1/attachments/:id` | `attachments:view` plus report scope, or uploader for unlinked attachments | Returns metadata; never exposes `storageKey`. |
| `GET` | `/api/v1/attachments/:id/download` | same as metadata | Local storage streams the file with `Content-Type`, `Content-Length`, `Content-Disposition`, `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Non-local storage returns `{ url, expiresInSeconds }` in the JSON envelope after the same scope check. |
| `DELETE` | `/api/v1/attachments/:id` | uploader with `attachments:upload` | Deletes only unlinked attachments; linked evidence returns `409 ATTACHMENT_ALREADY_LINKED`. Returns `204`. |

Notification endpoints:

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/notifications` | any authenticated role (`notifications:manage_own`) | Returns only the caller's notifications newest first. Query: `page`, `limit` (max 100), `status=all\|unread\|read`, optional `type`. Response `data` contains `notifications` and `unreadCount`; pagination is in `meta.pagination`. |
| `PATCH` | `/api/v1/notifications/:id/read` | any authenticated role (`notifications:manage_own`) | Idempotently marks an owned notification read. Foreign or missing notifications return `404 NOTIFICATION_NOT_FOUND`; invalid ids return `400 VALIDATION_ERROR`. |

Notification and email delivery rules:

- `notifications:manage_own` is granted to `super_admin`, `supervisor` and `staff`. Scope is always derived from the authenticated user, so no client-supplied user id is accepted.
- Notifications are written in the same database transaction as the business event. Each notification also queues a pending `email_deliveries` row for the recipient snapshot; deduplicated notifications skip both rows.
- Event coverage: task assignment/reassignment/cancellation/deadline change, task report submission/review, daily report submission/review, reassignment request submission/decision, time adjustment request/decision/direct approval, and deadline reminders.
- Task report submission and reassignment/time adjustment requests notify the active task creator; active `super_admin`s are the fallback when the creator is the actor or inactive. Daily report submissions notify the designated department manager, falling back to active `super_admin`s when no active manager exists.
- Deadline reminders run periodically: one upcoming reminder `DEADLINE_REMINDER_HOURS_BEFORE` before `currentDeadline` and one overdue reminder. Only active tasks and assignments in `assigned`, `in_progress` or `paused` are considered. Dedupe keys include the assignment id, deadline ISO timestamp and reminder kind, so deadline changes generate a fresh reminder while reruns do not duplicate.
- Email delivery worker: `MAIL_DRIVER=log` (default) logs messages; `MAIL_DRIVER=smtp` uses `nodemailer` with the configured SMTP settings. Pending deliveries are claimed with `FOR UPDATE SKIP LOCKED`, attempts increment, and failures retry with exponential backoff starting at 60 seconds capped at 3600 seconds. At `EMAIL_MAX_ATTEMPTS` (default 5) the delivery becomes terminally `failed`. Provider failures never remove or roll back in-app notifications.
- Workers start from `server.ts` outside `NODE_ENV=test`, respect `EMAIL_WORKER_ENABLED` / `DEADLINE_REMINDER_ENABLED`, and stop during graceful shutdown. Tests call the processors directly with injected fake providers.
- Notification migration: `backend/drizzle/0008_worried_mister_sinister.sql` adds the `email_status` enum, `notifications` and `email_deliveries` tables, FKs, indexes and checks (dev DB has migrations `0000`–`0008`).

Reporting and attachment rules:

- Task report attachments: uploader (assigned employee), task creator, or `super_admin` oversight can view/download. Daily report attachments: employee owner, designated department manager, or `super_admin` oversight. Unlinked attachments are visible only to their uploader.
- Task report versions are immutable. Latest-version review only; one review per report version; feedback required unless approved. Rejections/change requests keep the assignment in progress for correction.
- While the latest task report is unreviewed, start/pause/resume, progress updates, manual time entries, reassignment and new report submissions return `409 REPORT_PENDING_REVIEW`; cancellation remains allowed.
- Daily report dates must be valid calendar dates not in the future in `APP_TIMEZONE` (default UTC). Duplicate logical report per employee/date is rejected; one open draft per report.
- Daily entries must reference the employee's own non-cancelled assignments (`400 INVALID_DAILY_REPORT_ASSIGNMENT`); duplicate entries in a payload fail validation (`400 VALIDATION_ERROR`).
- Daily report review/view is restricted to the designated department manager and `super_admin` oversight; daily approvals are independent of task report/assignment/task status.
- Attachment upload validation: non-empty file within `UPLOAD_MAX_BYTES`, detected MIME type must be in `UPLOAD_ALLOWED_MIME_TYPES` (default PDF, JPEG, PNG, DOCX, XLSX). Rejections: `400 ATTACHMENT_FILE_REQUIRED`, `400 VALIDATION_ERROR` (empty/wrong field), `400 ATTACHMENT_UNSUPPORTED_TYPE`, `413 ATTACHMENT_TOO_LARGE`.
- Attachment linking: `attachmentIds` must be unique, exist, be owned by the uploading employee and be unlinked. Errors: `404 ATTACHMENT_NOT_FOUND`, `403 ATTACHMENT_NOT_OWNED`, `409 ATTACHMENT_ALREADY_LINKED`. Updating a daily draft with an attachment list detaches removed files without deleting them; the employee can then delete those unlinked files. Linked evidence is immutable.
- Storage keys are random (`attachments/<uuid>`) and are never returned in API metadata/responses.
- Phase 5 error codes: `TASK_REPORT_NOT_FOUND`, `TASK_REPORT_NOT_CURRENT`, `TASK_REPORT_ALREADY_REVIEWED`, `REPORT_FEEDBACK_REQUIRED`, `REPORT_NOT_SUBMITTED`, `REPORT_PENDING_REVIEW`, `DAILY_REPORT_NOT_FOUND`, `DAILY_REPORT_DRAFT_EXISTS`, `DAILY_REPORT_NOT_DRAFT`, `DAILY_REPORT_ALREADY_APPROVED`, `DAILY_REPORT_FUTURE_DATE`, `INVALID_DAILY_REPORT_ASSIGNMENT`, `ATTACHMENT_NOT_FOUND`, `ATTACHMENT_NOT_OWNED`, `ATTACHMENT_ALREADY_LINKED`, `ATTACHMENT_UNSUPPORTED_TYPE`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENT_FILE_REQUIRED`.
- Reporting migration: `backend/drizzle/0007_odd_nemesis.sql` adds report/review/attachment tables and enums (applied via `npm run db:migrate --workspace backend`; dev DB has migrations `0000`–`0007`).

Task rules:

- `responsibilityMode` is `shared`, `individual` or `mixed`; `assignment` entries have `assignmentType` `shared` or `individual` (required for `mixed`, derived otherwise).
- Assignees must be active, non-deleted `staff` users. Supervisors may assign across departments (`tasks:assign_cross_department`); `super_admin` does not receive routine `tasks:assign`.
- Duplicate assignees return `400 DUPLICATE_ASSIGNEE`; invalid employees return `400 INVALID_ASSIGNEE`; incompatible assignment types return `400 INVALID_ASSIGNMENT`.
- A database partial unique index prevents duplicate active assignments of the same employee to the same task. Reassignment preserves the old assignment row as `cancelled`.
- Assignment responses include `progressPercent` (`0`–`100`, default `0`). Execution endpoints (`start`, `pause`, `resume`, `progress`) require `assignments:execute` and only the assigned employee may call them; `super_admin` does not receive execution permission.
- Timers use server timestamps and at most one open timer is allowed per employee across all assignments (`409 ACTIVE_TIMER_EXISTS`); invalid lifecycle transitions return `409 INVALID_ASSIGNMENT_TRANSITION`.
- Assignment cancellation, reassignment and task cancellation automatically close open timers for affected assignments; historical entries remain attached to the old assignment after reassignment.
- Manual time entries are closed intervals ending no later than server time, must not overlap any existing entry (including open timers) for the same employee across assignments, and are recorded in task history.
- Time adjustments only apply to closed entries. Staff request pending adjustments on their own entries (one pending per entry); the task-creating supervisor or `super_admin` may directly apply an approved adjustment or approve/reject a pending one. Withdrawal is limited to the original requester.
- Adjustment creation and approval validate the new interval, reject future intervals, and serialize/revalidate overlaps across all of the employee's entries. Approval checks that the entry still matches the captured previous interval and otherwise returns `409 TIME_ADJUSTMENT_STALE`. Rejected or withdrawn requests leave the time entry unchanged; full previous/new timestamps are preserved in adjustment rows and task history.
- Task history records creation, assignment, update, deadline extension, cancellation, reassignment, reassignment request decisions, assignment lifecycle/progress updates, manual time entries and time adjustment request/decision actions.
- Task-specific error codes: `TASK_NOT_FOUND`, `TASK_NOT_ACTIVE`, `ASSIGNMENT_NOT_FOUND`, `ASSIGNMENT_NOT_ACTIVE`, `INVALID_ASSIGNEE`, `DUPLICATE_ASSIGNEE`, `INVALID_ASSIGNMENT`, `INVALID_ASSIGNMENT_TRANSITION`, `ACTIVE_TIMER_EXISTS`, `TIME_ENTRY_NOT_FOUND`, `TIME_ENTRY_INVALID_INTERVAL`, `TIME_ENTRY_OVERLAP`, `TIME_ENTRY_OPEN`, `TIME_ADJUSTMENT_NOT_FOUND`, `TIME_ADJUSTMENT_NOT_PENDING`, `TIME_ADJUSTMENT_EXISTS`, `TIME_ADJUSTMENT_STALE`, `REASSIGNMENT_REQUEST_NOT_FOUND`, `REASSIGNMENT_REQUEST_EXISTS`, `REASSIGNMENT_REQUEST_NOT_PENDING`.

Analytics and performance evaluation endpoints (Phase 7):

| Method | Endpoint | Access | Notes |
| ------ | -------- | ------ | ----- |
| `GET` | `/api/v1/analytics/overview` | `performance:view_all` (company), `performance:view_team` (own department), `performance:view_self` (own records) | Returns `{ scope, period, metrics }`. Optional inclusive period query `from`/`to` (`YYYY-MM-DD`); supply both or omit both. |
| `GET` | `/api/v1/analytics/tasks` | same analytics view scope | Returns `{ scope, period, metrics, byPriority, byAssignmentStatus }`. Priority rows always cover `low`, `medium`, `high`, `critical`; status rows cover `assigned`, `in_progress`, `paused`, `submitted`, `completed`. |
| `GET` | `/api/v1/analytics/employees/:id` | target must satisfy `performance:view_all`/`view_team`/`view_self` scope | Returns `{ employee, department, period, metrics }`. Missing/deleted user returns `404 USER_NOT_FOUND`. |
| `GET` | `/api/v1/analytics/departments/:id` | `performance:view_all` for any department; `performance:view_team` for own department only | Query adds `page` (default 1) and `limit` (default 20, max 100). Returns `{ department, period, metrics, employees }` with pagination in `meta.pagination`. |
| `GET` | `/api/v1/performance-evaluations` | any performance view permission | Requires `employeeId`; supports `page` and `limit`. Returns `data: { evaluations }` with pagination in `meta.pagination`, newest period first. |
| `GET` | `/api/v1/performance-evaluations/:id` | same scope as the evaluated employee | Returns one evaluation. Missing evaluation returns `404 EVALUATION_NOT_FOUND`. |
| `POST` | `/api/v1/performance-evaluations` | `performance:evaluate_team` or `performance:evaluate_all` | Body: `employeeId`, `periodStart`, `periodEnd`, four integer ratings 1–5 (`workQuality`, `reliability`, `communication`, `initiative`) and optional `comments` (max 4000). Allowed targets must be active (`409 EMPLOYEE_INACTIVE`), never self, and must satisfy the evaluate policy (`403`). Duplicate employee/evaluator/period returns `409 EVALUATION_EXISTS`. Returns `201`. |
| `PATCH` | `/api/v1/performance-evaluations/:id` | original evaluator with a current evaluate permission | Updates ratings/comments and/or dates (period dates must be supplied together). Only the evaluator who created the record may edit. |
| `DELETE` | `/api/v1/performance-evaluations/:id` | original evaluator with a current evaluate permission | Returns `204`. |

Analytics and performance rules:

- Period boundaries are inclusive calendar dates in `APP_TIMEZONE`. Omitting both `from` and `to` resolves to the last 30 calendar days ending today in `APP_TIMEZONE`. Invalid dates, partial pairs, or `from > to` return `400 VALIDATION_ERROR`.
- Metrics are calculated live in SQL from operational tables; there are no snapshots or materialized views. Evaluation ratings never alter objective metrics and are not combined into a composite score.
- Scope precedence is `performance:view_all` → `performance:view_team` → `performance:view_self`. A supervisor without a department receives department scope with empty metrics.
- `performance:evaluate_team` allows supervisors to evaluate active `staff` in their own department (not themselves). `performance:evaluate_all` allows `super_admin` to evaluate any active employee except themselves; these records set `ownerIntervention = true`. View/evaluate permissions are held by `performance:view_*` and `performance:evaluate_*` respectively.
- Assignment metrics exclude cancelled assignments and cover the cohort assigned in the selected period: `tasksAssigned`, `tasksCompleted`, `tasksInProgress`, `completionRate` (4-decimal ratio or `null`), and `tasksOverdue` (completed after deadline or still open past `currentDeadline`). `taskReportsSubmitted` counts task report versions submitted in period; `reviews` (`approved`, `rejected`, `changesRequested`, `total`) and `approvalRate` cover task-report decisions only, not daily reports.
- `timeLoggedSeconds` sums tracked-time overlap clipped to the period (open timers cap at now); `averageCompletedDurationSeconds` divides closed time on completed cohort assignments by completed assignments, or `null` when none completed.
- Phase 7 error codes include `VALIDATION_ERROR`, `FORBIDDEN`, `USER_NOT_FOUND`, `DEPARTMENT_NOT_FOUND`, `EVALUATION_NOT_FOUND`, `EVALUATION_EXISTS`, and `EMPLOYEE_INACTIVE`.
- Phase 7 migration: `backend/drizzle/0009_perpetual_paibok.sql` adds the `performance_evaluations` table, constraints, unique index, and analytics-supporting indexes on assignments, task reports, report reviews and time entries (apply via `npm run db:migrate --workspace backend`).

## Account invitation, activation and password reset

Employee accounts are invited by default: `POST /api/v1/users` without a `password` creates an active employee with no password, issues a single-use invitation token, queues an activation email and returns the created employee plus a one-time top-level `activationUrl`. Supplying `password` keeps the legacy direct-password creation path.

Public auth endpoints (no Bearer token):

| Method | Endpoint | Notes |
| ------ | -------- | ----- |
| `GET` | `/api/v1/auth/activation/:token` | Validates an invitation token and returns `firstName`, `lastName`, `email` and `expiresAt`. |
| `POST` | `/api/v1/auth/activation` | Body: `{ token, password }` (minimum 8 characters). Sets the password, consumes the invitation, revokes other pending tokens, signs the user in and sets the refresh cookie. |
| `POST` | `/api/v1/auth/forgot-password` | Body: `{ email }`. Always returns `202` with a generic message. Active accounts receive a reset link; pending accounts receive a fresh invitation. Unknown or inactive accounts receive nothing. |
| `GET` | `/api/v1/auth/password-reset/:token` | Validates a reset token and returns the same account summary shape as activation. |
| `POST` | `/api/v1/auth/password-reset` | Body: `{ token, password }`. Sets the password, consumes the token, revokes other pending tokens and all sessions, then returns `204`. |

Administrative lifecycle endpoints (employee manage permissions; department scope enforced):

| Method | Endpoint | Notes |
| ------ | -------- | ----- |
| `POST` | `/api/v1/users/:id/invitation` | Revokes any active invitation and issues a new one. Returns `{ activationUrl, expiresAt }`. Already-activated accounts return `409 ACCOUNT_ALREADY_ACTIVATED`. |
| `DELETE` | `/api/v1/users/:id/invitation` | Revokes the active invitation. Returns `204`; no active invitation returns `404 INVITATION_NOT_FOUND`. |
| `POST` | `/api/v1/users/:id/password-reset` | Issues a reset link for an activated account. Returns `{ resetUrl, expiresAt }`. Pending accounts return `409 ACCOUNT_NOT_ACTIVATED`. |

Account lifecycle rules:

- Tokens are 32-byte base64url values; only SHA-256 hashes are stored in `account_tokens`. Tokens are single-use and revocable, and issuing a new token of the same type revokes the previous active one.
- Invitations expire after `INVITATION_TTL_HOURS` (default 168 = 7 days); password resets expire after `PASSWORD_RESET_TTL_MINUTES` (default 60 minutes).
- Self-service `forgot-password` requests are rate-limited per account and token type (60-second cooldown) and do not reveal whether an account exists.
- Deactivating an employee or setting a password through `PATCH /api/v1/users/:id` revokes pending account tokens. Deactivation also revokes active sessions.
- Employee responses include `hasPassword`, `invitationPending` and `invitationExpiresAt` so the UI can show account status and lifecycle actions.
- Account lifecycle emails are queued through the existing `email_deliveries` outbox using stored `subject`/`message` snapshots (the `notification_id` is null for these deliveries).
- Error codes: `ACCOUNT_TOKEN_INVALID` (400), `ACCOUNT_TOKEN_EXPIRED` (400), `ACCOUNT_INACTIVE` (403), `ACCOUNT_ALREADY_ACTIVATED` (409), `ACCOUNT_NOT_ACTIVATED` (409), `INVITATION_NOT_FOUND` (404).
- Account lifecycle migration: `backend/drizzle/0010_old_night_thrasher.sql` adds the `account_token_type` enum, the nullable `users.password_hash`, the `account_tokens` table and the nullable `email_deliveries.notification_id` plus delivery `subject`/`message` snapshots.

## Neon Postgres

The repository is linked to a Neon project with `neon.ts` and `.neon` (gitignored). `neon deploy` applies the branch policy and pulls the branch variables into `.env.local` at the repository root (or `.env` if that file exists):

- `DATABASE_URL` is the pooled Neon connection used by the API (`pg` + Drizzle `node-postgres`).
- `DATABASE_URL_UNPOOLED` is the direct Neon connection used by Drizzle migrations.
- `NEON_BRANCH` and `NEON_BRANCH_ID` identify the linked branch.

The backend loads environment files from the repository root first (`.env.local`, `.env`), then `backend/.env.local` and `backend/.env`; existing `process.env` values always win, so Render and Vercel deployment variables override local files. Run migrations and the seed script with `DATABASE_URL`/`DATABASE_URL_UNPOOLED` available:

```bash
npm run db:migrate --workspace backend
npm run db:seed --workspace backend
```

## Render backend + Vercel frontend deployment

The repository deploys the backend and frontend separately:

- **Backend (Render):** `render.yaml` defines the `etms-backend` Node web service. It builds from the repository root with `npm ci --include=dev && npm run build --workspace backend` (dev dependencies are required because Render runs with `NODE_ENV=production`), starts with `npm run start --workspace backend`, binds to `0.0.0.0:$PORT`, and uses `GET /health` as its Render HTTP health check.
- **Frontend (Vercel):** `vercel.json` builds the Vite SPA with `npm run build --workspace frontend` and publishes `frontend/dist`, falling back unknown paths to `index.html`. Browser requests call the Render API directly using the build-time `VITE_API_BASE_URL`.

Blueprint deployment steps:

1. Commit and push `render.yaml` and the deployment changes to the default branch (`main`). Render reads `render.yaml` from the GitHub repository.
2. Open the Render Blueprint deeplink for this repository:
   `https://dashboard.render.com/blueprint/new?repo=https://github.com/Mubarak-Ade/Employee-Task-Management-Monitoring-and-Performance-Tracking-System-`
3. Apply the Blueprint and fill in the `sync: false` secrets on Render: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. The Blueprint generates `JWT_ACCESS_SECRET` and sets the production defaults for `CORS_ORIGINS`, `REFRESH_TOKEN_COOKIE_SAMESITE=none` and `APP_PUBLIC_URL`.
4. If Render assigns a hostname other than `etms-backend.onrender.com`, update `CORS_ORIGINS` on Render and `VITE_API_BASE_URL` on Vercel to match.
5. Set Vercel `VITE_API_BASE_URL=https://etms-backend.onrender.com/api/v1` for Production and Preview, then redeploy the frontend. Vite reads this at build time.

Render environment variables (Production):

- Required: `DATABASE_URL` (hosted PostgreSQL connection string) and `JWT_ACCESS_SECRET` (at least 32 characters; generated by the Blueprint).
- Cross-origin frontend settings: `CORS_ORIGINS` is the comma-separated allowlist of frontend origins allowed to make credentialed requests, `REFRESH_TOKEN_COOKIE_SAMESITE=none` is required when frontend and API are on different sites, and `APP_PUBLIC_URL` is the public frontend URL used in invitation and password-reset links. Wildcards are rejected; add any Vercel preview or custom frontend origins explicitly. Credentialed CORS allows `Accept`, `Authorization`, `Content-Type` and `X-Request-Id`, and exposes `Content-Disposition` and `X-Request-Id`.
- Attachments: `STORAGE_DRIVER=cloudinary` plus `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. Render filesystems are ephemeral, so `STORAGE_DRIVER=local` is only durable with an attached persistent disk. Cloudinary stores raw authenticated assets and returns short-lived signed `private_download_url` values; optional `CLOUDINARY_SIGNED_URL_TTL_SECONDS` defaults to `300`.
- Email (optional): `MAIL_DRIVER=smtp` and the `SMTP_*` / `MAIL_FROM` values from `backend/.env.example`. The Blueprint defaults to `MAIL_DRIVER=log`.
- Workers: `EMAIL_WORKER_ENABLED=true` and `DEADLINE_REMINDER_ENABLED=true` run inside the Render service. Free Render web services spin down when idle; use a paid compute plan if workers must run continuously or if you need zero-downtime deploys and pre-deploy commands.
- Custom domains: update `CORS_ORIGINS` and `APP_PUBLIC_URL` on Render and the Vercel `VITE_API_BASE_URL` if the frontend domain or Render backend hostname changes.

Vercel environment variables (Production and Preview):

- Required: `VITE_API_BASE_URL` set to the Render API URL including `/api/v1`, for example `https://etms-backend.onrender.com/api/v1`. Rebuild after changing it.
- Do not store backend secrets such as `DATABASE_URL`, `JWT_ACCESS_SECRET`, Cloudinary credentials or SMTP credentials on Vercel; they belong on Render.

Before deploying against a fresh database, run the migrations with the production `DATABASE_URL`, for example `DATABASE_URL=... npm run db:migrate --workspace backend`, then seed the initial admin if required with `DATABASE_URL=... npm run db:seed --workspace backend`. Verify the Render deployment with `GET /health`; it returns `{ "status": "ok", "database": "connected" }` when the API can reach PostgreSQL.

## Authentication cookies

- `POST /api/v1/auth/login` and `POST /api/v1/auth/refresh` return the access token and user in the JSON envelope; the refresh token is never included in a JSON response.
- The refresh token is stored in an `HttpOnly` cookie (`refresh_token`) with `Path=/api/v1/auth`, `Max-Age` equal to `REFRESH_TOKEN_TTL_SECONDS` and `SameSite` controlled by `REFRESH_TOKEN_COOKIE_SAMESITE` (`lax` default; `none` for cross-site separate deployments). It is marked `Secure` when `NODE_ENV=production` or when `SameSite=None` is selected.
- `POST /api/v1/auth/refresh` reads the token only from the cookie, rotates the session and cookie, and clears the cookie on any invalid or missing token.
- `POST /api/v1/auth/logout` revokes the session and clears the cookie.
- Stateful clients (including cross-origin ones) must send credentials/cookies; the Axios client uses `withCredentials: true`. The Vite dev server proxies `/api` to the backend so local browser requests stay same-origin.

## Reporting and attachment configuration

Backend environment variables added for Phase 5 (see `backend/.env.example`):

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `APP_TIMEZONE` | `UTC` | IANA timezone used to determine "today" for daily report date validation. |
| `STORAGE_DRIVER` | `local` | `local` or `cloudinary`. The local driver streams files from `UPLOAD_DIR`; `cloudinary` stores raw authenticated assets and returns short-lived signed download URLs. |
| `UPLOAD_DIR` | `.uploads` | Local private upload directory (gitignored). Use a persistent absolute path in production. Tests use `.uploads-test`. |
| `UPLOAD_MAX_BYTES` | `10485760` | Maximum upload size in bytes (10 MB default). |
| `UPLOAD_ALLOWED_MIME_TYPES` | PDF, JPEG, PNG, DOCX, XLSX MIME list | Comma-separated allow-list matched against bytes detected by `file-type`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | empty | Required when `STORAGE_DRIVER=cloudinary`; env validation fails if any is missing. |
| `CLOUDINARY_SIGNED_URL_TTL_SECONDS` | `300` | Lifetime for signed download URLs when using Cloudinary storage. |

Phase 5 backend dependencies added: `multer` (memory-storage multipart parsing) and `file-type` (content detection from bytes).

## Notification and email configuration

Backend environment variables added for Phase 6 (see `backend/.env.example`):

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `MAIL_DRIVER` | `log` | `log` or `smtp`. The log driver records a structured message and provider reference without sending email. |
| `MAIL_FROM` | `no-reply@etms.local` | Sender address used by the SMTP driver. |
| `SMTP_HOST` | empty | Required when `MAIL_DRIVER=smtp`. |
| `SMTP_PORT` | `587` | SMTP port. |
| `SMTP_SECURE` | `false` | Enables implicit TLS for SMTP. |
| `SMTP_USER`, `SMTP_PASSWORD` | empty | Optional SMTP credentials; both must be set or both left empty. |
| `EMAIL_WORKER_ENABLED` | `true` | Starts the email delivery worker outside tests. |
| `EMAIL_WORKER_INTERVAL_SECONDS` | `30` | Email worker polling interval. |
| `EMAIL_MAX_ATTEMPTS` | `5` | Attempts before a delivery becomes terminally `failed`. |
| `EMAIL_CLAIM_LEASE_SECONDS` | `300` | Lease applied to claimed deliveries so concurrent workers skip them. |
| `DEADLINE_REMINDER_ENABLED` | `true` | Starts the deadline reminder worker outside tests. |
| `DEADLINE_REMINDER_INTERVAL_SECONDS` | `300` | Deadline reminder scan interval. |
| `DEADLINE_REMINDER_HOURS_BEFORE` | `24` | Lead time for the upcoming deadline reminder. |

Phase 6 backend dependencies added: `nodemailer` and dev dependency `@types/nodemailer`.

## Account lifecycle configuration

Backend environment variables added for invitations and password resets (see `backend/.env.example`):

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `APP_PUBLIC_URL` | `http://localhost:5173` | Public frontend origin used to build activation and password-reset links. |
| `INVITATION_TTL_HOURS` | `168` | Invitation link lifetime in hours (7 days). |
| `PASSWORD_RESET_TTL_MINUTES` | `60` | Password reset link lifetime in minutes. |
