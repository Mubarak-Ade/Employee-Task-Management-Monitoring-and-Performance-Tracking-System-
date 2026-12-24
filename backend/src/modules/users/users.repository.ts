import {
  and,
  asc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "../../db/index.js";
import type { UserRole } from "../../db/schema/enums.js";
import { users } from "../../db/schema/index.js";

export type UserRow = typeof users.$inferSelect;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface PublicUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
  hasPassword: boolean;
  invitationPending: boolean;
  invitationExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const publicUserSelection = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  email: users.email,
  role: users.role,
  departmentId: users.departmentId,
  isActive: users.isActive,
  hasPassword: sql<boolean>`("users"."password_hash" is not null)`,
  invitationPending: sql<boolean>`exists (
    select 1 from "account_tokens"
    where "account_tokens"."user_id" = "users"."id"
      and "account_tokens"."type" = 'invitation'
      and "account_tokens"."used_at" is null
      and "account_tokens"."revoked_at" is null
      and "account_tokens"."expires_at" > now()
  )`,
  invitationExpiresAt: sql<Date | null>`(
    select max("account_tokens"."expires_at") from "account_tokens"
    where "account_tokens"."user_id" = "users"."id"
      and "account_tokens"."type" = 'invitation'
      and "account_tokens"."used_at" is null
      and "account_tokens"."revoked_at" is null
      and "account_tokens"."expires_at" > now()
  )`,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
} as const;

export type UserViewScope =
  | { type: "all" }
  | { type: "department"; departmentId: string | null }
  | { type: "self"; userId: string };

export interface ListUsersFilters {
  scope: UserViewScope;
  departmentId?: string;
  role?: UserRole;
  isActive?: boolean;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateUserRecord {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string | null;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
}

export type UpdateUserRecord = Partial<
  Pick<
    UserRow,
    | "firstName"
    | "lastName"
    | "email"
    | "passwordHash"
    | "role"
    | "departmentId"
    | "isActive"
  >
>;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function listUsers(
  filters: ListUsersFilters,
): Promise<{ users: PublicUser[]; total: number }> {
  const scope = filters.scope;

  if (scope.type === "department" && scope.departmentId === null) {
    return { users: [], total: 0 };
  }

  const conditions: SQL[] = [isNull(users.deletedAt)];

  if (scope.type === "department" && scope.departmentId !== null) {
    conditions.push(eq(users.departmentId, scope.departmentId));
  } else if (scope.type === "self") {
    conditions.push(eq(users.id, scope.userId));
  }

  if (filters.departmentId !== undefined) {
    conditions.push(eq(users.departmentId, filters.departmentId));
  }

  if (filters.role !== undefined) {
    conditions.push(eq(users.role, filters.role));
  }

  if (filters.isActive !== undefined) {
    conditions.push(eq(users.isActive, filters.isActive));
  }

  if (filters.search !== undefined) {
    const pattern = `%${escapeLike(filters.search)}%`;
    const searchCondition = or(
      ilike(users.firstName, pattern),
      ilike(users.lastName, pattern),
      ilike(users.email, pattern),
      sql`concat(${users.firstName}, ' ', ${users.lastName}) ilike ${pattern}`,
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const whereClause = and(...conditions);

  const [countRow] = await db
    .select({ total: sql<number>`cast(count(*) as int)` })
    .from(users)
    .where(whereClause);

  const rows = await db
    .select(publicUserSelection)
    .from(users)
    .where(whereClause)
    .orderBy(asc(users.lastName), asc(users.firstName), asc(users.id))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);

  return { users: rows, total: countRow?.total ?? 0 };
}

export async function findUserById(id: string): Promise<PublicUser | undefined> {
  const rows = await db
    .select(publicUserSelection)
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1);

  return rows[0];
}

export async function findUsersByIds(ids: string[]): Promise<PublicUser[]> {
  if (ids.length === 0) {
    return [];
  }

  return db
    .select(publicUserSelection)
    .from(users)
    .where(and(inArray(users.id, ids), isNull(users.deletedAt)));
}

export async function findUserByEmailAny(
  email: string,
): Promise<{ id: string } | undefined> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return rows[0];
}

export async function createUser(
  input: CreateUserRecord,
  tx?: Transaction,
): Promise<PublicUser> {
  const [created] = tx
    ? await tx.insert(users).values(input).returning(publicUserSelection)
    : await db.insert(users).values(input).returning(publicUserSelection);

  if (!created) {
    throw new Error("Failed to create user");
  }

  return created;
}

export async function updateUser(
  id: string,
  changes: UpdateUserRecord,
): Promise<PublicUser | undefined> {
  const [updated] = await db
    .update(users)
    .set({ ...changes, updatedAt: new Date() })
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .returning(publicUserSelection);

  return updated;
}
