import { and, eq, sql } from "drizzle-orm";
import { hashPassword } from "../modules/auth/auth.password.js";
import { closeDatabase, db } from "./index.js";
import type {
  AssignmentStatus,
  AssignmentType,
  ResponsibilityMode,
  ReviewDecision,
  TaskPriority,
  TaskStatus,
  TimeEntrySource,
} from "./schema/enums.js";
import {
  dailyReportEntries,
  dailyReports,
  dailyReportVersions,
  departments,
  notifications,
  performanceEvaluations,
  reassignmentRequests,
  reportReviews,
  taskAssignments,
  taskHistory,
  taskReports,
  tasks,
  timeAdjustments,
  timeEntries,
  users,
} from "./schema/index.js";
import {
  assignmentSnapshot,
  taskReportSnapshot,
  taskSnapshot,
  toIso,
} from "../modules/tasks/task-snapshots.js";
import {
  timeAdjustmentSnapshot,
  timeEntrySnapshot,
} from "../modules/time-tracking/time-snapshots.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type UserRow = typeof users.$inferSelect;
type DepartmentRow = typeof departments.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;
type AssignmentRow = typeof taskAssignments.$inferSelect;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DEMO_PASSWORD_MIN_LENGTH = 8;

const INITIAL_DEPARTMENTS = [
  {
    name: "Documentation",
    code: "DOC",
    description:
      "Maintains shipment documentation, customs paperwork, and compliance records.",
    supervisorKey: "supervisor:doc",
  },
  {
    name: "Customs Clearance",
    code: "CUS",
    description:
      "Handles customs filings, broker coordination, and regulatory releases.",
    supervisorKey: "supervisor:cus",
  },
  {
    name: "Operations",
    code: "OPS",
    description:
      "Coordinates day-to-day freight operations and shipment scheduling.",
    supervisorKey: "supervisor:ops",
  },
  {
    name: "Logistics",
    code: "LOG",
    description:
      "Plans transport, carrier bookings, and inland delivery coordination.",
    supervisorKey: "supervisor:log",
  },
  {
    name: "Warehousing",
    code: "WHS",
    description:
      "Manages warehouse receiving, storage, inventory, and dispatch.",
    supervisorKey: "supervisor:whs",
  },
  {
    name: "Accounts",
    code: "ACC",
    description:
      "Handles billing, invoicing, and financial reconciliation.",
    supervisorKey: "supervisor:acc",
  },
  {
    name: "Customer Service",
    code: "CS",
    description:
      "Supports customers with shipment updates, exceptions, and issue resolution.",
    supervisorKey: "supervisor:cs",
  },
] as const;

interface DemoUserDefinition {
  key: string;
  firstName: string;
  lastName: string;
  role: "supervisor" | "staff";
  departmentCode: string;
}

const DEMO_USERS: DemoUserDefinition[] = [
  { key: "supervisor:doc", firstName: "Daniel", lastName: "Reyes", role: "supervisor", departmentCode: "DOC" },
  { key: "supervisor:cus", firstName: "Ava", lastName: "Thompson", role: "supervisor", departmentCode: "CUS" },
  { key: "supervisor:ops", firstName: "Marcus", lastName: "Bennett", role: "supervisor", departmentCode: "OPS" },
  { key: "supervisor:log", firstName: "Priya", lastName: "Nair", role: "supervisor", departmentCode: "LOG" },
  { key: "supervisor:whs", firstName: "Elena", lastName: "Vasquez", role: "supervisor", departmentCode: "WHS" },
  { key: "supervisor:acc", firstName: "Samuel", lastName: "Okafor", role: "supervisor", departmentCode: "ACC" },
  { key: "supervisor:cs", firstName: "Hannah", lastName: "Kim", role: "supervisor", departmentCode: "CS" },

  { key: "staff:doc:1", firstName: "Liam", lastName: "Carter", role: "staff", departmentCode: "DOC" },
  { key: "staff:doc:2", firstName: "Mia", lastName: "Patel", role: "staff", departmentCode: "DOC" },
  { key: "staff:cus:1", firstName: "Ethan", lastName: "Brooks", role: "staff", departmentCode: "CUS" },
  { key: "staff:cus:2", firstName: "Sofia", lastName: "Alvarez", role: "staff", departmentCode: "CUS" },
  { key: "staff:cus:3", firstName: "Lucas", lastName: "Nguyen", role: "staff", departmentCode: "CUS" },
  { key: "staff:ops:1", firstName: "Grace", lastName: "Mensah", role: "staff", departmentCode: "OPS" },
  { key: "staff:ops:2", firstName: "Owen", lastName: "Clarke", role: "staff", departmentCode: "OPS" },
  { key: "staff:log:1", firstName: "Chloe", lastName: "Martin", role: "staff", departmentCode: "LOG" },
  { key: "staff:log:2", firstName: "Ryan", lastName: "Foster", role: "staff", departmentCode: "LOG" },
  { key: "staff:log:3", firstName: "Amara", lastName: "Diallo", role: "staff", departmentCode: "LOG" },
  { key: "staff:whs:1", firstName: "Mateo", lastName: "Silva", role: "staff", departmentCode: "WHS" },
  { key: "staff:whs:2", firstName: "Isla", lastName: "Morgan", role: "staff", departmentCode: "WHS" },
  { key: "staff:acc:1", firstName: "Natalie", lastName: "Zhou", role: "staff", departmentCode: "ACC" },
  { key: "staff:acc:2", firstName: "David", lastName: "Owusu", role: "staff", departmentCode: "ACC" },
  { key: "staff:cs:1", firstName: "Emma", lastName: "Wilson", role: "staff", departmentCode: "CS" },
  { key: "staff:cs:2", firstName: "Jacob", lastName: "Turner", role: "staff", departmentCode: "CS" },
];

function demoEmail(firstName: string, lastName: string): string {
  return `${firstName}.${lastName}@company.local`.toLowerCase();
}

function dayAt(now: Date, offsetDays: number, hour = 9, minute = 0): Date {
  const value = new Date(now);
  value.setUTCDate(value.getUTCDate() + offsetDays);
  value.setUTCHours(hour, minute, 0, 0);
  return value;
}

function hoursFrom(now: Date, hours: number): Date {
  return new Date(now.getTime() + hours * HOUR_MS);
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function previousCalendarMonth(now: Date): { start: string; end: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start: dateOnly(start), end: dateOnly(end) };
}

function decisionLabel(decision: ReviewDecision): string {
  return decision === "changes_requested" ? "changes requested" : decision;
}

function decisionTitle(resource: string, decision: ReviewDecision): string {
  return decision === "changes_requested"
    ? `${resource} changes requested`
    : `${resource} ${decision}`;
}

function withFeedback(message: string, feedback: string | null): string {
  return feedback ? `${message} Feedback: ${feedback}` : message;
}

interface BaseData {
  departmentByCode: Map<string, DepartmentRow>;
  userByKey: Map<string, UserRow>;
  admin: UserRow;
}

async function seedBase(
  tx: Tx,
  now: Date,
  adminEmail: string,
  adminPasswordHash: string,
  demoPasswordHash: string,
): Promise<BaseData> {
  const [existingAdmin] = await tx
    .select()
    .from(users)
    .where(eq(users.email, adminEmail))
    .limit(1);

  let admin = existingAdmin;
  if (!admin) {
    const [created] = await tx
      .insert(users)
      .values({
        firstName: process.env.SEED_ADMIN_FIRST_NAME?.trim() || "System",
        lastName: process.env.SEED_ADMIN_LAST_NAME?.trim() || "Administrator",
        email: adminEmail,
        passwordHash: adminPasswordHash,
        role: "super_admin",
        departmentId: null,
        isActive: true,
      })
      .returning();
    if (!created) {
      throw new Error("Failed to create initial super_admin");
    }
    admin = created;
  }

  const departmentByCode = new Map<string, DepartmentRow>();
  for (const definition of INITIAL_DEPARTMENTS) {
    let [row] = await tx
      .select()
      .from(departments)
      .where(eq(departments.code, definition.code))
      .limit(1);
    if (!row) {
      [row] = await tx
        .select()
        .from(departments)
        .where(eq(departments.name, definition.name))
        .limit(1);
    }
    if (!row) {
      [row] = await tx
        .insert(departments)
        .values({
          name: definition.name,
          code: definition.code,
          description: definition.description,
        })
        .returning();
    } else if ((row.description ?? "") !== definition.description) {
      [row] = await tx
        .update(departments)
        .set({ description: definition.description, updatedAt: now })
        .where(eq(departments.id, row.id))
        .returning();
    }
    if (!row) {
      throw new Error(`Failed to seed department ${definition.code}`);
    }
    departmentByCode.set(definition.code, row);
  }

  const userByKey = new Map<string, UserRow>();
  for (const definition of DEMO_USERS) {
    const email = demoEmail(definition.firstName, definition.lastName);
    const department = departmentByCode.get(definition.departmentCode);
    if (!department) {
      throw new Error(`Missing department ${definition.departmentCode}`);
    }
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing) {
      userByKey.set(definition.key, existing);
      continue;
    }
    const [created] = await tx
      .insert(users)
      .values({
        firstName: definition.firstName,
        lastName: definition.lastName,
        email,
        passwordHash: demoPasswordHash,
        role: definition.role,
        departmentId: department.id,
        isActive: true,
      })
      .returning();
    if (!created) {
      throw new Error(`Failed to seed demo user ${email}`);
    }
    userByKey.set(definition.key, created);
  }

  // Keep each baseline department's manager aligned with its demo supervisor so
  // daily-report review routing and department scoping stay consistent.
  for (const definition of INITIAL_DEPARTMENTS) {
    const department = departmentByCode.get(definition.code);
    const supervisor = userByKey.get(definition.supervisorKey);
    if (!department || !supervisor) {
      continue;
    }
    if (department.managerId !== supervisor.id) {
      const [updated] = await tx
        .update(departments)
        .set({ managerId: supervisor.id, updatedAt: now })
        .where(eq(departments.id, department.id))
        .returning();
      if (updated) {
        departmentByCode.set(definition.code, updated);
      }
    }
  }

  return { departmentByCode, userByKey, admin };
}

interface ReportReviewSeed {
  decision: ReviewDecision;
  reviewedAt: Date;
  feedback?: string | null;
  reviewerKey?: string;
}

interface ReportSeed {
  version: number;
  submittedAt: Date;
  workPerformed: string;
  challenges?: string | null;
  accomplishments?: string | null;
  remarks?: string | null;
  review?: ReportReviewSeed;
}

interface AdjustmentSeed {
  status: "pending" | "approved" | "rejected";
  reason: string;
  newStartedAt: Date;
  newEndedAt: Date;
  createdAt: Date;
  reviewedAt?: Date;
  decisionNote?: string | null;
}

interface EntrySeed {
  startedAt: Date;
  endedAt: Date | null;
  source: TimeEntrySource;
  createdAt?: Date;
  adjustment?: AdjustmentSeed;
}

interface ReassignmentSeed {
  requestedAt: Date;
  reason: string;
  status: "pending" | "rejected";
  reviewedAt?: Date;
  decisionNote?: string | null;
}

interface AssignmentSeed {
  employeeKey: string;
  assignmentType?: AssignmentType;
  responsibilityTitle?: string | null;
  responsibilityDescription?: string | null;
  status: AssignmentStatus;
  progressPercent: number;
  assignedAt: Date;
  startedAt?: Date | null;
  pausedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelReason?: string | null;
  /** Present when this cancelled row was replaced through a reassignment. */
  reassignedAwayAt?: Date | null;
  reassignedToEmployeeKey?: string | null;
  assignedViaReassignment?: boolean;
  entries?: EntrySeed[];
  openTimerStartedAt?: Date | null;
  reports?: ReportSeed[];
  reassignment?: ReassignmentSeed;
}

