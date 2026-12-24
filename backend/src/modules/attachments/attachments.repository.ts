import { asc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  attachments,
  dailyReports,
  dailyReportVersions,
  departments,
  taskAssignments,
  taskReports,
  tasks,
  users,
} from "../../db/schema/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { AttachmentAccessContext } from "../auth/auth.policies.js";
import {
  attachmentAlreadyLinked,
  attachmentNotFound,
  attachmentNotOwned,
} from "../tasks/task-errors.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type AttachmentRow = typeof attachments.$inferSelect;

export interface AttachmentMetadata {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: Date;
}

export function toAttachmentMetadata(
  attachment: AttachmentRow,
): AttachmentMetadata {
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    fileSize: attachment.fileSize,
    uploadedBy: attachment.uploadedBy,
    createdAt: attachment.createdAt,
  };
}

function assertUniqueAttachmentIds(attachmentIds: string[]): void {
  if (new Set(attachmentIds).size !== attachmentIds.length) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Duplicate attachment ids are not allowed",
    );
  }
}

export async function linkAttachmentsToTaskReport(
  tx: Transaction,
  taskReportId: string,
  actorId: string,
  attachmentIds: string[],
): Promise<AttachmentRow[]> {
  if (attachmentIds.length === 0) {
    return [];
  }

  assertUniqueAttachmentIds(attachmentIds);

  const rows = await tx
    .select()
    .from(attachments)
    .where(inArray(attachments.id, attachmentIds))
    .orderBy(asc(attachments.id))
    .for("update");

  if (rows.length !== attachmentIds.length) {
    throw attachmentNotFound();
  }

  for (const row of rows) {
    if (row.uploadedBy !== actorId) {
      throw attachmentNotOwned();
    }
    if (row.taskReportId !== null || row.dailyReportVersionId !== null) {
      throw attachmentAlreadyLinked();
    }
  }

  return tx
    .update(attachments)
    .set({ taskReportId })
    .where(inArray(attachments.id, attachmentIds))
    .returning();
}

export async function linkAttachmentsToDailyReportVersion(
  tx: Transaction,
  dailyReportVersionId: string,
  actorId: string,
  attachmentIds: string[],
): Promise<AttachmentRow[]> {
  if (attachmentIds.length === 0) {
    return [];
  }

  assertUniqueAttachmentIds(attachmentIds);

  const rows = await tx
    .select()
    .from(attachments)
    .where(inArray(attachments.id, attachmentIds))
    .orderBy(asc(attachments.id))
    .for("update");

  if (rows.length !== attachmentIds.length) {
    throw attachmentNotFound();
  }

  for (const row of rows) {
    if (row.uploadedBy !== actorId) {
      throw attachmentNotOwned();
    }
    if (row.taskReportId !== null || row.dailyReportVersionId !== null) {
      throw attachmentAlreadyLinked();
    }
  }

  return tx
    .update(attachments)
    .set({ dailyReportVersionId })
    .where(inArray(attachments.id, attachmentIds))
    .returning();
}

export async function replaceDailyReportVersionAttachments(
  tx: Transaction,
  dailyReportVersionId: string,
  actorId: string,
  attachmentIds: string[],
): Promise<AttachmentRow[]> {
  assertUniqueAttachmentIds(attachmentIds);

  const current = await tx
    .select()
    .from(attachments)
    .where(eq(attachments.dailyReportVersionId, dailyReportVersionId))
    .orderBy(asc(attachments.id))
    .for("update");

  const requested =
    attachmentIds.length > 0
      ? await tx
          .select()
          .from(attachments)
          .where(inArray(attachments.id, attachmentIds))
          .orderBy(asc(attachments.id))
          .for("update")
      : [];

  if (requested.length !== attachmentIds.length) {
    throw attachmentNotFound();
  }

  for (const row of requested) {
    if (row.uploadedBy !== actorId) {
      throw attachmentNotOwned();
    }
    if (row.taskReportId !== null) {
      throw attachmentAlreadyLinked();
    }
    if (
      row.dailyReportVersionId !== null &&
      row.dailyReportVersionId !== dailyReportVersionId
    ) {
      throw attachmentAlreadyLinked();
    }
  }

  const keepIds = new Set(attachmentIds);
  const detachIds = current
    .filter((row) => !keepIds.has(row.id))
    .map((row) => row.id);

  if (detachIds.length > 0) {
    await tx
      .update(attachments)
      .set({ dailyReportVersionId: null })
      .where(inArray(attachments.id, detachIds));
  }

  const linkIds = requested
    .filter((row) => row.dailyReportVersionId === null)
    .map((row) => row.id);

  if (linkIds.length > 0) {
    await tx
      .update(attachments)
      .set({ dailyReportVersionId })
      .where(inArray(attachments.id, linkIds));
  }

  return tx
    .select()
    .from(attachments)
    .where(eq(attachments.dailyReportVersionId, dailyReportVersionId))
    .orderBy(asc(attachments.id));
}

