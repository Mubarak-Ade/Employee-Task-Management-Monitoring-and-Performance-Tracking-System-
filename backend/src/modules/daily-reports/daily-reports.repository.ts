import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type {
  DailyReportStatus,
  ReviewDecision,
} from "../../db/schema/enums.js";
import {
  dailyReportEntries,
  dailyReports,
  dailyReportVersions,
  departments,
  reportReviews,
  taskAssignments,
  users,
} from "../../db/schema/index.js";
import { getUniqueViolationConstraint } from "../../shared/utils/postgres-errors.js";
import {
  linkAttachmentsToDailyReportVersion,
  loadAttachmentsByDailyReportVersionIds,
  replaceDailyReportVersionAttachments,
  type AttachmentMetadata,
} from "../attachments/attachments.repository.js";
import { invalidDailyReportAssignment } from "../tasks/task-errors.js";
import {
  notifyDailyReportReviewed,
  notifyDailyReportSubmitted,
} from "../notifications/notification-events.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type DailyReportRow = typeof dailyReports.$inferSelect;
export type DailyReportVersionRow = typeof dailyReportVersions.$inferSelect;
export type DailyReportEntryRow = typeof dailyReportEntries.$inferSelect;

export interface DailyReportEntryInput {
  assignmentId: string;
  activitySummary: string;
}

export interface DailyReportEmployeeView {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  departmentId: string | null;
}

export interface DailyReportEntryView {
  id: string;
  assignmentId: string;
  activitySummary: string;
  createdAt: Date;
}

export interface DailyReportReviewView {
  id: string;
  dailyReportVersionId: string;
  version: number;
  reviewerId: string;
  reviewer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  decision: ReviewDecision;
  feedback: string | null;
  reviewedAt: Date;
}

export interface DailyReportVersionView {
  id: string;
  version: number;
  accomplishments: string;
  challenges: string | null;
  outstandingActivities: string | null;
  remarks: string | null;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  reviewState: "draft" | "pending" | ReviewDecision;
  entries: DailyReportEntryView[];
  reviews: DailyReportReviewView[];
  attachments: AttachmentMetadata[];
}

export interface DailyReportDetailView {
  id: string;
  employeeId: string;
  employee: DailyReportEmployeeView;
  reportDate: string;
  status: DailyReportStatus;
  createdAt: Date;
  updatedAt: Date;
  versions: DailyReportVersionView[];
}