interface ReminderSeed {
  employeeKey: string;
  type: "deadline_reminder" | "deadline_overdue";
  createdAt: Date;
  dedupeSuffix: string;
}

interface TaskSeed {
  key: string;
  title: string;
  description: string;
  supervisorKey: string;
  priority: TaskPriority;
  status: TaskStatus;
  responsibilityMode: ResponsibilityMode;
  createdAt: Date;
  originalDeadline: Date;
  currentDeadline: Date;
  deadlineExtendedAt?: Date | null;
  cancelledAt?: Date | null;
  cancellationReason?: string | null;
  clientReference?: string | null;
  shipmentReference?: string | null;
  containerNumber?: string | null;
  warehouseReference?: string | null;
  assignments: AssignmentSeed[];
  reminders?: ReminderSeed[];
}

function defineTasks(now: Date): TaskSeed[] {
  const day = (offset: number, hour = 9, minute = 0) =>
    dayAt(now, offset, hour, minute);
  const hFrom = (hours: number) => hoursFrom(now, hours);
  const hAgo = (hours: number) => hoursFrom(now, -hours);

  return [
    {
      key: "doc-bol-audit",
      title: "Audit bills of lading for Q4 export shipments",
      description:
        "Verify consignee, notify party, port, and container details against the commercial invoice pack before vessel cut-off.",
      supervisorKey: "supervisor:doc",
      priority: "high",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-18, 9),
      originalDeadline: day(4, 17),
      currentDeadline: day(4, 17),
      shipmentReference: "EXP-Q4-1182",
      assignments: [
        {
          employeeKey: "staff:doc:1",
          responsibilityTitle: "Bills of lading audit",
          responsibilityDescription:
            "Check export bills of lading and raise corrections with carriers.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-18, 9),
          startedAt: day(-17, 9),
          entries: [
            {
              startedAt: day(-16, 8),
              endedAt: day(-16, 11),
              source: "timer",
              adjustment: {
                status: "approved",
                reason: "Carrier portal correction took longer than expected.",
                newStartedAt: day(-16, 8),
                newEndedAt: day(-16, 11, 30),
                createdAt: day(-15, 9),
                reviewedAt: day(-15, 9, 30),
                decisionNote: "Approved extra time for carrier correction.",
              },
            },
            {
              startedAt: day(-15, 9),
              endedAt: day(-15, 12, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-13, 15),
              workPerformed:
                "Audited 42 export bills of lading, corrected three consignee mismatches, and filed carrier amendments.",
              challenges: "Two carrier portals rejected late amendment submissions.",
              accomplishments: "All 42 files now match the commercial invoice pack.",
              remarks: "Amendments confirmed by operations.",
              review: {
                decision: "approved",
                reviewedAt: day(-6, 9, 30),
                feedback: "Thorough audit and clear amendment trail.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:doc:2",
          responsibilityTitle: "Exception follow-up",
          responsibilityDescription:
            "Follow up outstanding bills of lading exceptions with carriers.",
          status: "in_progress",
          progressPercent: 65,
          assignedAt: day(-18, 9),
          startedAt: day(-17, 10),
          entries: [
            {
              startedAt: day(-16, 13),
              endedAt: day(-16, 15),
              source: "timer",
            },
          ],
          openTimerStartedAt: hAgo(2),
        },
      ],
    },
    {
      key: "doc-customs-dossier",
      title: "Compile customs dossier for container MSKU7742130",
      description:
        "Assemble invoice, packing list, certificate of origin, and declaration drafts for the customs broker.",
      supervisorKey: "supervisor:doc",
      priority: "critical",
      status: "active",
      responsibilityMode: "individual",
      createdAt: day(-9, 9),
      originalDeadline: hFrom(6),
      currentDeadline: hFrom(6),
      containerNumber: "MSKU7742130",
      assignments: [
        {
          employeeKey: "staff:doc:1",
          responsibilityTitle: "Dossier preparation",
          status: "in_progress",
          progressPercent: 80,
          assignedAt: day(-9, 9),
          startedAt: day(-8, 10),
          entries: [
            {
              startedAt: day(-8, 13),
              endedAt: day(-8, 15),
              source: "timer",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-1, 15),
              workPerformed:
                "Compiled invoice, packing list, and certificate of origin; uploaded the draft declaration for broker review.",
              challenges: "Awaiting final gross weight confirmation from the warehouse team.",
              accomplishments: "Dossier is complete except for weight sign-off.",
              remarks: "Submitted for supervisor review before broker cut-off.",
            },
          ],
        },
      ],
      reminders: [
        {
          employeeKey: "staff:doc:1",
          type: "deadline_reminder",
          createdAt: hAgo(0.5),
          dedupeSuffix: "upcoming",
        },
      ],
    },
    {
      key: "doc-archive-sop",
      title: "Update document archive SOP for 2027",
      description:
        "Revise the document retention and filing procedure to reflect the new digital archive structure.",
      supervisorKey: "supervisor:doc",
      priority: "low",
      status: "active",
      responsibilityMode: "individual",
      createdAt: day(-12, 9),
      originalDeadline: day(12, 17),
      currentDeadline: day(12, 17),
      assignments: [
        {
          employeeKey: "staff:doc:2",
          responsibilityTitle: "SOP revision",
          status: "assigned",
          progressPercent: 0,
          assignedAt: day(-12, 9),
        },
      ],
    },
    {
      key: "cus-entry-filing",
      title: "File entry summary for shipment SHP-20481",
      description:
        "Prepare and lodge the customs entry summary, duty calculation, and supporting declarations.",
      supervisorKey: "supervisor:cus",
      priority: "high",
      status: "completed",
      responsibilityMode: "shared",
      createdAt: day(-22, 9),
      originalDeadline: day(-8, 17),
      currentDeadline: day(-8, 17),
      shipmentReference: "SHP-20481",
      assignments: [
        {
          employeeKey: "staff:cus:2",
          responsibilityTitle: "Entry classification",
          responsibilityDescription:
            "Classify line items and prepare the entry summary.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-22, 9),
          startedAt: day(-21, 9),
          entries: [
            {
              startedAt: day(-20, 9),
              endedAt: day(-20, 11, 30),
              source: "timer",
              adjustment: {
                status: "approved",
                reason: "Additional tariff classification checks required.",
                newStartedAt: day(-20, 9),
                newEndedAt: day(-20, 12),
                createdAt: day(-19, 9),
                reviewedAt: day(-19, 9, 30),
                decisionNote: "Approved overtime for classification correction.",
              },
            },
            {
              startedAt: day(-18, 10),
              endedAt: day(-18, 11, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-13, 14),
              workPerformed:
                "Prepared entry summary and duty worksheet for 18 line items.",
              challenges: "Two tariff codes required additional verification.",
              review: {
                decision: "changes_requested",
                reviewedAt: day(-12, 9),
                feedback: "Add the disputed duty variance calculation.",
              },
            },
            {
              version: 2,
              submittedAt: day(-11, 14),
              workPerformed:
                "Updated the duty worksheet with tariff references and attached the variance calculation.",
              challenges: "None outstanding.",
              accomplishments: "Entry summary package ready for filing.",
              review: {
                decision: "approved",
                reviewedAt: day(-9, 10),
                feedback: "Variance analysis is complete and accurate.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:cus:1",
          responsibilityTitle: "Supporting declarations",
          responsibilityDescription:
            "Validate certificates and supporting declarations.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-22, 9),
          startedAt: day(-20, 9),
          entries: [
            {
              startedAt: day(-18, 13),
              endedAt: day(-18, 16),
              source: "manual",
              adjustment: {
                status: "rejected",
                reason: "Requested additional hour for declaration review.",
                newStartedAt: day(-18, 13),
                newEndedAt: day(-18, 17),
                createdAt: day(-17, 10),
                reviewedAt: day(-16, 9),
                decisionNote:
                  "Entry already covered by the scheduled shift; no overtime approved.",
              },
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-11, 10),
              workPerformed:
                "Validated certificates of origin and supporting declarations for the entry package.",
              accomplishments: "All supporting documents matched the invoice lines.",
              review: {
                decision: "approved",
                reviewedAt: day(-9, 11),
                feedback: "Supporting documents are in order.",
              },
            },
          ],
        },
      ],
    },
    {
      key: "cus-broker-review",
      title: "Review broker fee schedule and dispute overcharges",
      description:
        "Compare broker invoices against the agreed fee schedule and lodge disputes for unsupported charges.",
      supervisorKey: "supervisor:cus",
      priority: "medium",
      status: "active",
      responsibilityMode: "mixed",
      createdAt: day(-14, 9),
      originalDeadline: day(7, 17),
      currentDeadline: day(7, 17),
      clientReference: "ACC-114",
      assignments: [
        {
          employeeKey: "staff:cus:2",
          assignmentType: "individual",
          responsibilityTitle: "Fee schedule review lead",
          responsibilityDescription:
            "Own the broker fee comparison and dispute pack.",
          status: "in_progress",
          progressPercent: 70,
          assignedAt: day(-14, 9),
          startedAt: day(-13, 9),
          entries: [
            {
              startedAt: day(-12, 9),
              endedAt: day(-12, 11),
              source: "timer",
              adjustment: {
                status: "pending",
                reason: "Additional carrier fee reconciliation needed.",
                newStartedAt: day(-12, 9),
                newEndedAt: day(-12, 11, 30),
                createdAt: day(-11, 9),
              },
            },
            {
              startedAt: day(-11, 14),
              endedAt: day(-11, 16),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-5, 15),
              workPerformed:
                "Reviewed 60 broker invoice lines and drafted disputes for 11 unsupported fees.",
              challenges: "Carrier accessorial charges need confirmation from the broker.",
              accomplishments: "Identified overcharges totaling 1,840 USD.",
              remarks: "Awaiting broker supporting breakdown.",
              review: {
                decision: "changes_requested",
                reviewedAt: day(-4, 9, 30),
                feedback: "Provide a breakdown of disputed fees by carrier.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:cus:3",
          assignmentType: "shared",
          responsibilityTitle: "Overcharge data validation",
          responsibilityDescription:
            "Validate disputed invoice lines against rate cards.",
          status: "paused",
          progressPercent: 40,
          assignedAt: day(-14, 9),
          startedAt: day(-12, 13),
          pausedAt: day(-10, 15),
          entries: [
            {
              startedAt: day(-10, 13),
              endedAt: day(-10, 15),
              source: "timer",
            },
          ],
          reassignment: {
            requestedAt: day(-5, 11),
            reason:
              "Temporary reassignment requested due to competing customs audit deadlines.",
            status: "pending",
          },
        },
      ],
    },
    {
      key: "cus-export-license",
      title: "Renew export licence for restricted cargo",
      description:
        "Prepare the licence renewal application for restricted cargo shipments under the new permit cycle.",
      supervisorKey: "supervisor:cus",
      priority: "critical",
      status: "cancelled",
      responsibilityMode: "individual",
      createdAt: day(-11, 9),
      originalDeadline: day(-1, 17),
      currentDeadline: day(-1, 17),
      cancelledAt: day(-6, 11),
      cancellationReason: "Client cancelled shipment before licence submission.",
      assignments: [
        {
          employeeKey: "staff:cus:1",
          responsibilityTitle: "Licence application",
          status: "cancelled",
          progressPercent: 0,
          assignedAt: day(-11, 9),
          cancelledAt: day(-6, 11),
          cancelReason: "Client cancelled shipment before licence submission.",
        },
      ],
    },
    {
      key: "ops-dispatch-board",
      title: "Coordinate daily dispatch board for inbound vessels",
      description:
        "Maintain the daily dispatch board, confirm arrival windows, and assign inbound containers to delivery runs.",
      supervisorKey: "supervisor:ops",
      priority: "high",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-20, 9),
      originalDeadline: day(2, 17),
      currentDeadline: day(2, 17),
      assignments: [
        {
          employeeKey: "staff:ops:1",
          responsibilityTitle: "Inbound vessel planning",
          responsibilityDescription:
            "Maintain vessel arrival windows and delivery priorities.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-20, 9),
          startedAt: day(-19, 8),
          entries: [
            {
              startedAt: day(-18, 7),
              endedAt: day(-18, 10),
              source: "timer",
            },
            {
              startedAt: day(-17, 7),
              endedAt: day(-17, 9, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-6, 15),
              workPerformed:
                "Published the inbound vessel dispatch board and confirmed arrival windows with three terminals.",
              accomplishments: "Dispatch board is current for the next seven days.",
              review: {
                decision: "approved",
                reviewedAt: day(-5, 10),
                feedback: "Good coordination across terminals.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:ops:2",
          responsibilityTitle: "Container release coordination",
          responsibilityDescription:
            "Coordinate container releases and delivery run handovers.",
          status: "in_progress",
          progressPercent: 55,
          assignedAt: day(-20, 9),
          startedAt: day(-19, 9),
          entries: [
            {
              startedAt: day(-18, 10, 30),
              endedAt: day(-18, 12, 30),
              source: "manual",
            },
          ],
          openTimerStartedAt: hAgo(1.5),
        },
      ],
    },
    {
      key: "ops-carrier-booking",
      title: "Confirm carrier bookings for week 52 sailings",
      description:
        "Secure carrier slot bookings and confirm sailing schedules for week 52 export cargo.",
      supervisorKey: "supervisor:ops",
      priority: "medium",
      status: "active",
      responsibilityMode: "individual",
      createdAt: day(-15, 9),
      originalDeadline: day(-5, 17),
      currentDeadline: day(-1, 17),
      deadlineExtendedAt: day(-4, 9),
      assignments: [
        {
          employeeKey: "staff:ops:1",
          responsibilityTitle: "Carrier bookings",
          status: "in_progress",
          progressPercent: 60,
          assignedAt: day(-15, 9),
          startedAt: day(-14, 8),
          entries: [
            {
              startedAt: day(-13, 8),
              endedAt: day(-13, 11),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-7, 15),
              workPerformed:
                "Booked nine of eleven week 52 sailing slots and confirmed provisional cut-off dates.",
              challenges: "Two carriers have not released final allocation.",
              review: {
                decision: "rejected",
                reviewedAt: day(-6, 10),
                feedback:
                  "Booking confirmations are missing for two sailings.",
              },
            },
          ],
        },
      ],
      reminders: [
        {
          employeeKey: "staff:ops:1",
          type: "deadline_overdue",
          createdAt: day(-1, 18),
          dedupeSuffix: "overdue",
        },
      ],
    },
    {
      key: "ops-warehouse-slot",
      title: "Book warehouse receiving slots for consolidated load",
      description:
        "Reserve receiving dock slots and communicate unloading windows for the next consolidated load.",
      supervisorKey: "supervisor:ops",
      priority: "low",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-7, 9),
      originalDeadline: day(5, 17),
      currentDeadline: day(5, 17),
      assignments: [
        {
          employeeKey: "staff:ops:2",
          responsibilityTitle: "Dock slot booking",
          status: "assigned",
          progressPercent: 0,
          assignedAt: day(-7, 9),
        },
      ],
    },
    {
      key: "log-inland-haulage",
      title: "Arrange inland haulage for 12 containers",
      description:
        "Book inland trucking, confirm container pickup windows, and share delivery plans with customers.",
      supervisorKey: "supervisor:log",
      priority: "high",
      status: "completed",
      responsibilityMode: "mixed",
      createdAt: day(-24, 9),
      originalDeadline: day(-10, 17),
      currentDeadline: day(-10, 17),
      clientReference: "ACC-097",
      assignments: [
        {
          employeeKey: "staff:log:2",
          assignmentType: "individual",
          responsibilityTitle: "Inland haulage lead",
          responsibilityDescription:
            "Book haulage and own carrier confirmation.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-24, 9),
          startedAt: day(-23, 8),
          entries: [
            {
              startedAt: day(-22, 8),
              endedAt: day(-22, 12),
              source: "timer",
              adjustment: {
                status: "approved",
                reason: "Carrier confirmation call ran over schedule.",
                newStartedAt: day(-22, 8),
                newEndedAt: day(-22, 12, 30),
                createdAt: day(-21, 8, 30),
                reviewedAt: day(-21, 9),
                decisionNote: "Approved carrier call overrun.",
              },
            },
            {
              startedAt: day(-21, 9),
              endedAt: day(-21, 11),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-12, 15),
              workPerformed:
                "Booked inland haulage for all 12 containers and confirmed pickup windows with three truckers.",
              accomplishments: "All delivery plans sent to customers one day ahead.",
              review: {
                decision: "approved",
                reviewedAt: day(-11, 10),
                feedback: "Complete and well coordinated.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:log:1",
          assignmentType: "shared",
          responsibilityTitle: "Delivery documentation",
          responsibilityDescription:
            "Prepare delivery notes and customer arrival notifications.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-24, 9),
          startedAt: day(-22, 10),
          entries: [
            {
              startedAt: day(-20, 13),
              endedAt: day(-20, 15),
              source: "timer",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-12, 15, 30),
              workPerformed:
                "Issued delivery notes and customer arrival notifications for the 12-container movement.",
              accomplishments: "No documentation discrepancies reported by carriers.",
              review: {
                decision: "approved",
                reviewedAt: day(-11, 10, 30),
                feedback: "Documentation is clean.",
              },
            },
          ],
        },
      ],
    },
    {
      key: "log-carrier-rates",
      title: "Negotiate Q1 carrier rate agreements",
      description:
        "Review carrier rate proposals, benchmark current rates, and negotiate terms for the Q1 contract cycle.",
      supervisorKey: "supervisor:log",
      priority: "medium",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-13, 9),
      originalDeadline: day(9, 17),
      currentDeadline: day(9, 17),
      assignments: [
        {
          employeeKey: "staff:log:1",
          responsibilityTitle: "Carrier negotiations",
          responsibilityDescription:
            "Lead rate discussions with ocean and road carriers.",
          status: "in_progress",
          progressPercent: 45,
          assignedAt: day(-13, 9),
          startedAt: day(-12, 9),
          entries: [
            {
              startedAt: day(-10, 9),
              endedAt: day(-10, 11),
              source: "manual",
            },
          ],
          openTimerStartedAt: hAgo(3),
        },
        {
          employeeKey: "staff:log:2",
          responsibilityTitle: "Rate benchmarking",
          responsibilityDescription:
            "Compare proposals against prior quarter benchmarks.",
          status: "in_progress",
          progressPercent: 30,
          assignedAt: day(-13, 9),
          startedAt: day(-11, 9),
          entries: [
            {
              startedAt: day(-11, 13),
              endedAt: day(-11, 15),
              source: "timer",
            },
            {
              startedAt: day(-10, 13),
              endedAt: day(-10, 14, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-2, 15),
              workPerformed:
                "Completed benchmark comparison for 14 trade lanes and drafted the negotiation summary.",
              challenges: "One carrier has not provided surcharge detail.",
              accomplishments: "Identified three lanes with above-market rates.",
              remarks: "Submitted for supervisor review.",
            },
          ],
          reassignment: {
            requestedAt: day(-7, 10),
            reason:
              "Requesting handover to focus on inland haulage closeout.",
            status: "rejected",
            reviewedAt: day(-6, 11),
            decisionNote:
              "Carrier rate negotiation requires your existing carrier contacts; request declined.",
          },
        },
      ],
    },
    {
      key: "log-reefer-monitoring",
      title: "Monitor reefer temperature alerts for export reefers",
      description:
        "Track reefer temperature alerts, escalate excursions, and confirm set-point compliance before loading.",
      supervisorKey: "supervisor:log",
      priority: "critical",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-6, 9),
      originalDeadline: hFrom(20),
      currentDeadline: hFrom(20),
      containerNumber: "HLXU4821157",
      assignments: [
        {
          employeeKey: "staff:log:3",
          responsibilityTitle: "Reefer alert monitoring",
          status: "in_progress",
          progressPercent: 25,
          assignedAt: day(-6, 9),
          startedAt: day(-5, 8),
          entries: [
            {
              startedAt: day(-5, 8, 30),
              endedAt: day(-5, 10),
              source: "timer",
            },
          ],
          openTimerStartedAt: hAgo(4),
        },
      ],
      reminders: [
        {
          employeeKey: "staff:log:3",
          type: "deadline_reminder",
          createdAt: hAgo(1),
          dedupeSuffix: "upcoming",
        },
      ],
    },
    {
      key: "whs-inventory-cycle",
      title: "Complete cycle count for Zone B racking",
      description:
        "Perform the scheduled cycle count for Zone B, investigate variances, and submit the count summary.",
      supervisorKey: "supervisor:whs",
      priority: "medium",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-16, 9),
      originalDeadline: day(3, 17),
      currentDeadline: day(3, 17),
      warehouseReference: "WHS-ZONE-B",
      assignments: [
        {
          employeeKey: "staff:whs:1",
          responsibilityTitle: "Zone B count",
          responsibilityDescription:
            "Count racking locations and document missing SKUs.",
          status: "in_progress",
          progressPercent: 55,
          assignedAt: day(-16, 9),
          startedAt: day(-15, 8),
          entries: [
            {
              startedAt: day(-15, 9),
              endedAt: day(-15, 10, 30),
              source: "timer",
            },
            {
              startedAt: day(-14, 8),
              endedAt: day(-14, 10),
              source: "manual",
              adjustment: {
                status: "pending",
                reason: "Count extended to resolve three missing SKUs.",
                newStartedAt: day(-14, 8),
                newEndedAt: day(-14, 10, 30),
                createdAt: day(-12, 9),
              },
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-4, 15),
              workPerformed:
                "Completed 80 percent of Zone B cycle count and logged 12 variance items.",
              challenges: "Three SKUs are missing from their assigned racking locations.",
              review: {
                decision: "changes_requested",
                reviewedAt: day(-3, 9),
                feedback: "Attach the variance summary for missing SKUs.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:whs:2",
          responsibilityTitle: "Variance verification",
          responsibilityDescription:
            "Verify inventory variances and reconcile system adjustments.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-16, 9),
          startedAt: day(-15, 9),
          entries: [
            {
              startedAt: day(-13, 9),
              endedAt: day(-13, 12),
              source: "timer",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-5, 15),
              workPerformed:
                "Reconciled the first variance batch and prepared stock adjustment entries.",
              accomplishments:
                "Twenty-one variance records corrected in the warehouse system.",
              review: {
                decision: "approved",
                reviewedAt: day(-4, 11),
                feedback: "Reconciliation is accurate.",
              },
            },
          ],
        },
      ],
    },
    {
      key: "whs-receiving-schedule",
      title: "Publish receiving schedule for peak week",
      description:
        "Publish the receiving dock schedule for peak week and confirm inbound delivery appointments.",
      supervisorKey: "supervisor:whs",
      priority: "high",
      status: "active",
      responsibilityMode: "individual",
      createdAt: day(-10, 9),
      originalDeadline: day(-2, 17),
      currentDeadline: day(-2, 17),
      warehouseReference: "WHS-PEAK-WK52",
      assignments: [
        {
          employeeKey: "staff:whs:2",
          responsibilityTitle: "Receiving scheduling",
          status: "in_progress",
          progressPercent: 40,
          assignedAt: day(-10, 9),
          startedAt: day(-9, 9),
          entries: [
            {
              startedAt: day(-9, 9),
              endedAt: day(-9, 11),
              source: "timer",
            },
          ],
          openTimerStartedAt: hAgo(2.5),
        },
      ],
      reminders: [
        {
          employeeKey: "staff:whs:2",
          type: "deadline_overdue",
          createdAt: day(-2, 18),
          dedupeSuffix: "overdue",
        },
      ],
    },
    {
      key: "whs-dock-safety",
      title: "Run dock safety inspection and close findings",
      description:
        "Inspect dock doors, restraints, and walkways, then document corrective actions for any findings.",
      supervisorKey: "supervisor:whs",
      priority: "medium",
      status: "cancelled",
      responsibilityMode: "shared",
      createdAt: day(-8, 9),
      originalDeadline: day(2, 17),
      currentDeadline: day(2, 17),
      cancelledAt: day(-2, 11),
      cancellationReason: "Merged into the monthly safety audit.",
      warehouseReference: "WHS-DOCK-01",
      assignments: [
        {
          employeeKey: "staff:whs:1",
          responsibilityTitle: "Dock door inspection",
          status: "cancelled",
          progressPercent: 0,
          assignedAt: day(-8, 9),
          cancelledAt: day(-2, 11),
          cancelReason: "Merged into the monthly safety audit.",
        },
        {
          employeeKey: "staff:whs:2",
          responsibilityTitle: "Walkway and restraint inspection",
          status: "cancelled",
          progressPercent: 0,
          assignedAt: day(-8, 9),
          cancelledAt: day(-2, 11),
          cancelReason: "Merged into the monthly safety audit.",
        },
      ],
    },
    {
      key: "acc-invoice-batch",
      title: "Process November freight invoice batch",
      description:
        "Validate November freight invoices against shipment records and post the approved batch for payment.",
      supervisorKey: "supervisor:acc",
      priority: "medium",
      status: "completed",
      responsibilityMode: "individual",
      createdAt: day(-21, 9),
      originalDeadline: day(-9, 17),
      currentDeadline: day(-9, 17),
      clientReference: "ACC-110",
      assignments: [
        {
          employeeKey: "staff:acc:1",
          responsibilityTitle: "Invoice batch processing",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-21, 9),
          startedAt: day(-20, 9),
          entries: [
            {
              startedAt: day(-20, 9),
              endedAt: day(-20, 11),
              source: "timer",
              adjustment: {
                status: "approved",
                reason: "Final invoice batch reconciliation required extra time.",
                newStartedAt: day(-20, 9),
                newEndedAt: day(-20, 11, 30),
                createdAt: day(-19, 8, 30),
                reviewedAt: day(-19, 9, 30),
                decisionNote: "Approved invoice batch wrap-up time.",
              },
            },
            {
              startedAt: day(-19, 9),
              endedAt: day(-19, 11, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-13, 15),
              workPerformed:
                "Validated 86 November freight invoices against shipment records and posted the approved batch.",
              accomplishments: "Batch posted with zero duplicate payments.",
              review: {
                decision: "approved",
                reviewedAt: day(-12, 10),
                feedback: "Accurate reconciliation and clean batch.",
              },
            },
          ],
        },
      ],
    },
    {
      key: "acc-vendor-recon",
      title: "Reconcile vendor statements for December",
      description:
        "Reconcile December vendor statements, investigate open balances, and prepare adjustment requests.",
      supervisorKey: "supervisor:acc",
      priority: "high",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-12, 9),
      originalDeadline: day(6, 17),
      currentDeadline: day(6, 17),
      assignments: [
        {
          employeeKey: "staff:acc:1",
          responsibilityTitle: "Vendor statement reconciliation",
          responsibilityDescription:
            "Reconcile statements and flag unsupported balances.",
          status: "in_progress",
          progressPercent: 50,
          assignedAt: day(-12, 9),
          startedAt: day(-11, 9),
          entries: [
            {
              startedAt: day(-10, 13),
              endedAt: day(-10, 15, 30),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-6, 15),
              workPerformed:
                "Reconciled 14 vendor statements and prepared adjustment requests for open balances.",
              challenges: "Three statements include unsupported carry-forward balances.",
              review: {
                decision: "rejected",
                reviewedAt: day(-5, 10),
                feedback:
                  "Unsupported balances remain for three vendors.",
              },
            },
          ],
        },
        {
          employeeKey: "staff:acc:2",
          responsibilityTitle: "Open balance follow-up",
          responsibilityDescription:
            "Request supporting documents for unmatched balances.",
          status: "assigned",
          progressPercent: 0,
          assignedAt: day(-12, 9),
        },
      ],
    },
    {
      key: "cs-escalation-desk",
      title: "Manage priority customer escalation queue",
      description:
        "Own the priority escalation queue, respond within service targets, and coordinate resolution with operations.",
      supervisorKey: "supervisor:cs",
      priority: "high",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-19, 9),
      originalDeadline: day(1, 17),
      currentDeadline: day(1, 17),
      assignments: [
        {
          employeeKey: "staff:cs:1",
          responsibilityTitle: "Escalation queue triage",
          responsibilityDescription:
            "Respond to priority customer escalations and track follow-ups.",
          status: "in_progress",
          progressPercent: 75,
          assignedAt: day(-19, 9),
          startedAt: day(-18, 9),
          entries: [
            {
              startedAt: day(-17, 9),
              endedAt: day(-17, 12),
              source: "timer",
            },
            {
              startedAt: day(-16, 9),
              endedAt: day(-16, 11),
              source: "manual",
            },
          ],
          openTimerStartedAt: hAgo(1),
        },
        {
          employeeKey: "staff:cs:2",
          responsibilityTitle: "Escalation reporting",
          responsibilityDescription:
            "Summarize escalation trends and resolution outcomes.",
          status: "completed",
          progressPercent: 100,
          assignedAt: day(-19, 9),
          startedAt: day(-16, 10),
          entries: [
            {
              startedAt: day(-15, 14),
              endedAt: day(-15, 16),
              source: "timer",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-8, 15),
              workPerformed:
                "Prepared weekly escalation trend summary and documented resolution outcomes.",
              accomplishments: "Three recurring delay causes identified for operations follow-up.",
              review: {
                decision: "approved",
                reviewedAt: day(-7, 10),
                feedback: "Useful summary for the weekly review.",
              },
            },
          ],
        },
      ],
    },
    {
      key: "cs-shipment-tracing",
      title: "Trace delayed shipments and update customers",
      description:
        "Trace delayed shipments with carriers and send proactive customer updates with revised ETAs.",
      supervisorKey: "supervisor:cs",
      priority: "medium",
      status: "active",
      responsibilityMode: "shared",
      createdAt: day(-11, 9),
      originalDeadline: day(4, 17),
      currentDeadline: day(4, 17),
      shipmentReference: "SHP-20903",
      assignments: [
        {
          employeeKey: "staff:cs:2",
          responsibilityTitle: "Shipment tracing",
          responsibilityDescription:
            "Trace delayed shipments and coordinate revised ETAs.",
          status: "in_progress",
          progressPercent: 35,
          assignedAt: day(-11, 9),
          startedAt: day(-10, 9),
          entries: [
            {
              startedAt: day(-9, 9),
              endedAt: day(-9, 11),
              source: "manual",
            },
          ],
          reports: [
            {
              version: 1,
              submittedAt: day(-1, 15),
              workPerformed:
                "Traced seven delayed shipments and issued revised ETA updates to affected customers.",
              challenges: "One carrier has not confirmed the revised vessel departure.",
              accomplishments: "Six of seven customer updates acknowledged.",
              remarks: "Awaiting final carrier response for SHP-20903.",
            },
          ],
        },
        {
          employeeKey: "staff:cs:1",
          responsibilityTitle: "Customer follow-up",
          responsibilityDescription:
            "Follow up on customer replies and flag unresolved delays.",
          status: "assigned",
          progressPercent: 0,
          assignedAt: day(-11, 9),
        },
      ],
    },
    {
      key: "cs-faq-refresh",
      title: "Refresh customer FAQ for new track-and-trace portal",
      description:
        "Update customer-facing FAQ content for the new track-and-trace portal and coordinate publication.",
      supervisorKey: "supervisor:cs",
      priority: "low",
      status: "active",
      responsibilityMode: "individual",
      createdAt: day(-13, 9),
      originalDeadline: day(8, 17),
      currentDeadline: day(8, 17),
      assignments: [
        {
          employeeKey: "staff:cs:2",
          responsibilityTitle: "Initial FAQ draft",
          status: "cancelled",
          progressPercent: 0,
          assignedAt: day(-13, 9),
          cancelledAt: day(-6, 10),
          reassignedAwayAt: day(-6, 10),
          reassignedToEmployeeKey: "staff:cs:1",
        },
        {
          employeeKey: "staff:cs:1",
          responsibilityTitle: "FAQ refresh and publication",
          status: "assigned",
          progressPercent: 0,
          assignedAt: day(-6, 10),
          assignedViaReassignment: true,
        },
      ],
    },
  ];
}

