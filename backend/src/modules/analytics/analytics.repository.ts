import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type {
  AssignmentStatus,
  TaskPriority,
} from "../../db/schema/enums.js";
import {
  reportReviews,
  taskAssignments,
  taskReports,
  tasks,
  timeEntries,
  users,
} from "../../db/schema/index.js";

export type AnalyticsEntityScope =
  | { type: "company" }
  | { type: "department"; departmentId: string | null }
  | { type: "employee"; employeeId: string }
  | { type: "employees"; employeeIds: string[] };

export interface AnalyticsQueryContext {
  start: Date;
  endExclusive: Date;
  now: Date;
}

export interface ReviewMetrics {
  approved: number;
  rejected: number;
  changesRequested: number;
  total: number;
}

export interface PerformanceMetrics {
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  completionRate: number | null;
  tasksOverdue: number;
  taskReportsSubmitted: number;
  reviews: ReviewMetrics;
  approvalRate: number | null;
  timeLoggedSeconds: number;
  averageCompletedDurationSeconds: number | null;
}

export interface TaskPriorityMetrics {
  priority: TaskPriority;
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  tasksOverdue: number;
  completionRate: number | null;
}

export interface AssignmentStatusCount {
  status: Exclude<AssignmentStatus, "cancelled">;
  count: number;
}

interface AssignmentCounts {
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  tasksOverdue: number;
}

function isScopeEmpty(scope: AnalyticsEntityScope): boolean {
  return (
    (scope.type === "department" && scope.departmentId === null) ||
    (scope.type === "employees" && scope.employeeIds.length === 0)
  );
}

function scopeConditions(scope: AnalyticsEntityScope): SQL[] {
  switch (scope.type) {
    case "company":
      return [];
    case "department":
      return scope.departmentId === null
        ? [sql`false`]
        : [eq(users.departmentId, scope.departmentId)];
    case "employee":
      return [eq(users.id, scope.employeeId)];
    case "employees":
      return scope.employeeIds.length === 0
        ? [sql`false`]
        : [inArray(users.id, scope.employeeIds)];
  }
}

function assignmentAggregateSelection(now: Date) {
  return {
    tasksAssigned: sql<number>`cast(count(*) as int)`,
    tasksCompleted: sql<number>`cast(count(*) filter (where ${taskAssignments.status} = 'completed') as int)`,
    tasksInProgress: sql<number>`cast(count(*) filter (where ${taskAssignments.status} <> 'completed') as int)`,
    tasksOverdue: sql<number>`cast(count(*) filter (where (${taskAssignments.status} = 'completed' and ${taskAssignments.completedAt} > ${tasks.currentDeadline}) or (${taskAssignments.status} <> 'completed' and ${tasks.currentDeadline} < ${now})) as int)`,
  };
}

function cohortConditions(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): SQL[] {
  return [
    isNull(users.deletedAt),
    ne(taskAssignments.status, "cancelled"),
    gte(taskAssignments.assignedAt, context.start),
    lt(taskAssignments.assignedAt, context.endExclusive),
    ...scopeConditions(scope),
  ];
}

function ratio(numerator: number, denominator: number): number | null {
  if (denominator === 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 10000) / 10000;
}

export function createEmptyMetrics(): PerformanceMetrics {
  return {
    tasksAssigned: 0,
    tasksCompleted: 0,
    tasksInProgress: 0,
    completionRate: null,
    tasksOverdue: 0,
    taskReportsSubmitted: 0,
    reviews: {
      approved: 0,
      rejected: 0,
      changesRequested: 0,
      total: 0,
    },
    approvalRate: null,
    timeLoggedSeconds: 0,
    averageCompletedDurationSeconds: null,
  };
}