export interface DailyReportVersionSummaryView {
  id: string;
  version: number;
  accomplishments: string;
  challenges: string | null;
  outstandingActivities: string | null;
  remarks: string | null;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DailyReportListItem {
  id: string;
  employeeId: string;
  employee: DailyReportEmployeeView;
  reportDate: string;
  status: DailyReportStatus;
  createdAt: Date;
  updatedAt: Date;
  latestVersion: DailyReportVersionSummaryView | null;
  latestReview: DailyReportReviewView | null;
}

export interface DailyReportContext {
  id: string;
  employeeId: string;
  reportDate: string;
  status: DailyReportStatus;
  createdAt: Date;
  updatedAt: Date;
  employeeDepartmentId: string | null;
  departmentManagerId: string | null;
}

export type DailyReportScope =
  | { type: "all" }
  | { type: "department_manager"; managerId: string }
  | { type: "own"; employeeId: string };

export interface ListDailyReportsParams {
  scope: DailyReportScope;
  reportDateFrom?: string;
  reportDateTo?: string;
  employeeId?: string;
  status?: DailyReportStatus;
  page: number;
  limit: number;
}

export interface ListDailyReportsResult {
  items: DailyReportListItem[];
  total: number;
}

export interface CreateDailyReportInput {
  actorId: string;
  reportDate: string;
  accomplishments?: string;
  challenges?: string | null;
  outstandingActivities?: string | null;
  remarks?: string | null;
  entries?: DailyReportEntryInput[];
  attachmentIds: string[];
}

export type CreateDailyReportOutcome =
  | { type: "ok"; reportId: string }
  | { type: "draft_exists" }
  | { type: "report_pending" }
  | { type: "already_approved" };

export interface UpdateDailyReportInput {
  reportId: string;
  actorId: string;
  accomplishments?: string;
  challenges?: string | null;
  outstandingActivities?: string | null;
  remarks?: string | null;
  entries?: DailyReportEntryInput[];
  attachmentIds?: string[];
}

export type UpdateDailyReportOutcome =
  | { type: "ok" }
  | { type: "not_found" }
  | { type: "forbidden" }
  | { type: "not_draft" };

export interface SubmitDailyReportInput {
  reportId: string;
  actorId: string;
}

export type SubmitDailyReportOutcome =
  | { type: "ok" }
  | { type: "not_found" }
  | { type: "forbidden" }
  | { type: "not_draft" }
  | { type: "pending_review" }
  | { type: "already_approved" }
  | { type: "accomplishments_required" };

export interface ReviewDailyReportInput {
  reportId: string;
  actorId: string;
  decision: ReviewDecision;
  feedback: string | null;
}

export type ReviewDailyReportOutcome =
  | { type: "ok" }
  | { type: "not_found" }
  | { type: "not_submitted" }
  | { type: "already_reviewed" }
  | { type: "already_approved" };

async function validateEntryAssignments(
  tx: Transaction,
  actorId: string,
  entries: DailyReportEntryInput[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }

  const ids = entries.map((entry) => entry.assignmentId);
  if (new Set(ids).size !== ids.length) {
    throw invalidDailyReportAssignment();
  }

  const rows = await tx
    .select({
      id: taskAssignments.id,
      employeeId: taskAssignments.employeeId,
      status: taskAssignments.status,
    })
    .from(taskAssignments)
    .where(inArray(taskAssignments.id, ids));

  if (rows.length !== ids.length) {
    throw invalidDailyReportAssignment();
  }

  for (const row of rows) {
    if (row.employeeId !== actorId || row.status === "cancelled") {
      throw invalidDailyReportAssignment();
    }
  }
}

async function loadEntriesForVersion(
  tx: Transaction,
  versionId: string,
): Promise<DailyReportEntryInput[]> {
  const rows = await tx
    .select({
      assignmentId: dailyReportEntries.assignmentId,
      activitySummary: dailyReportEntries.activitySummary,
    })
    .from(dailyReportEntries)
    .where(eq(dailyReportEntries.dailyReportVersionId, versionId))
    .orderBy(
      asc(dailyReportEntries.createdAt),
      asc(dailyReportEntries.id),
    );

  return rows.map((row) => ({
    assignmentId: row.assignmentId,
    activitySummary: row.activitySummary,
  }));
}

async function insertEntries(
  tx: Transaction,
  versionId: string,
  entries: DailyReportEntryInput[],
  now: Date,
): Promise<void> {
  if (entries.length === 0) {
    return;
  }

  await tx.insert(dailyReportEntries).values(
    entries.map((entry) => ({
      dailyReportVersionId: versionId,
      assignmentId: entry.assignmentId,
      activitySummary: entry.activitySummary,
      createdAt: now,
    })),
  );
}

export async function createDailyReport(
  input: CreateDailyReportInput,
): Promise<CreateDailyReportOutcome> {
  try {
    return await db.transaction(
      async (tx): Promise<CreateDailyReportOutcome> => {
        const [existing] = await tx
          .select()
          .from(dailyReports)
          .where(
            and(
              eq(dailyReports.employeeId, input.actorId),
              eq(dailyReports.reportDate, input.reportDate),
            ),
          )
          .for("update")
          .limit(1);

        const now = new Date();

        if (!existing) {
          const entries = input.entries ?? [];
          await validateEntryAssignments(tx, input.actorId, entries);

          const [created] = await tx
            .insert(dailyReports)
            .values({
              employeeId: input.actorId,
              reportDate: input.reportDate,
              status: "draft",
              createdAt: now,
              updatedAt: now,
            })
            .returning();

          if (!created) {
            throw new Error("Failed to create daily report");
          }

          const [version] = await tx
            .insert(dailyReportVersions)
            .values({
              dailyReportId: created.id,
              version: 1,
              accomplishments: input.accomplishments ?? "",
              challenges: input.challenges ?? null,
              outstandingActivities: input.outstandingActivities ?? null,
              remarks: input.remarks ?? null,
              submittedAt: null,
              createdAt: now,
              updatedAt: now,
            })
            .returning();

          if (!version) {
            throw new Error("Failed to create daily report version");
          }

          await insertEntries(tx, version.id, entries, now);

          if (input.attachmentIds.length > 0) {
            await linkAttachmentsToDailyReportVersion(
              tx,
              version.id,
              input.actorId,
              input.attachmentIds,
            );
          }

          return { type: "ok", reportId: created.id };
        }

        const versions = await tx
          .select()
          .from(dailyReportVersions)
          .where(eq(dailyReportVersions.dailyReportId, existing.id))
          .orderBy(desc(dailyReportVersions.version));

        if (versions.some((version) => version.submittedAt === null)) {
          return { type: "draft_exists" };
        }

        if (existing.status === "submitted") {
          return { type: "report_pending" };
        }

        if (existing.status === "approved") {
          return { type: "already_approved" };
        }

        const latest = versions[0];

        let entries: DailyReportEntryInput[];
        if (input.entries !== undefined) {
          await validateEntryAssignments(tx, input.actorId, input.entries);
          entries = input.entries;
        } else if (latest) {
          entries = await loadEntriesForVersion(tx, latest.id);
        } else {
          entries = [];
        }

        const nextVersion = (latest?.version ?? 0) + 1;

        const [draft] = await tx
          .insert(dailyReportVersions)
          .values({
            dailyReportId: existing.id,
            version: nextVersion,
            accomplishments:
              input.accomplishments !== undefined
                ? input.accomplishments
                : (latest?.accomplishments ?? ""),
            challenges:
              input.challenges !== undefined
                ? input.challenges
                : (latest?.challenges ?? null),
            outstandingActivities:
              input.outstandingActivities !== undefined
                ? input.outstandingActivities
                : (latest?.outstandingActivities ?? null),
            remarks:
              input.remarks !== undefined
                ? input.remarks
                : (latest?.remarks ?? null),
            submittedAt: null,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        if (!draft) {
          throw new Error("Failed to create daily report revision draft");
        }

        await insertEntries(tx, draft.id, entries, now);

        if (input.attachmentIds.length > 0) {
          await linkAttachmentsToDailyReportVersion(
            tx,
            draft.id,
            input.actorId,
            input.attachmentIds,
          );
        }

        await tx
          .update(dailyReports)
          .set({ status: "draft", updatedAt: now })
          .where(eq(dailyReports.id, existing.id));

        return { type: "ok", reportId: existing.id };
      },
    );
  } catch (err) {
    const constraint = getUniqueViolationConstraint(err);
    if (
      constraint === "daily_reports_employee_date_unique_idx" ||
      constraint === "daily_report_versions_draft_idx" ||
      constraint === "daily_report_versions_report_version_idx"
    ) {
      return { type: "draft_exists" };
    }
    throw err;
  }
}

export async function updateDailyReport(
  input: UpdateDailyReportInput,
): Promise<UpdateDailyReportOutcome> {
  return db.transaction(async (tx): Promise<UpdateDailyReportOutcome> => {
    const [report] = await tx
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, input.reportId))
      .for("update")
      .limit(1);

    if (!report) {
      return { type: "not_found" };
    }

    if (report.employeeId !== input.actorId) {
      return { type: "forbidden" };
    }

    const [draft] = await tx
      .select()
      .from(dailyReportVersions)
      .where(
        and(
          eq(dailyReportVersions.dailyReportId, report.id),
          isNull(dailyReportVersions.submittedAt),
        ),
      )
      .for("update")
      .limit(1);

    if (!draft) {
      return { type: "not_draft" };
    }

    if (input.entries !== undefined) {
      await validateEntryAssignments(tx, input.actorId, input.entries);
    }

    const now = new Date();
    const versionUpdate: Partial<typeof dailyReportVersions.$inferInsert> = {
      updatedAt: now,
    };

    if (input.accomplishments !== undefined) {
      versionUpdate.accomplishments = input.accomplishments;
    }
    if (input.challenges !== undefined) {
      versionUpdate.challenges = input.challenges;
    }
    if (input.outstandingActivities !== undefined) {
      versionUpdate.outstandingActivities = input.outstandingActivities;
    }
    if (input.remarks !== undefined) {
      versionUpdate.remarks = input.remarks;
    }

    await tx
      .update(dailyReportVersions)
      .set(versionUpdate)
      .where(eq(dailyReportVersions.id, draft.id));

    if (input.entries !== undefined) {
      await tx
        .delete(dailyReportEntries)
        .where(eq(dailyReportEntries.dailyReportVersionId, draft.id));
      await insertEntries(tx, draft.id, input.entries, now);
    }

    if (input.attachmentIds !== undefined) {
      await replaceDailyReportVersionAttachments(
        tx,
        draft.id,
        input.actorId,
        input.attachmentIds,
      );
    }

    await tx
      .update(dailyReports)
      .set({ updatedAt: now })
      .where(eq(dailyReports.id, report.id));

    return { type: "ok" };
  });
}

export async function submitDailyReport(
  input: SubmitDailyReportInput,
): Promise<SubmitDailyReportOutcome> {
  return db.transaction(async (tx): Promise<SubmitDailyReportOutcome> => {
    const [report] = await tx
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, input.reportId))
      .for("update")
      .limit(1);

    if (!report) {
      return { type: "not_found" };
    }

    if (report.employeeId !== input.actorId) {
      return { type: "forbidden" };
    }

    const [draft] = await tx
      .select()
      .from(dailyReportVersions)
      .where(
        and(
          eq(dailyReportVersions.dailyReportId, report.id),
          isNull(dailyReportVersions.submittedAt),
        ),
      )
      .for("update")
      .limit(1);

    if (!draft) {
      if (report.status === "submitted") {
        return { type: "pending_review" };
      }
      if (report.status === "approved") {
        return { type: "already_approved" };
      }
      return { type: "not_draft" };
    }

    if (draft.accomplishments.trim().length === 0) {
      return { type: "accomplishments_required" };
    }

    const now = new Date();

    await tx
      .update(dailyReportVersions)
      .set({ submittedAt: now, updatedAt: now })
      .where(eq(dailyReportVersions.id, draft.id));

    await tx
      .update(dailyReports)
      .set({ status: "submitted", updatedAt: now })
      .where(eq(dailyReports.id, report.id));

    await notifyDailyReportSubmitted(tx, {
      reportId: report.id,
      employeeId: report.employeeId,
      actorId: input.actorId,
      reportDate: report.reportDate,
    });

    return { type: "ok" };
  });
}