interface DailyReportVersionSeed {
  version: number;
  createdAt: Date;
  updatedAt?: Date;
  submittedAt: Date | null;
  accomplishments: string;
  challenges?: string | null;
  outstandingActivities?: string | null;
  remarks?: string | null;
  review?: ReportReviewSeed;
}

interface DailyReportSeed {
  key: string;
  employeeKey: string;
  daysAgo: number;
  versions: DailyReportVersionSeed[];
  entries: Array<{ taskKey: string; activitySummary: string }>;
}

function defineDailyReports(now: Date): DailyReportSeed[] {
  const day = (offset: number, hour = 9, minute = 0) =>
    dayAt(now, offset, hour, minute);
  const hAgo = (hours: number) => hoursFrom(now, -hours);
  const supervisor = (dept: string) => `supervisor:${dept}`;

  const reports: Array<Omit<DailyReportSeed, "versions"> & {
    versions: Array<Omit<DailyReportVersionSeed, "review"> & { review?: ReportReviewSeed }>;
  }> = [
    {
      key: "doc-liam-yesterday",
      employeeKey: "staff:doc:1",
      daysAgo: 1,
      versions: [
        {
          version: 1,
          createdAt: day(-1, 14),
          submittedAt: day(-1, 15),
          accomplishments:
            "Compiled the customs dossier for MSKU7742130 and uploaded the draft declaration for broker review.",
          challenges: "Still awaiting final gross weight confirmation from the warehouse.",
          outstandingActivities: "Confirm gross weight and send dossier to broker.",
          remarks: "Pending supervisor review.",
        },
      ],
      entries: [
        {
          taskKey: "doc-customs-dossier",
          activitySummary:
            "Reviewed customs declarations and prepared dossier cover sheet.",
        },
      ],
    },
    {
      key: "doc-liam-earlier",
      employeeKey: "staff:doc:1",
      daysAgo: 3,
      versions: [
        {
          version: 1,
          createdAt: day(-3, 14),
          submittedAt: day(-3, 15),
          accomplishments:
            "Chased carrier confirmations for the customs dossier and verified invoice values.",
          remarks: "No blockers.",
          review: {
            decision: "approved",
            reviewedAt: day(-3, 16),
            feedback: "Clear progress update.",
          },
        },
      ],
      entries: [
        {
          taskKey: "doc-customs-dossier",
          activitySummary:
            "Verified invoice values and chased outstanding carrier confirmations.",
        },
      ],
    },
    {
      key: "doc-mia-yesterday",
      employeeKey: "staff:doc:2",
      daysAgo: 1,
      versions: [
        {
          version: 1,
          createdAt: day(-1, 15),
          updatedAt: day(-1, 16),
          submittedAt: null,
          accomplishments:
            "Reconciled bills of lading exceptions for three export bookings and logged carrier follow-ups.",
          challenges: "One carrier portal is still awaiting amendment approval.",
          outstandingActivities: "Recheck the pending carrier amendment tomorrow.",
        },
      ],
      entries: [
        {
          taskKey: "doc-bol-audit",
          activitySummary:
            "Reconciled bills of lading exceptions for three export bookings.",
        },
      ],
    },
    {
      key: "cus-sofia-yesterday",
      employeeKey: "staff:cus:2",
      daysAgo: 2,
      versions: [
        {
          version: 1,
          createdAt: day(-2, 14),
          submittedAt: day(-2, 15),
          accomplishments:
            "Reviewed broker invoice lines and identified 11 disputed fees across four carriers.",
          challenges: "Carrier accessorial breakdown is incomplete.",
          review: {
            decision: "changes_requested",
            reviewedAt: day(-2, 16, 30),
            feedback: "Please add the fee variance amount.",
          },
        },
        {
          version: 2,
          createdAt: day(-1, 8, 30),
          submittedAt: day(-1, 9),
          accomplishments:
            "Reviewed broker invoice lines and identified 11 disputed fees totaling 1,840 USD across four carriers.",
          challenges: "Carrier accessorial breakdown is incomplete.",
          review: {
            decision: "approved",
            reviewedAt: day(-1, 10, 15),
            feedback: "Variance details look good.",
          },
        },
      ],
      entries: [
        {
          taskKey: "cus-broker-review",
          activitySummary:
            "Compared broker invoice lines with the agreed fee schedule and drafted disputes.",
        },
      ],
    },
    {
      key: "ops-grace-yesterday",
      employeeKey: "staff:ops:1",
      daysAgo: 1,
      versions: [
        {
          version: 1,
          createdAt: day(-1, 14),
          submittedAt: day(-1, 15),
          accomplishments:
            "Followed up carrier allocations for week 52 sailings and updated the booking tracker.",
          challenges: "Two carriers still have not released final allocation.",
          outstandingActivities: "Escalate the outstanding allocations again tomorrow.",
          review: {
            decision: "changes_requested",
            reviewedAt: day(-1, 16, 30),
            feedback: "Include the confirmed vessel cut-off times.",
          },
        },
      ],
      entries: [
        {
          taskKey: "ops-carrier-booking",
          activitySummary:
            "Followed up carrier allocations and updated sailing booking tracker.",
        },
      ],
    },
    {
      key: "ops-owen-earlier",
      employeeKey: "staff:ops:2",
      daysAgo: 2,
      versions: [
        {
          version: 1,
          createdAt: day(-2, 14),
          submittedAt: day(-2, 15),
          accomplishments:
            "Coordinated container releases for six inbound containers and updated delivery handover notes.",
          remarks: "No delays on today's releases.",
          review: {
            decision: "approved",
            reviewedAt: day(-2, 16),
            feedback: "Good coordination with the delivery team.",
          },
        },
      ],
      entries: [
        {
          taskKey: "ops-dispatch-board",
          activitySummary:
            "Coordinated container releases and updated delivery handover notes.",
        },
      ],
    },
    {
      key: "log-chloe-yesterday",
      employeeKey: "staff:log:1",
      daysAgo: 1,
      versions: [
        {
          version: 1,
          createdAt: day(-1, 14),
          submittedAt: day(-1, 15),
          accomplishments:
            "Negotiated reefer surcharge terms with two carriers and prepared the rate comparison notes.",
          outstandingActivities: "Confirm final road carrier rates.",
        },
      ],
      entries: [
        {
          taskKey: "log-carrier-rates",
          activitySummary:
            "Negotiated reefer surcharge terms with two carriers.",
        },
      ],
    },
    {
      key: "log-ryan-earlier",
      employeeKey: "staff:log:2",
      daysAgo: 3,
      versions: [
        {
          version: 1,
          createdAt: day(-3, 14),
          submittedAt: day(-3, 15),
          accomplishments:
            "Completed the benchmark comparison for 14 trade lanes and flagged three above-market rates.",
          remarks: "Negotiation summary in progress.",
          review: {
            decision: "approved",
            reviewedAt: day(-3, 16),
            feedback: "Clear and concise update.",
          },
        },
      ],
      entries: [
        {
          taskKey: "log-carrier-rates",
          activitySummary:
            "Completed benchmark comparison for 14 trade lanes.",
        },
      ],
    },
    {
      key: "whs-mateo-earlier",
      employeeKey: "staff:whs:1",
      daysAgo: 2,
      versions: [
        {
          version: 1,
          createdAt: day(-2, 14),
          submittedAt: day(-2, 15),
          accomplishments:
            "Continued the Zone B count and logged remaining racking discrepancies.",
          review: {
            decision: "rejected",
            reviewedAt: day(-2, 16, 30),
            feedback:
              "Activities do not match the Zone B count sheet; please resubmit.",
          },
        },
      ],
      entries: [
        {
          taskKey: "whs-inventory-cycle",
          activitySummary:
            "Continued the Zone B count and logged racking discrepancies.",
        },
      ],
    },
    {
      key: "whs-isla-earlier",
      employeeKey: "staff:whs:2",
      daysAgo: 4,
      versions: [
        {
          version: 1,
          createdAt: day(-4, 14),
          submittedAt: day(-4, 15),
          accomplishments:
            "Confirmed inbound delivery appointments for peak week and updated the receiving dock schedule.",
          remarks: "Two appointments pending carrier confirmation.",
          review: {
            decision: "approved",
            reviewedAt: day(-4, 16),
            feedback: "Schedule looks complete.",
          },
        },
      ],
      entries: [
        {
          taskKey: "whs-receiving-schedule",
          activitySummary:
            "Confirmed inbound delivery appointments and updated receiving schedule.",
        },
      ],
    },
    {
      key: "acc-natalie-today",
      employeeKey: "staff:acc:1",
      daysAgo: 0,
      versions: [
        {
          version: 1,
          createdAt: hAgo(2),
          updatedAt: hAgo(1),
          submittedAt: null,
          accomplishments:
            "Started reconciling vendor statements for December and flagged three missing credit notes.",
          challenges: "Vendor support documents are still pending for two accounts.",
          outstandingActivities: "Complete the remaining four vendor statements.",
        },
      ],
      entries: [
        {
          taskKey: "acc-vendor-recon",
          activitySummary:
            "Started reconciling vendor statements and flagged missing credit notes.",
        },
      ],
    },
    {
      key: "cs-emma-yesterday",
      employeeKey: "staff:cs:1",
      daysAgo: 1,
      versions: [
        {
          version: 1,
          createdAt: day(-1, 14),
          submittedAt: day(-1, 15),
          accomplishments:
            "Resolved four escalation tickets and updated customers on delayed shipments.",
          outstandingActivities: "Follow up on two pending customer acknowledgements.",
        },
      ],
      entries: [
        {
          taskKey: "cs-escalation-desk",
          activitySummary:
            "Resolved escalation tickets and sent customer shipment updates.",
        },
      ],
    },
    {
      key: "cs-jacob-earlier",
      employeeKey: "staff:cs:2",
      daysAgo: 2,
      versions: [
        {
          version: 1,
          createdAt: day(-2, 14),
          submittedAt: day(-2, 15),
          accomplishments:
            "Traced six delayed shipments and sent revised ETA updates to customers.",
          challenges: "One carrier has not confirmed the revised departure.",
          review: {
            decision: "changes_requested",
            reviewedAt: day(-2, 16, 30),
            feedback: "Add the list of customers still awaiting an ETA.",
          },
        },
      ],
      entries: [
        {
          taskKey: "cs-shipment-tracing",
          activitySummary:
            "Traced delayed shipments and issued revised ETA updates.",
        },
      ],
    },
  ];

  return reports.map((report) => ({
    ...report,
    versions: report.versions.map((version) => ({
      ...version,
      ...(version.review
        ? {
            review: {
              ...version.review,
              reviewerKey:
                version.review.reviewerKey ??
                supervisor(report.employeeKey.split(":")[1] ?? ""),
            },
          }
        : {}),
    })),
  }));
}