function buildMetrics(
  counts: AssignmentCounts,
  taskReportsSubmitted: number,
  reviews: ReviewMetrics,
  timeLoggedSeconds: number,
  completedDurationSeconds: number,
): PerformanceMetrics {
  const averageCompletedDurationSeconds =
    counts.tasksCompleted === 0
      ? null
      : Math.round(completedDurationSeconds / counts.tasksCompleted);

  return {
    tasksAssigned: counts.tasksAssigned,
    tasksCompleted: counts.tasksCompleted,
    tasksInProgress: counts.tasksInProgress,
    completionRate: ratio(counts.tasksCompleted, counts.tasksAssigned),
    tasksOverdue: counts.tasksOverdue,
    taskReportsSubmitted,
    reviews,
    approvalRate: ratio(reviews.approved, reviews.total),
    timeLoggedSeconds: Math.round(timeLoggedSeconds),
    averageCompletedDurationSeconds,
  };
}

function toReviewMetrics(
  rows: readonly { decision: string; count: number }[],
): ReviewMetrics {
  let approved = 0;
  let rejected = 0;
  let changesRequested = 0;
  for (const row of rows) {
    if (row.decision === "approved") approved += row.count;
    if (row.decision === "rejected") rejected += row.count;
    if (row.decision === "changes_requested") {
      changesRequested += row.count;
    }
  }
  return {
    approved,
    rejected,
    changesRequested,
    total: approved + rejected + changesRequested,
  };
}

interface AggregateTimeRow {
  seconds: number;
}