export async function reviewDailyReport(
  input: ReviewDailyReportInput,
): Promise<ReviewDailyReportOutcome> {
  return db.transaction(async (tx): Promise<ReviewDailyReportOutcome> => {
    const [report] = await tx
      .select()
      .from(dailyReports)
      .where(eq(dailyReports.id, input.reportId))
      .for("update")
      .limit(1);

    if (!report) {
      return { type: "not_found" };
    }

    if (report.status === "approved") {
      return { type: "already_approved" };
    }

    const [latest] = await tx
      .select()
      .from(dailyReportVersions)
      .where(eq(dailyReportVersions.dailyReportId, report.id))
      .orderBy(desc(dailyReportVersions.version))
      .for("update")
      .limit(1);

    if (!latest || latest.submittedAt === null) {
      return { type: "not_submitted" };
    }

    const [existingReview] = await tx
      .select()
      .from(reportReviews)
      .where(eq(reportReviews.dailyReportVersionId, latest.id))
      .limit(1);

    if (existingReview) {
      if (existingReview.decision === "approved") {
        return { type: "already_approved" };
      }
      return { type: "already_reviewed" };
    }

    const now = new Date();

    const [review] = await tx
      .insert(reportReviews)
      .values({
        taskReportId: null,
        dailyReportVersionId: latest.id,
        reviewerId: input.actorId,
        decision: input.decision,
        feedback: input.feedback,
        reviewedAt: now,
      })
      .returning();

    if (!review) {
      throw new Error("Failed to create daily report review");
    }

    await tx
      .update(dailyReports)
      .set({ status: input.decision, updatedAt: now })
      .where(eq(dailyReports.id, report.id));

    await notifyDailyReportReviewed(tx, {
      reportId: report.id,
      employeeId: report.employeeId,
      reportDate: report.reportDate,
      decision: input.decision,
      feedback: input.feedback,
    });

    return { type: "ok" };
  });
}