interface EvaluationRating {
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string;
}

const EVALUATION_RATINGS: EvaluationRating[] = [
  { workQuality: 5, reliability: 5, communication: 4, initiative: 4, comments: "Consistently delivers accurate work and communicates blockers early." },
  { workQuality: 4, reliability: 4, communication: 4, initiative: 3, comments: "Reliable contributor who meets deadlines and supports the team." },
  { workQuality: 4, reliability: 5, communication: 5, initiative: 4, comments: "Strong ownership and clear customer communication during peak volume." },
  { workQuality: 3, reliability: 4, communication: 4, initiative: 3, comments: "Steady progress; focus on documenting variances earlier." },
  { workQuality: 5, reliability: 4, communication: 4, initiative: 5, comments: "Proactive problem solver who improves handover quality." },
];

interface SeedContext {
  now: Date;
  base: BaseData;
  notificationRows: Array<typeof notifications.$inferInsert>;
  historyRows: Array<typeof taskHistory.$inferInsert>;
}

function pushNotification(
  context: SeedContext,
  input: {
    userId: string;
    type: string;
    title: string;
    message: string;
    resourceType?: string | null;
    resourceId?: string | null;
    dedupeKey: string;
    createdAt: Date;
  },
): void {
  const readAt =
    input.createdAt.getTime() < context.now.getTime() - 2 * DAY_MS
      ? new Date(input.createdAt.getTime() + 2 * HOUR_MS)
      : null;
  context.notificationRows.push({
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
    dedupeKey: `${input.dedupeKey}:${input.userId}`,
    readAt,
    createdAt: input.createdAt,
  });
}

