import { asc, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../../db/index.js";
import type { UserRole } from "../../db/schema/enums.js";
import { performanceEvaluations, users } from "../../db/schema/index.js";

export type EvaluationRow = typeof performanceEvaluations.$inferSelect;

export interface EvaluationEvaluator {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
}

export interface EvaluationView {
  id: string;
  employeeId: string;
  evaluatorId: string;
  evaluator: EvaluationEvaluator;
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string | null;
  ownerIntervention: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EvaluationWithEmployeeDepartment {
  evaluation: EvaluationView;
  employeeDepartmentId: string | null;
}

export type EvaluationUpdateRecord = Partial<
  Pick<
    EvaluationRow,
    | "periodStart"
    | "periodEnd"
    | "workQuality"
    | "reliability"
    | "communication"
    | "initiative"
    | "comments"
  >
>;

export type CreateEvaluationRecord = Pick<
  EvaluationRow,
  | "employeeId"
  | "evaluatorId"
  | "periodStart"
  | "periodEnd"
  | "workQuality"
  | "reliability"
  | "communication"
  | "initiative"
  | "comments"
  | "ownerIntervention"
>;

const evaluatorUser = alias(users, "evaluation_evaluator");
const employeeUser = alias(users, "evaluation_employee");

const evaluationViewSelection = {
  id: performanceEvaluations.id,
  employeeId: performanceEvaluations.employeeId,
  evaluatorId: performanceEvaluations.evaluatorId,
  periodStart: performanceEvaluations.periodStart,
  periodEnd: performanceEvaluations.periodEnd,
  workQuality: performanceEvaluations.workQuality,
  reliability: performanceEvaluations.reliability,
  communication: performanceEvaluations.communication,
  initiative: performanceEvaluations.initiative,
  comments: performanceEvaluations.comments,
  ownerIntervention: performanceEvaluations.ownerIntervention,
  createdAt: performanceEvaluations.createdAt,
  updatedAt: performanceEvaluations.updatedAt,
  evaluatorFirstName: evaluatorUser.firstName,
  evaluatorLastName: evaluatorUser.lastName,
  evaluatorEmail: evaluatorUser.email,
  evaluatorRole: evaluatorUser.role,
} as const;

interface EvaluationViewSelectionRow {
  id: string;
  employeeId: string;
  evaluatorId: string;
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string | null;
  ownerIntervention: boolean;
  createdAt: Date;
  updatedAt: Date;
  evaluatorFirstName: string;
  evaluatorLastName: string;
  evaluatorEmail: string;
  evaluatorRole: UserRole;
}

function mapEvaluationRow(row: EvaluationViewSelectionRow): EvaluationView {
  return {
    id: row.id,
    employeeId: row.employeeId,
    evaluatorId: row.evaluatorId,
    evaluator: {
      id: row.evaluatorId,
      firstName: row.evaluatorFirstName,
      lastName: row.evaluatorLastName,
      email: row.evaluatorEmail,
      role: row.evaluatorRole,
    },
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    workQuality: row.workQuality,
    reliability: row.reliability,
    communication: row.communication,
    initiative: row.initiative,
    comments: row.comments,
    ownerIntervention: row.ownerIntervention,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listEvaluationsForEmployee(input: {
  employeeId: string;
  page: number;
  limit: number;
}): Promise<{ evaluations: EvaluationView[]; total: number }> {
  const whereClause = eq(performanceEvaluations.employeeId, input.employeeId);

  const [countRows, rows] = await Promise.all([
    db
      .select({ total: sql<number>`cast(count(*) as int)` })
      .from(performanceEvaluations)
      .where(whereClause),
    db
      .select(evaluationViewSelection)
      .from(performanceEvaluations)
      .innerJoin(
        evaluatorUser,
        eq(performanceEvaluations.evaluatorId, evaluatorUser.id),
      )
      .where(whereClause)
      .orderBy(
        desc(performanceEvaluations.periodStart),
        desc(performanceEvaluations.periodEnd),
        desc(performanceEvaluations.createdAt),
        asc(performanceEvaluations.id),
      )
      .limit(input.limit)
      .offset((input.page - 1) * input.limit),
  ]);

  return {
    evaluations: rows.map(mapEvaluationRow),
    total: countRows[0]?.total ?? 0,
  };
}

export async function findEvaluationById(
  id: string,
): Promise<EvaluationWithEmployeeDepartment | undefined> {
  const [row] = await db
    .select({
      ...evaluationViewSelection,
      employeeDepartmentId: employeeUser.departmentId,
    })
    .from(performanceEvaluations)
    .innerJoin(
      evaluatorUser,
      eq(performanceEvaluations.evaluatorId, evaluatorUser.id),
    )
    .innerJoin(
      employeeUser,
      eq(performanceEvaluations.employeeId, employeeUser.id),
    )
    .where(eq(performanceEvaluations.id, id))
    .limit(1);

  if (!row) {
    return undefined;
  }

  const { employeeDepartmentId, ...viewRow } = row;
  return {
    evaluation: mapEvaluationRow(viewRow),
    employeeDepartmentId,
  };
}

export async function findEvaluationRecordById(
  id: string,
): Promise<EvaluationRow | undefined> {
  const [row] = await db
    .select()
    .from(performanceEvaluations)
    .where(eq(performanceEvaluations.id, id))
    .limit(1);
  return row;
}

export async function createEvaluation(
  input: CreateEvaluationRecord,
): Promise<EvaluationRow> {
  const [created] = await db
    .insert(performanceEvaluations)
    .values(input)
    .returning();

  if (!created) {
    throw new Error("Failed to create performance evaluation");
  }

  return created;
}

export async function updateEvaluation(
  id: string,
  changes: EvaluationUpdateRecord,
): Promise<EvaluationRow | undefined> {
  const [updated] = await db
    .update(performanceEvaluations)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(performanceEvaluations.id, id))
    .returning();
  return updated;
}

export async function deleteEvaluation(id: string): Promise<boolean> {
  const [deleted] = await db
    .delete(performanceEvaluations)
    .where(eq(performanceEvaluations.id, id))
    .returning({ id: performanceEvaluations.id });
  return deleted !== undefined;
}