export async function findDailyReportContextById(
  id: string,
): Promise<DailyReportContext | undefined> {
  const [row] = await db
    .select({
      id: dailyReports.id,
      employeeId: dailyReports.employeeId,
      reportDate: dailyReports.reportDate,
      status: dailyReports.status,
      createdAt: dailyReports.createdAt,
      updatedAt: dailyReports.updatedAt,
      employeeDepartmentId: users.departmentId,
      departmentManagerId: departments.managerId,
    })
    .from(dailyReports)
    .innerJoin(users, eq(dailyReports.employeeId, users.id))
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(eq(dailyReports.id, id))
    .limit(1);

  return row;
}

export async function getDailyReportDetailView(
  id: string,
): Promise<DailyReportDetailView | undefined> {
  const [row] = await db
    .select({
      id: dailyReports.id,
      employeeId: dailyReports.employeeId,
      reportDate: dailyReports.reportDate,
      status: dailyReports.status,
      createdAt: dailyReports.createdAt,
      updatedAt: dailyReports.updatedAt,
      employee: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        departmentId: users.departmentId,
      },
    })
    .from(dailyReports)
    .innerJoin(users, eq(dailyReports.employeeId, users.id))
    .where(eq(dailyReports.id, id))
    .limit(1);

  if (!row) {
    return undefined;
  }

  const versions = await db
    .select()
    .from(dailyReportVersions)
    .where(eq(dailyReportVersions.dailyReportId, id))
    .orderBy(asc(dailyReportVersions.version));

  if (versions.length === 0) {
    return { ...row, versions: [] };
  }

  const versionIds = versions.map((version) => version.id);
  const versionNumberById = new Map(
    versions.map((version) => [version.id, version.version]),
  );

  const [entryRows, reviewRows, attachmentsByVersion] = await Promise.all([
    db
      .select()
      .from(dailyReportEntries)
      .where(inArray(dailyReportEntries.dailyReportVersionId, versionIds))
      .orderBy(
        asc(dailyReportEntries.createdAt),
        asc(dailyReportEntries.id),
      ),
    db
      .select({
        id: reportReviews.id,
        dailyReportVersionId: reportReviews.dailyReportVersionId,
        reviewerId: reportReviews.reviewerId,
        decision: reportReviews.decision,
        feedback: reportReviews.feedback,
        reviewedAt: reportReviews.reviewedAt,
        reviewer: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        },
      })
      .from(reportReviews)
      .innerJoin(users, eq(reportReviews.reviewerId, users.id))
      .where(inArray(reportReviews.dailyReportVersionId, versionIds))
      .orderBy(asc(reportReviews.reviewedAt), asc(reportReviews.id)),
    loadAttachmentsByDailyReportVersionIds(versionIds),
  ]);

  const entriesByVersion = new Map<string, DailyReportEntryView[]>();
  for (const entry of entryRows) {
    const view: DailyReportEntryView = {
      id: entry.id,
      assignmentId: entry.assignmentId,
      activitySummary: entry.activitySummary,
      createdAt: entry.createdAt,
    };
    const existing = entriesByVersion.get(entry.dailyReportVersionId);
    if (existing) {
      existing.push(view);
    } else {
      entriesByVersion.set(entry.dailyReportVersionId, [view]);
    }
  }

  const reviewsByVersion = new Map<string, DailyReportReviewView[]>();
  for (const row of reviewRows) {
    if (!row.dailyReportVersionId) {
      continue;
    }
    const view: DailyReportReviewView = {
      id: row.id,
      dailyReportVersionId: row.dailyReportVersionId,
      version: versionNumberById.get(row.dailyReportVersionId) ?? 0,
      reviewerId: row.reviewerId,
      reviewer: row.reviewer,
      decision: row.decision,
      feedback: row.feedback,
      reviewedAt: row.reviewedAt,
    };
    const existing = reviewsByVersion.get(row.dailyReportVersionId);
    if (existing) {
      existing.push(view);
    } else {
      reviewsByVersion.set(row.dailyReportVersionId, [view]);
    }
  }

  const versionViews: DailyReportVersionView[] = versions.map((version) => {
    const reviews = reviewsByVersion.get(version.id) ?? [];
    const firstReview = reviews[0];
    const reviewState: "draft" | "pending" | ReviewDecision =
      version.submittedAt === null
        ? "draft"
        : firstReview
          ? firstReview.decision
          : "pending";

    return {
      id: version.id,
      version: version.version,
      accomplishments: version.accomplishments,
      challenges: version.challenges,
      outstandingActivities: version.outstandingActivities,
      remarks: version.remarks,
      submittedAt: version.submittedAt,
      createdAt: version.createdAt,
      updatedAt: version.updatedAt,
      reviewState,
      entries: entriesByVersion.get(version.id) ?? [],
      reviews,
      attachments: attachmentsByVersion.get(version.id) ?? [],
    };
  });

  return { ...row, versions: versionViews };
}