function resolveAssignmentType(
  mode: ResponsibilityMode,
  requested: AssignmentType | undefined,
): AssignmentType {
  if (mode === "mixed") {
    if (!requested) {
      throw new Error("Mixed tasks require an explicit assignment type");
    }
    return requested;
  }
  return mode === "individual" ? "individual" : "shared";
}

function approvedCompletedAt(assignment: AssignmentSeed): Date | null {
  const approved = (assignment.reports ?? [])
    .map((report) => report.review)
    .filter(
      (review): review is ReportReviewSeed =>
        Boolean(review) && review?.decision === "approved",
    );
  if (approved.length === 0) {
    return null;
  }
  return approved[approved.length - 1]!.reviewedAt;
}

async function seedTasks(
  tx: Tx,
  context: SeedContext,
  definitions: TaskSeed[],
): Promise<{
  taskIdByKey: Map<string, string>;
  assignmentByTaskEmployee: Map<string, AssignmentRow>;
}> {
  const { base } = context;
  const taskIdByKey = new Map<string, string>();
  const assignmentByTaskEmployee = new Map<string, AssignmentRow>();

  for (const definition of definitions) {
    const supervisor = base.userByKey.get(definition.supervisorKey);
    if (!supervisor) {
      throw new Error(`Missing supervisor ${definition.supervisorKey}`);
    }

    const [existingTask] = await tx
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.title, definition.title),
          eq(tasks.createdBy, supervisor.id),
        ),
      )
      .limit(1);

    if (existingTask) {
      taskIdByKey.set(definition.key, existingTask.id);
      const existingAssignments = await tx
        .select()
        .from(taskAssignments)
        .where(eq(taskAssignments.taskId, existingTask.id));
      for (const assignmentDefinition of definition.assignments) {
        const employee = base.userByKey.get(assignmentDefinition.employeeKey);
        if (!employee) {
          continue;
        }
        const rows = existingAssignments.filter(
          (row) => row.employeeId === employee.id,
        );
        const preferred =
          rows.find((row) => row.status !== "cancelled") ??
          rows[rows.length - 1];
        if (preferred) {
          assignmentByTaskEmployee.set(
            `${definition.key}:${assignmentDefinition.employeeKey}`,
            preferred,
          );
        }
      }
      continue;
    }

    const resolvedAssignments = definition.assignments.map((assignment) => {
      const employee = base.userByKey.get(assignment.employeeKey);
      if (!employee) {
        throw new Error(`Missing employee ${assignment.employeeKey}`);
      }
      const startedAt = assignment.startedAt ?? null;
      let completedAt: Date | null = null;
      if (assignment.status === "completed") {
        completedAt = approvedCompletedAt(assignment);
        if (!completedAt) {
          throw new Error(
            `Completed assignment ${definition.key}:${assignment.employeeKey} needs an approved report`,
          );
        }
      }
      const cancelledAt = assignment.cancelledAt ?? null;
      const status = assignment.status;
      return {
        definition: assignment,
        employee,
        startedAt,
        completedAt,
        cancelledAt,
        status,
        progressPercent:
          status === "completed" ? 100 : assignment.progressPercent,
      };
    });

    const startedTimes = resolvedAssignments
      .map((item) => item.startedAt)
      .filter((value): value is Date => Boolean(value));
    const taskStartedAt =
      startedTimes.length > 0
        ? new Date(Math.min(...startedTimes.map((value) => value.getTime())))
        : null;
    const completionTimes = resolvedAssignments
      .map((item) => item.completedAt)
      .filter((value): value is Date => Boolean(value));
    const taskCompletedAt =
      definition.status === "completed"
        ? completionTimes.length > 0
          ? new Date(
              Math.max(...completionTimes.map((value) => value.getTime())),
            )
          : context.now
        : null;
    const taskCancelledAt =
      definition.status === "cancelled"
        ? (definition.cancelledAt ?? context.now)
        : null;
    const latestEvent = Math.max(
      definition.createdAt.getTime(),
      ...resolvedAssignments.flatMap((item) => [
        item.definition.assignedAt.getTime(),
        item.startedAt?.getTime() ?? 0,
        item.completedAt?.getTime() ?? 0,
        item.cancelledAt?.getTime() ?? 0,
        ...(item.definition.reports ?? []).flatMap((report) => [
          report.submittedAt.getTime(),
          report.review?.reviewedAt.getTime() ?? 0,
        ]),
        ...(item.definition.entries ?? []).flatMap((entry) => [
          entry.startedAt.getTime(),
          entry.endedAt?.getTime() ?? 0,
          entry.adjustment?.createdAt.getTime() ?? 0,
          entry.adjustment?.reviewedAt?.getTime() ?? 0,
        ]),
      ]),
      taskCompletedAt?.getTime() ?? 0,
      taskCancelledAt?.getTime() ?? 0,
    );

    const [task] = await tx
      .insert(tasks)
      .values({
        title: definition.title,
        description: definition.description,
        createdBy: supervisor.id,
        priority: definition.priority,
        status: definition.status,
        responsibilityMode: definition.responsibilityMode,
        originalDeadline: definition.originalDeadline,
        currentDeadline: definition.currentDeadline,
        startedAt: taskStartedAt,
        completedAt: taskCompletedAt,
        cancelledAt: taskCancelledAt,
        cancellationReason: definition.cancellationReason ?? null,
        clientReference: definition.clientReference ?? null,
        shipmentReference: definition.shipmentReference ?? null,
        containerNumber: definition.containerNumber ?? null,
        warehouseReference: definition.warehouseReference ?? null,
        createdAt: definition.createdAt,
        updatedAt: new Date(latestEvent),
      })
      .returning();
    if (!task) {
      throw new Error(`Failed to create task ${definition.key}`);
    }
    taskIdByKey.set(definition.key, task.id);

    context.historyRows.push({
      taskId: task.id,
      assignmentId: null,
      actorId: supervisor.id,
      action: "task_created",
      previousValues: null,
      newValues: taskSnapshot(task),
      reason: null,
      createdAt: definition.createdAt,
    });

    const assignmentRows = new Map<string, AssignmentRow>();
    for (const item of resolvedAssignments) {
      const { definition: assignment, employee } = item;
      const [row] = await tx
        .insert(taskAssignments)
        .values({
          taskId: task.id,
          employeeId: employee.id,
          assignedBy: supervisor.id,
          responsibilityTitle: assignment.responsibilityTitle ?? null,
          responsibilityDescription:
            assignment.responsibilityDescription ?? null,
          assignmentType: resolveAssignmentType(
            definition.responsibilityMode,
            assignment.assignmentType,
          ),
          status: assignment.status,
          progressPercent: item.progressPercent,
          assignedAt: assignment.assignedAt,
          startedAt: item.startedAt,
          completedAt: item.completedAt,
          createdAt: assignment.assignedAt,
          updatedAt:
            item.completedAt ??
            item.cancelledAt ??
            assignment.pausedAt ??
            assignment.reassignedAwayAt ??
            assignment.assignedAt,
        })
        .returning();
      if (!row) {
        throw new Error(
          `Failed to create assignment ${definition.key}:${assignment.employeeKey}`,
        );
      }
      assignmentRows.set(assignment.employeeKey, row);
      assignmentByTaskEmployee.set(
        `${definition.key}:${assignment.employeeKey}`,
        row,
      );
    }

    // Assignment lifecycle history and notifications.
    for (const item of resolvedAssignments) {
      const { definition: assignment, employee } = item;
      const row = assignmentRows.get(assignment.employeeKey)!;

      if (assignment.assignedViaReassignment) {
        pushNotification(context, {
          userId: employee.id,
          type: "task_assigned",
          title: "Task reassigned to you",
          message: `You have been assigned to "${task.title}" following a reassignment.`,
          resourceType: "assignment",
          resourceId: row.id,
          dedupeKey: `seed:${definition.key}:assign:${assignment.employeeKey}:reassigned`,
          createdAt: assignment.assignedAt,
        });
      } else {
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: supervisor.id,
          action: "employee_assigned",
          previousValues: null,
          newValues: assignmentSnapshot(row),
          reason: null,
          createdAt: assignment.assignedAt,
        });
        pushNotification(context, {
          userId: employee.id,
          type: "task_assigned",
          title: "New task assigned",
          message: `You have been assigned to "${task.title}".`,
          resourceType: "assignment",
          resourceId: row.id,
          dedupeKey: `seed:${definition.key}:assign:${assignment.employeeKey}:assigned`,
          createdAt: assignment.assignedAt,
        });
      }

      if (item.startedAt) {
        const previous = {
          ...assignmentSnapshot(row),
          status: "assigned",
          startedAt: null,
          completedAt: null,
        };
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: employee.id,
          action: "assignment_started",
          previousValues: previous,
          newValues: {
            ...assignmentSnapshot(row),
            status: "in_progress",
            timerStartedAt: item.startedAt.toISOString(),
          },
          reason: null,
          createdAt: item.startedAt,
        });
      }

      if (assignment.pausedAt) {
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: employee.id,
          action: "assignment_paused",
          previousValues: {
            ...assignmentSnapshot(row),
            status: "in_progress",
          },
          newValues: {
            ...assignmentSnapshot(row),
            status: "paused",
          },
          reason: null,
          createdAt: assignment.pausedAt,
        });
      }

      if (assignment.reassignedAwayAt && assignment.reassignedToEmployeeKey) {
        const replacement = assignmentRows.get(
          assignment.reassignedToEmployeeKey,
        );
        if (!replacement) {
          throw new Error(
            `Missing replacement assignment for ${definition.key}:${assignment.employeeKey}`,
          );
        }
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: supervisor.id,
          action: "assignment_reassigned",
          previousValues: assignmentSnapshot(row),
          newValues: {
            ...assignmentSnapshot(replacement),
            replacedAssignmentId: row.id,
          },
          reason: assignment.cancelReason ?? "Assignment reassigned.",
          createdAt: assignment.reassignedAwayAt,
        });
        pushNotification(context, {
          userId: employee.id,
          type: "assignment_reassigned",
          title: "Assignment reassigned",
          message: `Your assignment for "${task.title}" was reassigned.`,
          resourceType: "assignment",
          resourceId: row.id,
          dedupeKey: `seed:${definition.key}:assign:${assignment.employeeKey}:reassigned-away`,
          createdAt: assignment.reassignedAwayAt,
        });
      }

      if (
        item.progressPercent > 0 &&
        item.progressPercent < 100 &&
        item.startedAt
      ) {
        const progressAt = new Date(
          Math.min(
            context.now.getTime() - HOUR_MS,
            item.startedAt.getTime() + 2 * DAY_MS,
          ),
        );
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: employee.id,
          action: "assignment_progress_updated",
          previousValues: { progressPercent: 0 },
          newValues: { progressPercent: item.progressPercent },
          reason: null,
          createdAt: progressAt,
        });
      }

      for (const entry of assignment.entries ?? []) {
        const entryCreatedAt =
          entry.createdAt ?? new Date(entry.startedAt.getTime() + 0);
        const [createdEntry] = await tx
          .insert(timeEntries)
          .values({
            assignmentId: row.id,
            employeeId: employee.id,
            startedAt: entry.startedAt,
            endedAt: entry.endedAt,
            source: entry.source,
            createdAt: entryCreatedAt,
            updatedAt: entry.endedAt ?? entryCreatedAt,
          })
          .returning();
        if (!createdEntry) {
          throw new Error("Failed to seed time entry");
        }

        if (entry.source === "manual") {
          context.historyRows.push({
            taskId: task.id,
            assignmentId: row.id,
            actorId: employee.id,
            action: "time_entry_added",
            previousValues: null,
            newValues: timeEntrySnapshot(createdEntry),
            reason: null,
            createdAt: entryCreatedAt,
          });
        }

        if (entry.adjustment && entry.endedAt) {
          const adjustmentDefinition = entry.adjustment;
          const reviewedBy =
            adjustmentDefinition.status === "pending" ? null : supervisor.id;
          const reviewedAt =
            adjustmentDefinition.status === "pending"
              ? null
              : (adjustmentDefinition.reviewedAt ?? context.now);
          const [createdAdjustment] = await tx
            .insert(timeAdjustments)
            .values({
              timeEntryId: createdEntry.id,
              requestedBy: employee.id,
              reviewedBy,
              previousStartedAt: createdEntry.startedAt,
              previousEndedAt: createdEntry.endedAt,
              newStartedAt: adjustmentDefinition.newStartedAt,
              newEndedAt: adjustmentDefinition.newEndedAt,
              reason: adjustmentDefinition.reason,
              status: adjustmentDefinition.status,
              reviewedAt,
              decisionNote:
                adjustmentDefinition.status === "pending"
                  ? null
                  : (adjustmentDefinition.decisionNote ?? null),
              createdAt: adjustmentDefinition.createdAt,
            })
            .returning();
          if (!createdAdjustment) {
            throw new Error("Failed to seed time adjustment");
          }

          const requestHistory = {
            taskId: task.id,
            assignmentId: row.id,
            actorId: employee.id,
            action: "time_adjustment_requested",
            previousValues: {
              startedAt: entry.startedAt.toISOString(),
              endedAt: entry.endedAt.toISOString(),
            },
            newValues: timeAdjustmentSnapshot(createdAdjustment),
            reason: adjustmentDefinition.reason,
            createdAt: adjustmentDefinition.createdAt,
          };
          context.historyRows.push(requestHistory);
          pushNotification(context, {
            userId: supervisor.id,
            type: "time_adjustment_requested",
            title: "Time adjustment requested",
            message: `A time adjustment was requested for task "${task.title}".`,
            resourceType: "time_adjustment",
            resourceId: createdAdjustment.id,
            dedupeKey: `seed:${definition.key}:adjust:${createdAdjustment.id}:requested`,
            createdAt: adjustmentDefinition.createdAt,
          });

          if (adjustmentDefinition.status === "approved") {
            const [updatedEntry] = await tx
              .update(timeEntries)
              .set({
                startedAt: adjustmentDefinition.newStartedAt,
                endedAt: adjustmentDefinition.newEndedAt,
                updatedAt: reviewedAt ?? context.now,
              })
              .where(eq(timeEntries.id, createdEntry.id))
              .returning();
            const appliedEntry = updatedEntry ?? createdEntry;
            context.historyRows.push({
              taskId: task.id,
              assignmentId: row.id,
              actorId: supervisor.id,
              action: "time_adjustment_approved",
              previousValues: {
                startedAt: entry.startedAt.toISOString(),
                endedAt: entry.endedAt.toISOString(),
              },
              newValues: {
                ...timeAdjustmentSnapshot(createdAdjustment),
                startedAt: appliedEntry.startedAt.toISOString(),
                endedAt: appliedEntry.endedAt?.toISOString() ?? null,
              },
              reason: adjustmentDefinition.decisionNote ?? null,
              createdAt: reviewedAt ?? context.now,
            });
          } else if (adjustmentDefinition.status === "rejected") {
            context.historyRows.push({
              taskId: task.id,
              assignmentId: row.id,
              actorId: supervisor.id,
              action: "time_adjustment_rejected",
              previousValues: { status: "pending" },
              newValues: timeAdjustmentSnapshot(createdAdjustment),
              reason: adjustmentDefinition.decisionNote ?? null,
              createdAt: reviewedAt ?? context.now,
            });
          }

          if (
            adjustmentDefinition.status === "approved" ||
            adjustmentDefinition.status === "rejected"
          ) {
            pushNotification(context, {
              userId: employee.id,
              type: "time_adjustment_decided",
              title: `Time adjustment ${adjustmentDefinition.status}`,
              message: withFeedback(
                `Your time adjustment request for task "${task.title}" was ${adjustmentDefinition.status}.`,
                adjustmentDefinition.decisionNote ?? null,
              ),
              resourceType: "time_adjustment",
              resourceId: createdAdjustment.id,
              dedupeKey: `seed:${definition.key}:adjust:${createdAdjustment.id}:decided`,
              createdAt: reviewedAt ?? context.now,
            });
          }
        }
      }

      if (assignment.openTimerStartedAt) {
        await tx.insert(timeEntries).values({
          assignmentId: row.id,
          employeeId: employee.id,
          startedAt: assignment.openTimerStartedAt,
          endedAt: null,
          source: "timer",
          createdAt: assignment.openTimerStartedAt,
          updatedAt: assignment.openTimerStartedAt,
        });
      }

      for (const report of [...(assignment.reports ?? [])].sort(
        (a, b) => a.version - b.version,
      )) {
        const [createdReport] = await tx
          .insert(taskReports)
          .values({
            assignmentId: row.id,
            submittedBy: employee.id,
            version: report.version,
            workPerformed: report.workPerformed,
            challenges: report.challenges ?? null,
            accomplishments: report.accomplishments ?? null,
            remarks: report.remarks ?? null,
            submittedAt: report.submittedAt,
          })
          .returning();
        if (!createdReport) {
          throw new Error("Failed to seed task report");
        }

        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: employee.id,
          action: "task_report_submitted",
          previousValues: null,
          newValues: taskReportSnapshot(createdReport),
          reason: null,
          createdAt: report.submittedAt,
        });
        pushNotification(context, {
          userId: supervisor.id,
          type: "task_report_submitted",
          title: "Task report submitted",
          message: `A task report for "${task.title}" is awaiting review.`,
          resourceType: "task_report",
          resourceId: createdReport.id,
          dedupeKey: `seed:${definition.key}:report:${assignment.employeeKey}:v${report.version}:submitted`,
          createdAt: report.submittedAt,
        });

        if (report.review) {
          const feedback = report.review.feedback ?? null;
          const [createdReview] = await tx
            .insert(reportReviews)
            .values({
              taskReportId: createdReport.id,
              dailyReportVersionId: null,
              reviewerId: supervisor.id,
              decision: report.review.decision,
              feedback,
              reviewedAt: report.review.reviewedAt,
            })
            .returning();
          if (!createdReview) {
            throw new Error("Failed to seed task report review");
          }

          if (report.review.decision === "approved") {
            context.historyRows.push(
              {
                taskId: task.id,
                assignmentId: row.id,
                actorId: supervisor.id,
                action: "task_report_approved",
                previousValues: null,
                newValues: {
                  reportId: createdReport.id,
                  reportVersion: createdReport.version,
                  decision: report.review.decision,
                  feedback,
                },
                reason: null,
                createdAt: report.review.reviewedAt,
              },
              {
                taskId: task.id,
                assignmentId: row.id,
                actorId: supervisor.id,
                action: "assignment_completed",
                previousValues: {
                  ...assignmentSnapshot(row),
                  status: "in_progress",
                  completedAt: null,
                },
                newValues: {
                  ...assignmentSnapshot(row),
                  status: "completed",
                  completedAt: item.completedAt?.toISOString() ?? null,
                  reportId: createdReport.id,
                  reportVersion: createdReport.version,
                },
                reason: null,
                createdAt: report.review.reviewedAt,
              },
            );
          } else {
            const action =
              report.review.decision === "rejected"
                ? "task_report_rejected"
                : "task_report_changes_requested";
            context.historyRows.push({
              taskId: task.id,
              assignmentId: row.id,
              actorId: supervisor.id,
              action,
              previousValues: null,
              newValues: {
                reportId: createdReport.id,
                reportVersion: createdReport.version,
                decision: report.review.decision,
                feedback,
              },
              reason: feedback,
              createdAt: report.review.reviewedAt,
            });
          }

          pushNotification(context, {
            userId: employee.id,
            type: "task_report_reviewed",
            title: decisionTitle("Task report", report.review.decision),
            message: withFeedback(
              `Your task report for "${task.title}" was ${decisionLabel(report.review.decision)}.`,
              feedback,
            ),
            resourceType: "task_report",
            resourceId: createdReport.id,
            dedupeKey: `seed:${definition.key}:report:${assignment.employeeKey}:v${report.version}:reviewed`,
            createdAt: report.review.reviewedAt,
          });
        }
      }

      if (assignment.reassignment) {
        const reassignment = assignment.reassignment;
        const reviewedBy =
          reassignment.status === "pending" ? null : supervisor.id;
        const reviewedAt =
          reassignment.status === "pending"
            ? null
            : (reassignment.reviewedAt ?? context.now);
        const [createdRequest] = await tx
          .insert(reassignmentRequests)
          .values({
            assignmentId: row.id,
            requestedBy: employee.id,
            reason: reassignment.reason,
            status: reassignment.status,
            reviewedBy,
            reviewedAt,
            decisionNote:
              reassignment.status === "pending"
                ? null
                : (reassignment.decisionNote ?? null),
            createdAt: reassignment.requestedAt,
          })
          .returning();
        if (!createdRequest) {
          throw new Error("Failed to seed reassignment request");
        }
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: employee.id,
          action: "reassignment_requested",
          previousValues: null,
          newValues: { requestId: createdRequest.id, status: "pending" },
          reason: reassignment.reason,
          createdAt: reassignment.requestedAt,
        });
        pushNotification(context, {
          userId: supervisor.id,
          type: "reassignment_requested",
          title: "Reassignment requested",
          message: `A reassignment was requested for task "${task.title}".`,
          resourceType: "reassignment_request",
          resourceId: createdRequest.id,
          dedupeKey: `seed:${definition.key}:reassign:${createdRequest.id}:requested`,
          createdAt: reassignment.requestedAt,
        });
        if (reassignment.status === "rejected") {
          context.historyRows.push({
            taskId: task.id,
            assignmentId: row.id,
            actorId: supervisor.id,
            action: "reassignment_request_rejected",
            previousValues: { status: "pending" },
            newValues: { status: "rejected", requestId: createdRequest.id },
            reason: reassignment.decisionNote ?? null,
            createdAt: reviewedAt ?? context.now,
          });
          pushNotification(context, {
            userId: employee.id,
            type: "reassignment_decided",
            title: "Reassignment request rejected",
            message: withFeedback(
              `Your reassignment request for task "${task.title}" was rejected.`,
              reassignment.decisionNote ?? null,
            ),
            resourceType: "reassignment_request",
            resourceId: createdRequest.id,
            dedupeKey: `seed:${definition.key}:reassign:${createdRequest.id}:decided`,
            createdAt: reviewedAt ?? context.now,
          });
        }
      }
    }

    // One task_started event when the first assignee began work.
    if (taskStartedAt) {
      const starter = resolvedAssignments.find(
        (item) =>
          item.startedAt &&
          item.startedAt.getTime() === taskStartedAt.getTime(),
      );
      context.historyRows.push({
        taskId: task.id,
        assignmentId: null,
        actorId: starter?.employee.id ?? supervisor.id,
        action: "task_started",
        previousValues: { startedAt: null },
        newValues: { startedAt: taskStartedAt.toISOString() },
        reason: null,
        createdAt: taskStartedAt,
      });
    }

    if (definition.deadlineExtendedAt) {
      context.historyRows.push({
        taskId: task.id,
        assignmentId: null,
        actorId: supervisor.id,
        action: "deadline_extended",
        previousValues: {
          currentDeadline: definition.originalDeadline.toISOString(),
        },
        newValues: {
          currentDeadline: definition.currentDeadline.toISOString(),
        },
        reason: "Updated after carrier schedule confirmation.",
        createdAt: definition.deadlineExtendedAt,
      });
      for (const item of resolvedAssignments) {
        if (
          !["assigned", "in_progress", "paused", "submitted"].includes(
            item.status,
          )
        ) {
          continue;
        }
        const row = assignmentRows.get(item.definition.employeeKey)!;
        pushNotification(context, {
          userId: item.employee.id,
          type: "task_deadline_changed",
          title: "Task deadline updated",
          message: `The deadline for "${task.title}" is now ${definition.currentDeadline.toISOString()}.`,
          resourceType: "assignment",
          resourceId: row.id,
          dedupeKey: `seed:${definition.key}:deadline-changed`,
          createdAt: definition.deadlineExtendedAt,
        });
      }
    }

    if (definition.status === "cancelled" && taskCancelledAt) {
      const reason = definition.cancellationReason ?? "Task cancelled.";
      context.historyRows.push({
        taskId: task.id,
        assignmentId: null,
        actorId: supervisor.id,
        action: "task_cancelled",
        previousValues: { status: "active" },
        newValues: {
          status: "cancelled",
          cancelledAt: taskCancelledAt.toISOString(),
          cancellationReason: reason,
        },
        reason,
        createdAt: taskCancelledAt,
      });
      for (const item of resolvedAssignments) {
        const row = assignmentRows.get(item.definition.employeeKey)!;
        context.historyRows.push({
          taskId: task.id,
          assignmentId: row.id,
          actorId: supervisor.id,
          action: "assignment_cancelled",
          previousValues: {
            ...assignmentSnapshot(row),
            status: "assigned",
          },
          newValues: assignmentSnapshot(row),
          reason,
          createdAt: taskCancelledAt,
        });
        pushNotification(context, {
          userId: item.employee.id,
          type: "task_cancelled",
          title: "Task cancelled",
          message: `Task "${task.title}" has been cancelled. Reason: ${reason}`,
          resourceType: "assignment",
          resourceId: row.id,
          dedupeKey: `seed:${definition.key}:task-cancelled`,
          createdAt: taskCancelledAt,
        });
      }
    }

    if (definition.status === "completed" && taskCompletedAt) {
      const lastCompleted = resolvedAssignments
        .filter((item) => item.completedAt)
        .sort(
          (a, b) =>
            (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0),
        )
        .pop();
      context.historyRows.push({
        taskId: task.id,
        assignmentId: null,
        actorId: supervisor.id,
        action: "task_completed",
        previousValues: { status: "active", completedAt: null },
        newValues: {
          status: "completed",
          completedAt: taskCompletedAt.toISOString(),
        },
        reason: null,
        createdAt: lastCompleted?.completedAt ?? taskCompletedAt,
      });
    }

    for (const reminder of definition.reminders ?? []) {
      const employee = base.userByKey.get(reminder.employeeKey);
      const row = assignmentRows.get(reminder.employeeKey);
      if (!employee || !row) {
        continue;
      }
      pushNotification(context, {
        userId: employee.id,
        type: reminder.type,
        title:
          reminder.type === "deadline_overdue"
            ? "Task overdue"
            : "Task deadline approaching",
        message:
          reminder.type === "deadline_overdue"
            ? `Task "${task.title}" passed its deadline at ${definition.currentDeadline.toISOString()}.`
            : `Task "${task.title}" is due at ${definition.currentDeadline.toISOString()}.`,
        resourceType: "assignment",
        resourceId: row.id,
        dedupeKey: `seed:${definition.key}:deadline:${reminder.dedupeSuffix}`,
        createdAt: reminder.createdAt,
      });
    }
  }

  return { taskIdByKey, assignmentByTaskEmployee };
}