export async function loadAttachmentsByDailyReportVersionIds(
  versionIds: string[],
): Promise<Map<string, AttachmentMetadata[]>> {
  const attachmentsByVersion = new Map<string, AttachmentMetadata[]>();
  if (versionIds.length === 0) {
    return attachmentsByVersion;
  }

  const rows = await db
    .select()
    .from(attachments)
    .where(inArray(attachments.dailyReportVersionId, versionIds))
    .orderBy(asc(attachments.createdAt), asc(attachments.id));

  for (const row of rows) {
    if (!row.dailyReportVersionId) {
      continue;
    }
    const metadata = toAttachmentMetadata(row);
    const existing = attachmentsByVersion.get(row.dailyReportVersionId);
    if (existing) {
      existing.push(metadata);
    } else {
      attachmentsByVersion.set(row.dailyReportVersionId, [metadata]);
    }
  }

  return attachmentsByVersion;
}

export interface CreateAttachmentRecord {
  uploadedBy: string;
  fileName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
}

export async function createAttachment(
  record: CreateAttachmentRecord,
): Promise<AttachmentRow> {
  const [row] = await db.insert(attachments).values(record).returning();
  if (!row) {
    throw new Error("Failed to create attachment");
  }
  return row;
}

export async function findAttachmentById(
  id: string,
): Promise<AttachmentRow | undefined> {
  const [row] = await db
    .select()
    .from(attachments)
    .where(eq(attachments.id, id))
    .limit(1);
  return row;
}

export type DeleteAttachmentOutcome =
  | { type: "ok"; attachment: AttachmentRow }
  | { type: "not_found" }
  | { type: "not_owned" }
  | { type: "linked" };

export async function deleteUnlinkedAttachment(input: {
  id: string;
  actorId: string;
}): Promise<DeleteAttachmentOutcome> {
  return db.transaction(async (tx): Promise<DeleteAttachmentOutcome> => {
    const [row] = await tx
      .select()
      .from(attachments)
      .where(eq(attachments.id, input.id))
      .for("update")
      .limit(1);

    if (!row) {
      return { type: "not_found" };
    }
    if (row.uploadedBy !== input.actorId) {
      return { type: "not_owned" };
    }
    if (row.taskReportId !== null || row.dailyReportVersionId !== null) {
      return { type: "linked" };
    }

    await tx.delete(attachments).where(eq(attachments.id, row.id));
    return { type: "ok", attachment: row };
  });
}

export async function loadAttachmentAccessContext(
  attachment: AttachmentRow,
): Promise<AttachmentAccessContext> {
  if (attachment.taskReportId !== null) {
    const [row] = await db
      .select({
        taskCreatedBy: tasks.createdBy,
        assignmentEmployeeId: taskAssignments.employeeId,
      })
      .from(taskReports)
      .innerJoin(
        taskAssignments,
        eq(taskReports.assignmentId, taskAssignments.id),
      )
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .where(eq(taskReports.id, attachment.taskReportId))
      .limit(1);

    if (!row) {
      return {};
    }

    return {
      task: {
        createdBy: row.taskCreatedBy,
        assigneeIds: [row.assignmentEmployeeId],
      },
      reportAssignment: { employeeId: row.assignmentEmployeeId },
    };
  }

  if (attachment.dailyReportVersionId !== null) {
    const [row] = await db
      .select({
        employeeId: dailyReports.employeeId,
        employeeDepartmentId: users.departmentId,
        departmentManagerId: departments.managerId,
      })
      .from(dailyReportVersions)
      .innerJoin(
        dailyReports,
        eq(dailyReportVersions.dailyReportId, dailyReports.id),
      )
      .innerJoin(users, eq(dailyReports.employeeId, users.id))
      .leftJoin(departments, eq(users.departmentId, departments.id))
      .where(eq(dailyReportVersions.id, attachment.dailyReportVersionId))
      .limit(1);

    if (!row) {
      return {};
    }

    return {
      dailyReport: {
        employeeId: row.employeeId,
        employeeDepartmentId: row.employeeDepartmentId,
        departmentManagerId: row.departmentManagerId,
      },
    };
  }

  return {};
}