export async function listDailyReports(
  params: ListDailyReportsParams,
): Promise<ListDailyReportsResult> {
  const conditions: SQL[] = [];

  if (params.scope.type === "own") {
    conditions.push(eq(dailyReports.employeeId, params.scope.employeeId));
  } else if (params.scope.type === "department_manager") {
    conditions.push(eq(departments.managerId, params.scope.managerId));
  }

  if (params.employeeId) {
    conditions.push(eq(dailyReports.employeeId, params.employeeId));
  }
  if (params.status) {
    conditions.push(eq(dailyReports.status, params.status));
  }
  if (params.reportDateFrom) {
    conditions.push(gte(dailyReports.reportDate, params.reportDateFrom));
  }
  if (params.reportDateTo) {
    conditions.push(lte(dailyReports.reportDate, params.reportDateTo));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: dailyReports.id,
      employeeId: dailyReports.employeeId,
      reportDate: dailyReports.reportDate,
      status: dailyReports.status,
      createdAt: dailyReports.createdAt,
      updatedAt: dailyReports.updatedAt,
      employee: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        departmentId: users.departmentId,
      },
    })
    .from(dailyReports)
    .innerJoin(users, eq(dailyReports.employeeId, users.id))
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(whereClause)
    .orderBy(
      desc(dailyReports.reportDate),
      desc(dailyReports.createdAt),
      desc(dailyReports.id),
    )
    .limit(params.limit)
    .offset((params.page - 1) * params.limit);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(dailyReports)
    .innerJoin(users, eq(dailyReports.employeeId, users.id))
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(whereClause);

  const total = Number(countRow?.total ?? 0);

  if (rows.length === 0) {
    return { items: [], total };
  }

  const reportIds = rows.map((row) => row.id);
  const versionRows = await db
    .select()
    .from(dailyReportVersions)
    .where(inArray(dailyReportVersions.dailyReportId, reportIds))
    .orderBy(
      asc(dailyReportVersions.dailyReportId),
      asc(dailyReportVersions.version),
    );

  const latestByReport = new Map<string, DailyReportVersionRow>();
  for (const version of versionRows) {
    latestByReport.set(version.dailyReportId, version);
  }

  const latestVersions = [...latestByReport.values()];
  const latestVersionIds = latestVersions.map((version) => version.id);
  const versionNumberById = new Map(
    latestVersions.map((version) => [version.id, version.version]),
  );

  const reviewRows =
    latestVersionIds.length > 0
      ? await db
          .select({
            id: reportReviews.id,
            dailyReportVersionId: reportReviews.dailyReportVersionId,
            reviewerId: reportReviews.reviewerId,
            decision: reportReviews.decision,
            feedback: reportReviews.feedback,
            reviewedAt: reportReviews.reviewedAt,
            reviewer: {
              id: users.id,
              firstName: users.firstName,
              lastName: users.lastName,
              email: users.email,
            },
          })
          .from(reportReviews)
          .innerJoin(users, eq(reportReviews.reviewerId, users.id))
          .where(inArray(reportReviews.dailyReportVersionId, latestVersionIds))
      : [];

  const reviewByVersion = new Map<string, DailyReportReviewView>();
  for (const row of reviewRows) {
    if (!row.dailyReportVersionId) {
      continue;
    }
    reviewByVersion.set(row.dailyReportVersionId, {
      id: row.id,
      dailyReportVersionId: row.dailyReportVersionId,
      version: versionNumberById.get(row.dailyReportVersionId) ?? 0,
      reviewerId: row.reviewerId,
      reviewer: row.reviewer,
      decision: row.decision,
      feedback: row.feedback,
      reviewedAt: row.reviewedAt,
    });
  }

  const items: DailyReportListItem[] = rows.map((row) => {
    const latest = latestByReport.get(row.id) ?? null;
    const latestVersion: DailyReportVersionSummaryView | null = latest
      ? {
          id: latest.id,
          version: latest.version,
          accomplishments: latest.accomplishments,
          challenges: latest.challenges,
          outstandingActivities: latest.outstandingActivities,
          remarks: latest.remarks,
          submittedAt: latest.submittedAt,
          createdAt: latest.createdAt,
          updatedAt: latest.updatedAt,
        }
      : null;

    return {
      ...row,
      latestVersion,
      latestReview: latest ? (reviewByVersion.get(latest.id) ?? null) : null,
    };
  });

  return { items, total };
}