async function seedDailyReports(
  tx: Tx,
  context: SeedContext,
  definitions: DailyReportSeed[],
  assignmentByTaskEmployee: Map<string, AssignmentRow>,
): Promise<number> {
  const { base } = context;
  const demoEmployeeIds = DEMO_USERS.map((definition) =>
    base.userByKey.get(definition.key),
  )
    .filter((row): row is UserRow => Boolean(row))
    .map((row) => row.id);

  const existingReports = await tx
    .select({
      employeeId: dailyReports.employeeId,
      reportDate: dailyReports.reportDate,
    })
    .from(dailyReports);
  const employeesWithExistingReports = new Set(
    existingReports
      .filter((row) => demoEmployeeIds.includes(row.employeeId))
      .map((row) => row.employeeId),
  );

  let createdReports = 0;
  for (const definition of definitions) {
    const employee = base.userByKey.get(definition.employeeKey);
    if (!employee) {
      throw new Error(`Missing daily report employee ${definition.employeeKey}`);
    }
    if (employeesWithExistingReports.has(employee.id)) {
      continue;
    }

    const reportDate = dateOnly(
      new Date(context.now.getTime() - definition.daysAgo * DAY_MS),
    );
    const latestVersion = [...definition.versions].sort(
      (a, b) => b.version - a.version,
    )[0];
    if (!latestVersion) {
      continue;
    }
    const status = !latestVersion.submittedAt
      ? "draft"
      : (latestVersion.review?.decision ?? "submitted");

    const createdAt = definition.versions[0]!.createdAt;
    const updatedAt = latestVersion.review
      ? latestVersion.review.reviewedAt
      : (latestVersion.updatedAt ??
        latestVersion.submittedAt ??
        latestVersion.createdAt);

    const [report] = await tx
      .insert(dailyReports)
      .values({
        employeeId: employee.id,
        reportDate,
        status,
        createdAt,
        updatedAt,
      })
      .returning();
    if (!report) {
      throw new Error("Failed to seed daily report");
    }
    createdReports += 1;

    const supervisorKey = `supervisor:${definition.employeeKey.split(":")[1]}`;
    const supervisor = base.userByKey.get(supervisorKey);
    if (!supervisor) {
      throw new Error(`Missing daily report supervisor ${supervisorKey}`);
    }

    for (const version of [...definition.versions].sort(
      (a, b) => a.version - b.version,
    )) {
      const [createdVersion] = await tx
        .insert(dailyReportVersions)
        .values({
          dailyReportId: report.id,
          version: version.version,
          accomplishments: version.accomplishments,
          challenges: version.challenges ?? null,
          outstandingActivities: version.outstandingActivities ?? null,
          remarks: version.remarks ?? null,
          submittedAt: version.submittedAt,
          createdAt: version.createdAt,
          updatedAt: version.submittedAt ?? version.updatedAt ?? version.createdAt,
        })
        .returning();
      if (!createdVersion) {
        throw new Error("Failed to seed daily report version");
      }

      await tx.insert(dailyReportEntries).values(
        definition.entries.map((entry) => {
          const assignment = assignmentByTaskEmployee.get(
            `${entry.taskKey}:${definition.employeeKey}`,
          );
          if (!assignment) {
            throw new Error(
              `Missing assignment ${entry.taskKey}:${definition.employeeKey} for daily report`,
            );
          }
          if (
            assignment.employeeId !== employee.id ||
            assignment.status === "cancelled"
          ) {
            throw new Error(
              `Invalid assignment ${entry.taskKey}:${definition.employeeKey} for daily report`,
            );
          }
          return {
            dailyReportVersionId: createdVersion.id,
            assignmentId: assignment.id,
            activitySummary: entry.activitySummary,
            createdAt: version.createdAt,
          };
        }),
      );

      if (version.submittedAt) {
        pushNotification(context, {
          userId: supervisor.id,
          type: "daily_report_submitted",
          title: "Daily report submitted",
          message: `A daily report for ${reportDate} is awaiting review.`,
          resourceType: "daily_report",
          resourceId: report.id,
          dedupeKey: `seed:${definition.key}:daily:${reportDate}:v${version.version}:submitted`,
          createdAt: version.submittedAt,
        });
      }

      if (version.review) {
        const feedback = version.review.feedback ?? null;
        await tx.insert(reportReviews).values({
          taskReportId: null,
          dailyReportVersionId: createdVersion.id,
          reviewerId: supervisor.id,
          decision: version.review.decision,
          feedback,
          reviewedAt: version.review.reviewedAt,
        });
        pushNotification(context, {
          userId: employee.id,
          type: "daily_report_reviewed",
          title: decisionTitle("Daily report", version.review.decision),
          message: withFeedback(
            `Your daily report for ${reportDate} was ${decisionLabel(version.review.decision)}.`,
            feedback,
          ),
          resourceType: "daily_report",
          resourceId: report.id,
          dedupeKey: `seed:${definition.key}:daily:${reportDate}:v${version.version}:reviewed`,
          createdAt: version.review.reviewedAt,
        });
      }
    }
  }
  return createdReports;
}