async function selectAssignmentAggregate(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<AssignmentCounts> {
  const [row] = await db
    .select(assignmentAggregateSelection(context.now))
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(and(...cohortConditions(scope, context)));

  return (
    row ?? {
      tasksAssigned: 0,
      tasksCompleted: 0,
      tasksInProgress: 0,
      tasksOverdue: 0,
    }
  );
}

async function selectTaskReportsSubmitted(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(taskReports)
    .innerJoin(users, eq(taskReports.submittedBy, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        gte(taskReports.submittedAt, context.start),
        lt(taskReports.submittedAt, context.endExclusive),
        ...scopeConditions(scope),
      ),
    );

  return row?.count ?? 0;
}

async function selectReviewMetrics(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<ReviewMetrics> {
  const rows = await db
    .select({
      decision: reportReviews.decision,
      count: sql<number>`cast(count(*) as int)`,
    })
    .from(reportReviews)
    .innerJoin(taskReports, eq(reportReviews.taskReportId, taskReports.id))
    .innerJoin(users, eq(taskReports.submittedBy, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        gte(reportReviews.reviewedAt, context.start),
        lt(reportReviews.reviewedAt, context.endExclusive),
        ...scopeConditions(scope),
      ),
    )
    .groupBy(reportReviews.decision);

  return toReviewMetrics(rows);
}

async function selectTimeLoggedSeconds(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<number> {
  const { start, endExclusive, now } = context;
  const [row] = await db
    .select({
      seconds: sql<number>`cast(coalesce(sum(greatest(floor(extract(epoch from (least(coalesce(${timeEntries.endedAt}, ${now}), ${endExclusive}) - greatest(${timeEntries.startedAt}, ${start})))), 0)), 0) as double precision)`,
    })
    .from(timeEntries)
    .innerJoin(users, eq(timeEntries.employeeId, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        lt(timeEntries.startedAt, endExclusive),
        sql`coalesce(${timeEntries.endedAt}, ${now}) > ${start}`,
        ...scopeConditions(scope),
      ),
    );

  return row?.seconds ?? 0;
}

async function selectCompletedDurationSeconds(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<number> {
  const [row] = await db
    .select({
      seconds: sql<number>`cast(coalesce(sum(extract(epoch from (${timeEntries.endedAt} - ${timeEntries.startedAt}))), 0) as double precision)`,
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .innerJoin(timeEntries, eq(timeEntries.assignmentId, taskAssignments.id))
    .where(
      and(
        ...cohortConditions(scope, context),
        eq(taskAssignments.status, "completed"),
        isNotNull(timeEntries.endedAt),
      ),
    );

  return row?.seconds ?? 0;
}

export async function getAggregateMetrics(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<PerformanceMetrics> {
  if (isScopeEmpty(scope)) {
    return createEmptyMetrics();
  }

  const [assignmentCounts, taskReportsSubmitted, reviews, timeLoggedSeconds, completedDurationSeconds] =
    await Promise.all([
      selectAssignmentAggregate(scope, context),
      selectTaskReportsSubmitted(scope, context),
      selectReviewMetrics(scope, context),
      selectTimeLoggedSeconds(scope, context),
      selectCompletedDurationSeconds(scope, context),
    ]);

  return buildMetrics(
    assignmentCounts,
    taskReportsSubmitted,
    reviews,
    timeLoggedSeconds,
    completedDurationSeconds,
  );
}

interface GroupedAssignmentRow extends AssignmentCounts {
  employeeId: string;
}

interface GroupedCountRow {
  employeeId: string;
  count: number;
}

interface GroupedReviewRow extends GroupedCountRow {
  decision: string;
}

interface GroupedTimeRow {
  employeeId: string;
  seconds: number;
}

export async function getMetricsByEmployee(
  employeeIds: readonly string[],
  context: AnalyticsQueryContext,
): Promise<Map<string, PerformanceMetrics>> {
  const result = new Map<string, PerformanceMetrics>();
  if (employeeIds.length === 0) {
    return result;
  }

  for (const employeeId of employeeIds) {
    result.set(employeeId, createEmptyMetrics());
  }

  const scope: AnalyticsEntityScope = {
    type: "employees",
    employeeIds: [...employeeIds],
  };
  const { start, endExclusive, now } = context;

  const assignmentPromise = db
    .select({
      employeeId: taskAssignments.employeeId,
      ...assignmentAggregateSelection(now),
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(and(...cohortConditions(scope, context)))
    .groupBy(taskAssignments.employeeId) as Promise<GroupedAssignmentRow[]>;

  const reportsPromise = db
    .select({
      employeeId: taskReports.submittedBy,
      count: sql<number>`cast(count(*) as int)`,
    })
    .from(taskReports)
    .innerJoin(users, eq(taskReports.submittedBy, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        gte(taskReports.submittedAt, start),
        lt(taskReports.submittedAt, endExclusive),
        ...scopeConditions(scope),
      ),
    )
    .groupBy(taskReports.submittedBy) as Promise<GroupedCountRow[]>;

  const reviewsPromise = db
    .select({
      employeeId: taskReports.submittedBy,
      decision: reportReviews.decision,
      count: sql<number>`cast(count(*) as int)`,
    })
    .from(reportReviews)
    .innerJoin(taskReports, eq(reportReviews.taskReportId, taskReports.id))
    .innerJoin(users, eq(taskReports.submittedBy, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        gte(reportReviews.reviewedAt, start),
        lt(reportReviews.reviewedAt, endExclusive),
        ...scopeConditions(scope),
      ),
    )
    .groupBy(taskReports.submittedBy, reportReviews.decision) as Promise<
    GroupedReviewRow[]
  >;

  const timePromise = db
    .select({
      employeeId: timeEntries.employeeId,
      seconds: sql<number>`cast(coalesce(sum(greatest(floor(extract(epoch from (least(coalesce(${timeEntries.endedAt}, ${now}), ${endExclusive}) - greatest(${timeEntries.startedAt}, ${start})))), 0)), 0) as double precision)`,
    })
    .from(timeEntries)
    .innerJoin(users, eq(timeEntries.employeeId, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        lt(timeEntries.startedAt, endExclusive),
        sql`coalesce(${timeEntries.endedAt}, ${now}) > ${start}`,
        ...scopeConditions(scope),
      ),
    )
    .groupBy(timeEntries.employeeId) as Promise<GroupedTimeRow[]>;

  const durationPromise = db
    .select({
      employeeId: taskAssignments.employeeId,
      seconds: sql<number>`cast(coalesce(sum(extract(epoch from (${timeEntries.endedAt} - ${timeEntries.startedAt}))), 0) as double precision)`,
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .innerJoin(timeEntries, eq(timeEntries.assignmentId, taskAssignments.id))
    .where(
      and(
        ...cohortConditions(scope, context),
        eq(taskAssignments.status, "completed"),
        isNotNull(timeEntries.endedAt),
      ),
    )
    .groupBy(taskAssignments.employeeId) as Promise<
    { employeeId: string; seconds: number }[]
  >;

  const [
    assignmentRows,
    reportRows,
    reviewRows,
    timeRows,
    durationRows,
  ] = await Promise.all([
    assignmentPromise,
    reportsPromise,
    reviewsPromise,
    timePromise,
    durationPromise,
  ]);

  const reportsByEmployee = new Map(
    reportRows.map((row) => [row.employeeId, row.count]),
  );
  const timeByEmployee = new Map(
    timeRows.map((row) => [row.employeeId, row.seconds]),
  );
  const durationByEmployee = new Map(
    durationRows.map((row) => [row.employeeId, row.seconds]),
  );
  const reviewsByEmployee = new Map<string, { decision: string; count: number }[]>();
  for (const row of reviewRows) {
    const list = reviewsByEmployee.get(row.employeeId) ?? [];
    list.push({ decision: row.decision, count: row.count });
    reviewsByEmployee.set(row.employeeId, list);
  }

  const assignmentsByEmployee = new Map(
    assignmentRows.map((row) => [row.employeeId, row]),
  );

  for (const employeeId of employeeIds) {
    const counts = assignmentsByEmployee.get(employeeId) ?? {
      tasksAssigned: 0,
      tasksCompleted: 0,
      tasksInProgress: 0,
      tasksOverdue: 0,
    };
    result.set(
      employeeId,
      buildMetrics(
        counts,
        reportsByEmployee.get(employeeId) ?? 0,
        toReviewMetrics(reviewsByEmployee.get(employeeId) ?? []),
        timeByEmployee.get(employeeId) ?? 0,
        durationByEmployee.get(employeeId) ?? 0,
      ),
    );
  }

  return result;
}

interface GroupedPriorityRow extends AssignmentCounts {
  priority: TaskPriority;
}

export async function getPriorityBreakdown(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<TaskPriorityMetrics[]> {
  if (isScopeEmpty(scope)) {
    return [];
  }

  const rows = await db
    .select({
      priority: tasks.priority,
      ...assignmentAggregateSelection(context.now),
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(and(...cohortConditions(scope, context)))
    .groupBy(tasks.priority);

  return (rows as GroupedPriorityRow[]).map((row) => ({
    priority: row.priority,
    tasksAssigned: row.tasksAssigned,
    tasksCompleted: row.tasksCompleted,
    tasksInProgress: row.tasksInProgress,
    tasksOverdue: row.tasksOverdue,
    completionRate: ratio(row.tasksCompleted, row.tasksAssigned),
  }));
}

interface GroupedStatusRow {
  status: AssignmentStatus;
  count: number;
}

export async function getAssignmentStatusBreakdown(
  scope: AnalyticsEntityScope,
  context: AnalyticsQueryContext,
): Promise<GroupedStatusRow[]> {
  if (isScopeEmpty(scope)) {
    return [];
  }

  const rows = await db
    .select({
      status: taskAssignments.status,
      count: sql<number>`cast(count(*) as int)`,
    })
    .from(taskAssignments)
    .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
    .innerJoin(users, eq(taskAssignments.employeeId, users.id))
    .where(and(...cohortConditions(scope, context)))
    .groupBy(taskAssignments.status);

  return rows.filter(
    (row): row is GroupedStatusRow => row.status !== "cancelled",
  );
}