export async function listDailyReportReviews(
  reportId: string,
): Promise<DailyReportReviewView[]> {
  const rows = await db
    .select({
      id: reportReviews.id,
      dailyReportVersionId: reportReviews.dailyReportVersionId,
      version: dailyReportVersions.version,
      reviewerId: reportReviews.reviewerId,
      decision: reportReviews.decision,
      feedback: reportReviews.feedback,
      reviewedAt: reportReviews.reviewedAt,
      reviewer: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      },
    })
    .from(reportReviews)
    .innerJoin(
      dailyReportVersions,
      eq(reportReviews.dailyReportVersionId, dailyReportVersions.id),
    )
    .innerJoin(users, eq(reportReviews.reviewerId, users.id))
    .where(eq(dailyReportVersions.dailyReportId, reportId))
    .orderBy(
      asc(dailyReportVersions.version),
      asc(reportReviews.reviewedAt),
    );

  const reviews: DailyReportReviewView[] = [];
  for (const row of rows) {
    if (!row.dailyReportVersionId) {
      continue;
    }
    reviews.push({
      id: row.id,
      dailyReportVersionId: row.dailyReportVersionId,
      version: row.version,
      reviewerId: row.reviewerId,
      reviewer: row.reviewer,
      decision: row.decision,
      feedback: row.feedback,
      reviewedAt: row.reviewedAt,
    });
  }
  return reviews;
}