async function seedEvaluations(
  tx: Tx,
  context: SeedContext,
): Promise<number> {
  const { base } = context;
  const period = previousCalendarMonth(context.now);
  const existing = await tx
    .select({
      employeeId: performanceEvaluations.employeeId,
      evaluatorId: performanceEvaluations.evaluatorId,
    })
    .from(performanceEvaluations);
  const existingPairs = new Set(
    existing.map((row) => `${row.employeeId}:${row.evaluatorId}`),
  );

  let createdEvaluations = 0;
  let staffIndex = 0;
  for (const definition of DEMO_USERS) {
    if (definition.role !== "staff") {
      continue;
    }
    const employee = base.userByKey.get(definition.key);
    const supervisor = base.userByKey.get(
      `supervisor:${definition.departmentCode.toLowerCase()}`,
    );
    if (!employee || !supervisor) {
      continue;
    }
    const pairKey = `${employee.id}:${supervisor.id}`;
    if (existingPairs.has(pairKey)) {
      continue;
    }
    const rating = EVALUATION_RATINGS[staffIndex % EVALUATION_RATINGS.length]!;
    staffIndex += 1;
    await tx.insert(performanceEvaluations).values({
      employeeId: employee.id,
      evaluatorId: supervisor.id,
      periodStart: period.start,
      periodEnd: period.end,
      workQuality: rating.workQuality,
      reliability: rating.reliability,
      communication: rating.communication,
      initiative: rating.initiative,
      comments: rating.comments,
      ownerIntervention: false,
      createdAt: dayAt(context.now, -5, 10),
      updatedAt: dayAt(context.now, -5, 10),
    });
    existingPairs.add(pairKey);
    createdEvaluations += 1;
  }

  const interventionTarget = base.userByKey.get("staff:log:2");
  if (interventionTarget) {
    const pairKey = `${interventionTarget.id}:${base.admin.id}`;
    if (!existingPairs.has(pairKey)) {
      await tx.insert(performanceEvaluations).values({
        employeeId: interventionTarget.id,
        evaluatorId: base.admin.id,
        periodStart: period.start,
        periodEnd: period.end,
        workQuality: 4,
        reliability: 5,
        communication: 4,
        initiative: 5,
        comments:
          "Owner-level review following cross-department escalation; strong ownership during peak season.",
        ownerIntervention: true,
        createdAt: dayAt(context.now, -4, 10),
        updatedAt: dayAt(context.now, -4, 10),
      });
      existingPairs.add(pairKey);
      createdEvaluations += 1;
    }
  }
  return createdEvaluations;
}

