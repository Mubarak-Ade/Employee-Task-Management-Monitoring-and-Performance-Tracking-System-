import {
  and,
  asc,
  eq,
  ilike,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import { departments } from "../../db/schema/index.js";

export type DepartmentRow = typeof departments.$inferSelect;
export type PublicDepartment = DepartmentRow;

export type DepartmentViewScope =
  | { type: "all" }
  | { type: "department"; departmentId: string | null };

export interface ListDepartmentsFilters {
  scope: DepartmentViewScope;
  isActive?: boolean;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateDepartmentRecord {
  name: string;
  code: string;
  description: string | null;
  managerId: string | null;
  isActive: boolean;
}

export type UpdateDepartmentRecord = Partial<
  Pick<
    DepartmentRow,
    "name" | "code" | "description" | "managerId" | "isActive"
  >
>;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function listDepartments(
  filters: ListDepartmentsFilters,
): Promise<{ departments: PublicDepartment[]; total: number }> {
  if (
    filters.scope.type === "department" &&
    filters.scope.departmentId === null
  ) {
    return { departments: [], total: 0 };
  }

  const conditions: SQL[] = [];

  if (
    filters.scope.type === "department" &&
    filters.scope.departmentId !== null
  ) {
    conditions.push(eq(departments.id, filters.scope.departmentId));
  }

  if (filters.isActive !== undefined) {
    conditions.push(eq(departments.isActive, filters.isActive));
  }

  if (filters.search !== undefined) {
    const pattern = `%${escapeLike(filters.search)}%`;
    const searchCondition = or(
      ilike(departments.name, pattern),
      ilike(departments.code, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`cast(count(*) as int)` })
    .from(departments)
    .where(whereClause);

  const rows = await db
    .select()
    .from(departments)
    .where(whereClause)
    .orderBy(asc(departments.name), asc(departments.id))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);

  return { departments: rows, total: countRow?.total ?? 0 };
}

export async function findDepartmentById(
  id: string,
): Promise<PublicDepartment | undefined> {
  const rows = await db
    .select()
    .from(departments)
    .where(eq(departments.id, id))
    .limit(1);

  return rows[0];
}

export async function findDepartmentByName(
  name: string,
): Promise<{ id: string } | undefined> {
  const rows = await db
    .select({ id: departments.id })
    .from(departments)
    .where(eq(departments.name, name))
    .limit(1);

  return rows[0];
}

export async function findDepartmentByCode(
  code: string,
): Promise<{ id: string } | undefined> {
  const rows = await db
    .select({ id: departments.id })
    .from(departments)
    .where(eq(departments.code, code))
    .limit(1);

  return rows[0];
}

export async function findDepartmentByManagerId(
  managerId: string,
): Promise<PublicDepartment | undefined> {
  const rows = await db
    .select()
    .from(departments)
    .where(eq(departments.managerId, managerId))
    .limit(1);

  return rows[0];
}

export async function createDepartment(
  input: CreateDepartmentRecord,
): Promise<PublicDepartment> {
  const [created] = await db.insert(departments).values(input).returning();

  if (!created) {
    throw new Error("Failed to create department");
  }

  return created;
}

export async function updateDepartment(
  id: string,
  changes: UpdateDepartmentRecord,
): Promise<PublicDepartment | undefined> {
  const [updated] = await db
    .update(departments)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(departments.id, id))
    .returning();

  return updated;
}