async function main(): Promise<void> {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required to seed the initial super_admin",
    );
  }
  if (adminPassword.length < DEMO_PASSWORD_MIN_LENGTH) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");
  }
  const demoPassword = process.env.SEED_DEMO_PASSWORD || adminPassword;
  if (demoPassword.length < DEMO_PASSWORD_MIN_LENGTH) {
    throw new Error("SEED_DEMO_PASSWORD must be at least 8 characters");
  }

  const now = new Date();
  const adminPasswordHash = await hashPassword(adminPassword);
  const demoPasswordHash =
    demoPassword === adminPassword
      ? adminPasswordHash
      : await hashPassword(demoPassword);

  const summary = await db.transaction(async (tx) => {
    const base = await seedBase(
      tx,
      now,
      adminEmail,
      adminPasswordHash,
      demoPasswordHash,
    );
    const context: SeedContext = {
      now,
      base,
      notificationRows: [],
      historyRows: [],
    };

    const taskDefinitions = defineTasks(now);
    const existingTaskCount = (
      await tx.select({ id: tasks.id }).from(tasks)
    ).length;
    const { assignmentByTaskEmployee } = await seedTasks(
      tx,
      context,
      taskDefinitions,
    );
    const taskCountAfter = (await tx.select({ id: tasks.id }).from(tasks))
      .length;
    const dailyReportsCreated = await seedDailyReports(
      tx,
      context,
      defineDailyReports(now),
      assignmentByTaskEmployee,
    );
    const evaluationsCreated = await seedEvaluations(tx, context);

    if (context.historyRows.length > 0) {
      await tx.insert(taskHistory).values(context.historyRows);
    }
    if (context.notificationRows.length > 0) {
      await tx
        .insert(notifications)
        .values(context.notificationRows)
        .onConflictDoNothing({ target: notifications.dedupeKey });
    }

    const [counts] = await tx
      .select({
        departments: sql<number>`(select count(*)::int from ${departments})`,
        users: sql<number>`(select count(*)::int from ${users})`,
        tasks: sql<number>`(select count(*)::int from ${tasks})`,
        assignments: sql<number>`(select count(*)::int from ${taskAssignments})`,
        dailyReports: sql<number>`(select count(*)::int from ${dailyReports})`,
        timeEntries: sql<number>`(select count(*)::int from ${timeEntries})`,
        evaluations: sql<number>`(select count(*)::int from ${performanceEvaluations})`,
        notifications: sql<number>`(select count(*)::int from ${notifications})`,
      })
      .from(tasks)
      .limit(1);

    return {
      tasksCreated: taskCountAfter - existingTaskCount,
      dailyReportsCreated,
      evaluationsCreated,
      historyRows: context.historyRows.length,
      notifications: context.notificationRows.length,
      counts,
    };
  });

  console.log(
    `Seed complete: ${summary.tasksCreated} tasks added, ${summary.dailyReportsCreated} daily reports added, ${summary.evaluationsCreated} evaluations added, ${summary.historyRows} history entries and ${summary.notifications} notifications staged.`,
  );
  if (summary.counts) {
    console.log(
      `Database totals -> departments: ${summary.counts.departments}, users: ${summary.counts.users}, tasks: ${summary.counts.tasks}, assignments: ${summary.counts.assignments}, daily reports: ${summary.counts.dailyReports}, time entries: ${summary.counts.timeEntries}, evaluations: ${summary.counts.evaluations}, notifications: ${summary.counts.notifications}.`,
    );
  }
}

try {
  await main();
} finally {
  await closeDatabase();
}
