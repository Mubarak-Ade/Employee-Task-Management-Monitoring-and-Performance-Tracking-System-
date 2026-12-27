import path from "node:path";
import { readdir, readFile, rm } from "node:fs/promises";
import request from "supertest";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app/app.js";
import { env } from "../../src/app/config/env.js";
import { db, pool } from "../../src/db/index.js";
import {
  attachments,
  departments,
  users,
} from "../../src/db/schema/index.js";
import { hashPassword } from "../../src/modules/auth/auth.password.js";
import {
  CloudinaryFileStorage,
  createFileStorage,
  LocalFileStorage,
  setFileStorageForTests,
  type CloudinaryClient,
  type CloudinaryStorageConfig,
  type FileStorage,
} from "../../src/modules/attachments/storage.js";
import {
  bearer,
  createTestDepartment,
  createTestUser,
  loginAs,
  TEST_PASSWORD,
  truncateOrganizationTables,
} from "../helpers/fixtures.js";

const app = createApp();
const DAY_MS = 24 * 60 * 60 * 1000;
const UPLOAD_DIR = path.resolve(process.cwd(), ".uploads-test");

const PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);
const PNG_BUFFER = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489",
  "hex",
);
const GIF_BUFFER = Buffer.from("GIF89a01000100", "binary");
const TEXT_BUFFER = Buffer.from("plain text, not a supported attachment");

let deptA: typeof departments.$inferSelect;
let deptB: typeof departments.$inferSelect;
let superAdmin: typeof users.$inferSelect;
let supervisorA: typeof users.$inferSelect;
let supervisorB: typeof users.$inferSelect;
let supervisorNonManager: typeof users.$inferSelect;
let staffA1: typeof users.$inferSelect;
let staffA2: typeof users.$inferSelect;
let staffB1: typeof users.$inferSelect;

let tokens: {
  superAdmin: string;
  supervisorA: string;
  supervisorB: string;
  supervisorNonManager: string;
  staffA1: string;
  staffA2: string;
  staffB1: string;
};

function utcDate(offsetDays = 0): string {
  const now = new Date();
  const date = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + offsetDays,
    ),
  );
  return date.toISOString().slice(0, 10);
}

function futureDeadline(days = 7): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function uploadFile(
  token: string,
  buffer: Buffer,
  filename = "evidence.pdf",
  contentType = "application/pdf",
  fieldName = "file",
) {
  return request(app)
    .post("/api/v1/attachments")
    .set("Authorization", bearer(token))
    .attach(fieldName, buffer, { filename, contentType });
}

function getAttachment(token: string, id: string) {
  return request(app)
    .get(`/api/v1/attachments/${id}`)
    .set("Authorization", bearer(token));
}

function downloadAttachment(token: string, id: string) {
  return request(app)
    .get(`/api/v1/attachments/${id}/download`)
    .set("Authorization", bearer(token))
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      res.on("end", () => callback(null, Buffer.concat(chunks)));
    });
}

function deleteAttachment(token: string, id: string) {
  return request(app)
    .delete(`/api/v1/attachments/${id}`)
    .set("Authorization", bearer(token));
}

async function uploadAndGetId(
  token: string,
  buffer = PDF_BUFFER,
  filename = "evidence.pdf",
): Promise<string> {
  const response = await uploadFile(token, buffer, filename);
  expect(response.status).toBe(201);
  return response.body.data.id as string;
}

async function createAssignment(
  supervisorToken: string,
  employeeId: string,
): Promise<{ taskId: string; assignmentId: string }> {
  const response = await request(app)
    .post("/api/v1/tasks")
    .set("Authorization", bearer(supervisorToken))
    .send({
      title: "Attachment evidence task",
      description: "Task used for attachment linking tests",
      priority: "medium",
      responsibilityMode: "individual",
      deadline: futureDeadline(),
      assignments: [{ employeeId }],
    });
  expect(response.status).toBe(201);
  return {
    taskId: response.body.data.id as string,
    assignmentId: response.body.data.assignments[0].id as string,
  };
}

function startAssignment(token: string, assignmentId: string) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/start`)
    .set("Authorization", bearer(token));
}

function submitTaskReport(
  token: string,
  assignmentId: string,
  attachmentIds?: string[],
) {
  return request(app)
    .post(`/api/v1/assignments/${assignmentId}/reports`)
    .set("Authorization", bearer(token))
    .send({
      workPerformed: "Completed task work with evidence",
      accomplishments: "Evidence attached",
      ...(attachmentIds !== undefined ? { attachmentIds } : {}),
    });
}

function listTaskReports(token: string, assignmentId: string) {
  return request(app)
    .get(`/api/v1/assignments/${assignmentId}/reports`)
    .set("Authorization", bearer(token));
}

function createDailyReport(token: string, body: Record<string, unknown>) {
  return request(app)
    .post("/api/v1/daily-reports")
    .set("Authorization", bearer(token))
    .send(body);
}

function updateDailyReport(
  token: string,
  id: string,
  body: Record<string, unknown>,
) {
  return request(app)
    .patch(`/api/v1/daily-reports/${id}`)
    .set("Authorization", bearer(token))
    .send(body);
}

function submitDailyReport(token: string, id: string) {
  return request(app)
    .post(`/api/v1/daily-reports/${id}/submit`)
    .set("Authorization", bearer(token));
}

function getDailyReport(token: string, id: string) {
  return request(app)
    .get(`/api/v1/daily-reports/${id}`)
    .set("Authorization", bearer(token));
}

async function listStoredAttachmentFiles(): Promise<string[]> {
  try {
    return await readdir(path.join(UPLOAD_DIR, "attachments"));
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }
}

beforeAll(async () => {
  await truncateOrganizationTables();

  deptA = await createTestDepartment("Department A", "DEPA");
  deptB = await createTestDepartment("Department B", "DEPB");
  const passwordHash = await hashPassword(TEST_PASSWORD);

  superAdmin = await createTestUser({
    passwordHash,
    firstName: "Super",
    lastName: "Admin",
    email: "attach-superadmin@example.com",
    role: "super_admin",
    departmentId: null,
  });
  supervisorA = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Alpha",
    email: "attach-supervisor-a@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  supervisorB = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "Bravo",
    email: "attach-supervisor-b@example.com",
    role: "supervisor",
    departmentId: deptB.id,
  });
  supervisorNonManager = await createTestUser({
    passwordHash,
    firstName: "Supervisor",
    lastName: "NonManager",
    email: "attach-supervisor-nm@example.com",
    role: "supervisor",
    departmentId: deptA.id,
  });
  staffA1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha One",
    email: "attach-staff-a1@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffA2 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Alpha Two",
    email: "attach-staff-a2@example.com",
    role: "staff",
    departmentId: deptA.id,
  });
  staffB1 = await createTestUser({
    passwordHash,
    firstName: "Staff",
    lastName: "Bravo One",
    email: "attach-staff-b1@example.com",
    role: "staff",
    departmentId: deptB.id,
  });

  await db
    .update(departments)
    .set({ managerId: supervisorA.id })
    .where(eq(departments.id, deptA.id));
  await db
    .update(departments)
    .set({ managerId: supervisorB.id })
    .where(eq(departments.id, deptB.id));

  tokens = {
    superAdmin: (await loginAs(app, superAdmin.email)).accessToken,
    supervisorA: (await loginAs(app, supervisorA.email)).accessToken,
    supervisorB: (await loginAs(app, supervisorB.email)).accessToken,
    supervisorNonManager: (await loginAs(app, supervisorNonManager.email))
      .accessToken,
    staffA1: (await loginAs(app, staffA1.email)).accessToken,
    staffA2: (await loginAs(app, staffA2.email)).accessToken,
    staffB1: (await loginAs(app, staffB1.email)).accessToken,
  };
});

beforeEach(async () => {
  await rm(UPLOAD_DIR, { recursive: true, force: true });
  await pool.query(
    "TRUNCATE TABLE attachments, report_reviews, daily_report_entries, daily_report_versions, daily_reports, task_reports, time_adjustments, time_entries, reassignment_requests, task_history, task_assignments, tasks RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  setFileStorageForTests(null);
  await rm(UPLOAD_DIR, { recursive: true, force: true });
  await truncateOrganizationTables();
  await pool.end();
});

describe("attachment upload validation and metadata", () => {
  it("uploads a valid file with sanitized metadata and rejects invalid files and unauthorized uploaders", async () => {
    const uploaded = await uploadFile(
      tokens.staffA1,
      PDF_BUFFER,
      "../../evil/report.pdf",
      "application/octet-stream",
    );
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.data).toMatchObject({
      fileName: "report.pdf",
      mimeType: "application/pdf",
      fileSize: PDF_BUFFER.byteLength,
      uploadedBy: staffA1.id,
    });
    expect(typeof uploaded.body.data.id).toBe("string");
    expect(typeof uploaded.body.data.createdAt).toBe("string");
    expect(uploaded.body.data).not.toHaveProperty("storageKey");
    expect(JSON.stringify(uploaded.body.data)).not.toContain("attachments/");

    const metadata = await getAttachment(tokens.staffA1, uploaded.body.data.id);
    expect(metadata.status).toBe(200);
    expect(metadata.body.data).toEqual(uploaded.body.data);
    expect(metadata.body.data).not.toHaveProperty("storageKey");

    const storedFiles = await listStoredAttachmentFiles();
    expect(storedFiles).toHaveLength(1);
    expect(storedFiles[0]).not.toBe("report.pdf");
    expect(storedFiles[0]).not.toContain("..");
    const storedBytes = await readFile(
      path.join(UPLOAD_DIR, "attachments", storedFiles[0]!),
    );
    expect(storedBytes.equals(PDF_BUFFER)).toBe(true);

    const png = await uploadFile(
      tokens.staffA1,
      PNG_BUFFER,
      "image.png",
      "image/png",
    );
    expect(png.status).toBe(201);
    expect(png.body.data.mimeType).toBe("image/png");

    const unsupportedText = await uploadFile(
      tokens.staffA1,
      TEXT_BUFFER,
      "notes.pdf",
      "application/pdf",
    );
    expect(unsupportedText.status).toBe(400);
    expect(unsupportedText.body.error.code).toBe("ATTACHMENT_UNSUPPORTED_TYPE");

    const unsupportedGif = await uploadFile(
      tokens.staffA1,
      GIF_BUFFER,
      "animation.gif",
      "image/gif",
    );
    expect(unsupportedGif.status).toBe(400);
    expect(unsupportedGif.body.error.code).toBe("ATTACHMENT_UNSUPPORTED_TYPE");

    const missingFile = await request(app)
      .post("/api/v1/attachments")
      .set("Authorization", bearer(tokens.staffA1))
      .field("description", "no file attached");
    expect(missingFile.status).toBe(400);
    expect(missingFile.body.error.code).toBe("ATTACHMENT_FILE_REQUIRED");

    const emptyFile = await uploadFile(
      tokens.staffA1,
      Buffer.alloc(0),
      "empty.pdf",
      "application/pdf",
    );
    expect(emptyFile.status).toBe(400);
    expect(emptyFile.body.error.code).toBe("VALIDATION_ERROR");

    const wrongField = await uploadFile(
      tokens.staffA1,
      PDF_BUFFER,
      "report.pdf",
      "application/pdf",
      "upload",
    );
    expect(wrongField.status).toBe(400);
    expect(wrongField.body.error.code).toBe("VALIDATION_ERROR");

    const supervisorUpload = await uploadFile(
      tokens.supervisorA,
      PDF_BUFFER,
      "report.pdf",
    );
    expect(supervisorUpload.status).toBe(403);

    const superAdminUpload = await uploadFile(
      tokens.superAdmin,
      PDF_BUFFER,
      "report.pdf",
    );
    expect(superAdminUpload.status).toBe(403);

    const unauthenticatedUpload = await request(app)
      .post("/api/v1/attachments")
      .attach("file", PDF_BUFFER, {
        filename: "report.pdf",
        contentType: "application/pdf",
      });
    expect(unauthenticatedUpload.status).toBe(401);

    const otherStaffMetadata = await getAttachment(
      tokens.staffA2,
      uploaded.body.data.id,
    );
    expect(otherStaffMetadata.status).toBe(403);
    const supervisorMetadata = await getAttachment(
      tokens.supervisorA,
      uploaded.body.data.id,
    );
    expect(supervisorMetadata.status).toBe(403);
    const superAdminMetadata = await getAttachment(
      tokens.superAdmin,
      uploaded.body.data.id,
    );
    expect(superAdminMetadata.status).toBe(403);

    const unknownMetadata = await getAttachment(
      tokens.staffA1,
      "00000000-0000-4000-8000-000000000000",
    );
    expect(unknownMetadata.status).toBe(404);
    expect(unknownMetadata.body.error.code).toBe("ATTACHMENT_NOT_FOUND");
  });

  it("rejects files larger than the configured upload limit", async () => {
    const oversized = Buffer.concat([
      PDF_BUFFER,
      Buffer.alloc(env.UPLOAD_MAX_BYTES + 1),
    ]);
    const response = await uploadFile(
      tokens.staffA1,
      oversized,
      "huge.pdf",
    );
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("ATTACHMENT_TOO_LARGE");
    expect(await listStoredAttachmentFiles()).toEqual([]);
  });
});

describe("attachment linking into task reports and daily drafts", () => {
  it("links an attachment to a task report and enforces report-scoped metadata and download access", async () => {
    const assignment = await createAssignment(tokens.supervisorA, staffA1.id);
    expect(
      (await startAssignment(tokens.staffA1, assignment.assignmentId)).status,
    ).toBe(200);

    const attachmentId = await uploadAndGetId(tokens.staffA1, PDF_BUFFER);

    const submitted = await submitTaskReport(
      tokens.staffA1,
      assignment.assignmentId,
      [attachmentId],
    );
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.attachments).toHaveLength(1);
    expect(submitted.body.data.attachments[0]).toMatchObject({
      id: attachmentId,
      fileName: "evidence.pdf",
      mimeType: "application/pdf",
      fileSize: PDF_BUFFER.byteLength,
      uploadedBy: staffA1.id,
    });
    expect(submitted.body.data.attachments[0]).not.toHaveProperty("storageKey");

    const reports = await listTaskReports(
      tokens.supervisorA,
      assignment.assignmentId,
    );
    expect(reports.status).toBe(200);
    expect(reports.body.data[0].attachments[0].id).toBe(attachmentId);

    for (const token of [
      tokens.staffA1,
      tokens.supervisorA,
      tokens.superAdmin,
    ]) {
      const metadata = await getAttachment(token, attachmentId);
      expect(metadata.status).toBe(200);
      expect(metadata.body.data.id).toBe(attachmentId);
      expect(metadata.body.data).not.toHaveProperty("storageKey");
    }
    for (const token of [
      tokens.staffA2,
      tokens.supervisorB,
      tokens.supervisorNonManager,
    ]) {
      const metadata = await getAttachment(token, attachmentId);
      expect(metadata.status).toBe(403);
    }

    const ownerDownload = await downloadAttachment(tokens.staffA1, attachmentId);
    expect(ownerDownload.status).toBe(200);
    expect(ownerDownload.headers["content-type"]).toContain("application/pdf");
    expect(ownerDownload.headers["content-length"]).toBe(
      String(PDF_BUFFER.byteLength),
    );
    expect(ownerDownload.headers["content-disposition"]).toContain(
      'filename="evidence.pdf"',
    );
    expect(ownerDownload.headers["cache-control"]).toBe("private, no-store");
    expect(ownerDownload.headers["x-content-type-options"]).toBe("nosniff");
    expect(
      Buffer.isBuffer(ownerDownload.body) &&
        ownerDownload.body.equals(PDF_BUFFER),
    ).toBe(true);

    const creatorDownload = await downloadAttachment(
      tokens.supervisorA,
      attachmentId,
    );
    expect(creatorDownload.status).toBe(200);
    expect(creatorDownload.body.equals(PDF_BUFFER)).toBe(true);

    const oversightDownload = await downloadAttachment(
      tokens.superAdmin,
      attachmentId,
    );
    expect(oversightDownload.status).toBe(200);
    expect(oversightDownload.body.equals(PDF_BUFFER)).toBe(true);

    for (const token of [
      tokens.staffA2,
      tokens.supervisorB,
      tokens.supervisorNonManager,
    ]) {
      const download = await downloadAttachment(token, attachmentId);
      expect(download.status).toBe(403);
    }

    const deleteLinked = await deleteAttachment(tokens.staffA1, attachmentId);
    expect(deleteLinked.status).toBe(409);
    expect(deleteLinked.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");

    const superAdminDelete = await deleteAttachment(
      tokens.superAdmin,
      attachmentId,
    );
    expect(superAdminDelete.status).toBe(403);
  });

  it("rejects duplicate, unknown, unowned and already-linked attachment ids without partial writes", async () => {
    const otherAttachmentId = await uploadAndGetId(
      tokens.staffA2,
      PNG_BUFFER,
      "other.png",
    );
    const ownAttachmentId = await uploadAndGetId(tokens.staffA1);

    const unownedCreate = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Attempt with someone else's attachment",
      attachmentIds: [otherAttachmentId],
    });
    expect(unownedCreate.status).toBe(403);
    expect(unownedCreate.body.error.code).toBe("ATTACHMENT_NOT_OWNED");

    const unknownCreate = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Attempt with an unknown attachment",
      attachmentIds: ["00000000-0000-4000-8000-000000000000"],
    });
    expect(unknownCreate.status).toBe(404);
    expect(unknownCreate.body.error.code).toBe("ATTACHMENT_NOT_FOUND");

    const duplicateCreate = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Attempt with duplicate attachment ids",
      attachmentIds: [ownAttachmentId, ownAttachmentId],
    });
    expect(duplicateCreate.status).toBe(400);
    expect(duplicateCreate.body.error.code).toBe("VALIDATION_ERROR");

    const listAfterFailures = await request(app)
      .get("/api/v1/daily-reports")
      .set("Authorization", bearer(tokens.staffA1));
    expect(listAfterFailures.status).toBe(200);
    expect(listAfterFailures.body.data).toEqual([]);

    const validCreate = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Linked attachment",
      attachmentIds: [ownAttachmentId],
    });
    expect(validCreate.status).toBe(201);

    const alreadyLinkedCreate = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-2),
      accomplishments: "Attempt to reuse linked attachment",
      attachmentIds: [ownAttachmentId],
    });
    expect(alreadyLinkedCreate.status).toBe(409);
    expect(alreadyLinkedCreate.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");

    const assignment = await createAssignment(tokens.supervisorA, staffA1.id);
    expect(
      (await startAssignment(tokens.staffA1, assignment.assignmentId)).status,
    ).toBe(200);

    const taskUnowned = await submitTaskReport(
      tokens.staffA1,
      assignment.assignmentId,
      [otherAttachmentId],
    );
    expect(taskUnowned.status).toBe(403);
    expect(taskUnowned.body.error.code).toBe("ATTACHMENT_NOT_OWNED");

    const taskAlreadyLinked = await submitTaskReport(
      tokens.staffA1,
      assignment.assignmentId,
      [ownAttachmentId],
    );
    expect(taskAlreadyLinked.status).toBe(409);
    expect(taskAlreadyLinked.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");

    const taskUnknown = await submitTaskReport(
      tokens.staffA1,
      assignment.assignmentId,
      ["00000000-0000-4000-8000-000000000000"],
    );
    expect(taskUnknown.status).toBe(404);
    expect(taskUnknown.body.error.code).toBe("ATTACHMENT_NOT_FOUND");

    const taskReports = await listTaskReports(
      tokens.staffA1,
      assignment.assignmentId,
    );
    expect(taskReports.status).toBe(200);
    expect(taskReports.body.data).toEqual([]);
  });

  it("replaces daily draft attachments, detaches removed files, and deletes only unlinked owned files", async () => {
    const firstId = await uploadAndGetId(tokens.staffA1, PDF_BUFFER, "first.pdf");
    const secondId = await uploadAndGetId(tokens.staffA1, PNG_BUFFER, "second.png");

    const created = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-1),
      accomplishments: "Draft with attachment",
      attachmentIds: [firstId],
    });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id as string;
    expect(created.body.data.versions[0].attachments).toHaveLength(1);
    expect(created.body.data.versions[0].attachments[0].id).toBe(firstId);
    expect(await listStoredAttachmentFiles()).toHaveLength(2);

    const replaced = await updateDailyReport(tokens.staffA1, reportId, {
      attachmentIds: [secondId],
    });
    expect(replaced.status).toBe(200);
    expect(replaced.body.data.versions[0].attachments).toHaveLength(1);
    expect(replaced.body.data.versions[0].attachments[0].id).toBe(secondId);

    expect((await getAttachment(tokens.staffA1, firstId)).status).toBe(200);

    const nonOwnerDelete = await deleteAttachment(tokens.staffA2, firstId);
    expect(nonOwnerDelete.status).toBe(403);
    expect(nonOwnerDelete.body.error.code).toBe("ATTACHMENT_NOT_OWNED");

    const detachedDelete = await deleteAttachment(tokens.staffA1, firstId);
    expect(detachedDelete.status).toBe(204);
    expect(await listStoredAttachmentFiles()).toHaveLength(1);
    expect((await getAttachment(tokens.staffA1, firstId)).status).toBe(404);
    expect((await deleteAttachment(tokens.staffA1, firstId)).status).toBe(404);

    const linkedDelete = await deleteAttachment(tokens.staffA1, secondId);
    expect(linkedDelete.status).toBe(409);
    expect(linkedDelete.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");

    const otherVersion = await createDailyReport(tokens.staffA1, {
      reportDate: utcDate(-2),
      accomplishments: "Other draft",
    });
    expect(otherVersion.status).toBe(201);
    const reuseOnUpdate = await updateDailyReport(
      tokens.staffA1,
      otherVersion.body.data.id,
      { attachmentIds: [secondId] },
    );
    expect(reuseOnUpdate.status).toBe(409);
    expect(reuseOnUpdate.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");

    const cleared = await updateDailyReport(tokens.staffA1, reportId, {
      attachmentIds: [],
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.versions[0].attachments).toEqual([]);
    expect((await deleteAttachment(tokens.staffA1, secondId)).status).toBe(204);
    expect(await listStoredAttachmentFiles()).toEqual([]);

    const rows = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, secondId));
    expect(rows).toEqual([]);
  });

  it("keeps submitted daily report attachment links immutable across revisions and scopes access to managers and oversight", async () => {
    const attachmentId = await uploadAndGetId(tokens.staffA1, PDF_BUFFER);
    const reportDate = utcDate(-1);

    const created = await createDailyReport(tokens.staffA1, {
      reportDate,
      accomplishments: "Submitted work with evidence",
      attachmentIds: [attachmentId],
    });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id as string;
    expect((await submitDailyReport(tokens.staffA1, reportId)).status).toBe(200);

    for (const token of [
      tokens.staffA1,
      tokens.supervisorA,
      tokens.superAdmin,
    ]) {
      const metadata = await getAttachment(token, attachmentId);
      expect(metadata.status).toBe(200);
      expect(metadata.body.data.id).toBe(attachmentId);
    }
    for (const token of [
      tokens.staffA2,
      tokens.staffB1,
      tokens.supervisorB,
      tokens.supervisorNonManager,
    ]) {
      const metadata = await getAttachment(token, attachmentId);
      expect(metadata.status).toBe(403);
    }

    const managerDownload = await downloadAttachment(
      tokens.supervisorA,
      attachmentId,
    );
    expect(managerDownload.status).toBe(200);
    expect(managerDownload.body.equals(PDF_BUFFER)).toBe(true);

    const oversightDownload = await downloadAttachment(
      tokens.superAdmin,
      attachmentId,
    );
    expect(oversightDownload.status).toBe(200);
    expect(oversightDownload.body.equals(PDF_BUFFER)).toBe(true);

    const rejected = await request(app)
      .post(`/api/v1/daily-reports/${reportId}/reviews`)
      .set("Authorization", bearer(tokens.supervisorA))
      .send({ decision: "rejected", feedback: "Please revise" });
    expect(rejected.status).toBe(201);

    const reopened = await createDailyReport(tokens.staffA1, { reportDate });
    expect(reopened.status).toBe(201);
    expect(reopened.body.data.versions).toHaveLength(2);
    expect(reopened.body.data.versions[0].attachments[0].id).toBe(attachmentId);
    expect(reopened.body.data.versions[1].attachments).toEqual([]);

    expect((await getAttachment(tokens.supervisorA, attachmentId)).status).toBe(
      200,
    );
    const deleteLinked = await deleteAttachment(tokens.staffA1, attachmentId);
    expect(deleteLinked.status).toBe(409);
    expect(deleteLinked.body.error.code).toBe("ATTACHMENT_ALREADY_LINKED");
  });

  it("returns a signed URL payload when the configured storage driver has no stream", async () => {
    const puts: Array<{ key: string; body: Buffer; contentType: string }> = [];
    const deletes: string[] = [];
    const fakeStorage: FileStorage = {
      async putObject(input) {
        puts.push(input);
      },
      async getSignedUrl(key, expiresInSeconds) {
        return `https://signed.example/${expiresInSeconds}/${key}`;
      },
      async deleteObject(key) {
        deletes.push(key);
      },
    };

    setFileStorageForTests(fakeStorage);
    try {
      const uploaded = await uploadFile(tokens.staffA1, PDF_BUFFER);
      expect(uploaded.status).toBe(201);
      expect(puts).toHaveLength(1);
      expect(puts[0]?.key).toMatch(/^attachments\/[0-9a-f-]+\.pdf$/);
      expect(puts[0]?.contentType).toBe("application/pdf");

      const download = await request(app)
        .get(`/api/v1/attachments/${uploaded.body.data.id}/download`)
        .set("Authorization", bearer(tokens.staffA1));
      expect(download.status).toBe(200);
      expect(download.body.success).toBe(true);
      expect(download.body.data).toEqual({
        url: `https://signed.example/${env.CLOUDINARY_SIGNED_URL_TTL_SECONDS}/${puts[0]!.key}`,
        expiresInSeconds: env.CLOUDINARY_SIGNED_URL_TTL_SECONDS,
      });

      const deleted = await deleteAttachment(
        tokens.staffA1,
        uploaded.body.data.id,
      );
      expect(deleted.status).toBe(204);
      expect(deletes).toEqual([puts[0]!.key]);
    } finally {
      setFileStorageForTests(null);
    }
  });
});

describe("file storage adapters", () => {
  const cloudinaryConfig: CloudinaryStorageConfig = {
    cloudName: "test-cloud",
    apiKey: "test-key",
    apiSecret: "test-secret",
  };

  function createFakeCloudinaryClient() {
    const uploadOptions: Array<Record<string, unknown>> = [];
    const uploadedBodies: Buffer[] = [];
    const upload_stream = vi.fn(
      (
        uploadConfig: Record<string, unknown>,
        callback: (error: unknown, result?: { public_id?: string }) => void,
      ) => {
        uploadOptions.push(uploadConfig);
        return {
          end(chunk?: Buffer) {
            uploadedBodies.push(Buffer.from(chunk ?? []));
            callback(undefined, { public_id: String(uploadConfig.public_id) });
          },
        };
      },
    );
    const destroy = vi.fn().mockResolvedValue({ result: "ok" });
    const private_download_url = vi.fn(
      (
        publicId: string,
        format: string,
        downloadOptions: Record<string, unknown>,
      ) =>
        `https://api.cloudinary.com/v1_1/${String(downloadOptions.cloud_name)}/raw/download?public_id=${encodeURIComponent(publicId)}&format=${format}&expires_at=${String(downloadOptions.expires_at)}`,
    );
    const client: CloudinaryClient = {
      uploader: {
        upload_stream: upload_stream as CloudinaryClient["uploader"]["upload_stream"],
        destroy,
      },
      utils: {
        private_download_url:
          private_download_url as CloudinaryClient["utils"]["private_download_url"],
      },
    };

    return {
      client,
      upload_stream,
      destroy,
      private_download_url,
      uploadOptions,
      uploadedBodies,
    };
  }

  it("selects local and Cloudinary storage drivers", () => {
    expect(createFileStorage("local")).toBeInstanceOf(LocalFileStorage);
    expect(createFileStorage("cloudinary", cloudinaryConfig)).toBeInstanceOf(
      CloudinaryFileStorage,
    );
    expect(() => createFileStorage("s3")).toThrow(
      "Unsupported storage driver: s3",
    );
  });

  it("uploads raw authenticated assets and deletes them by public ID", async () => {
    const { client, destroy, uploadOptions, uploadedBodies } =
      createFakeCloudinaryClient();
    const storage = new CloudinaryFileStorage(cloudinaryConfig, client);

    await storage.putObject({
      key: "attachments/test-id.pdf",
      body: PDF_BUFFER,
      contentType: "application/pdf",
    });

    expect(uploadOptions).toEqual([
      {
        cloud_name: cloudinaryConfig.cloudName,
        api_key: cloudinaryConfig.apiKey,
        api_secret: cloudinaryConfig.apiSecret,
        resource_type: "raw",
        type: "authenticated",
        public_id: "attachments/test-id.pdf",
        overwrite: false,
        filename: "test-id.pdf",
      },
    ]);
    expect(uploadedBodies).toHaveLength(1);
    expect(uploadedBodies[0]?.equals(PDF_BUFFER)).toBe(true);

    await storage.deleteObject("attachments/test-id.pdf");

    expect(destroy).toHaveBeenCalledWith("attachments/test-id.pdf", {
      cloud_name: cloudinaryConfig.cloudName,
      api_key: cloudinaryConfig.apiKey,
      api_secret: cloudinaryConfig.apiSecret,
      resource_type: "raw",
      type: "authenticated",
      invalidate: true,
    });
  });

  it("rejects upload errors and unexpected public IDs", async () => {
    const uploadError = new Error("Cloudinary upload failed");
    const errorClient: CloudinaryClient = {
      uploader: {
        upload_stream(_options, callback) {
          return { end: () => callback(uploadError) };
        },
        destroy: vi.fn(),
      },
      utils: { private_download_url: vi.fn() },
    };
    const errorStorage = new CloudinaryFileStorage(
      cloudinaryConfig,
      errorClient,
    );
    await expect(
      errorStorage.putObject({
        key: "attachments/test-id.pdf",
        body: PDF_BUFFER,
        contentType: "application/pdf",
      }),
    ).rejects.toThrow("Cloudinary upload failed");

    const mismatchClient: CloudinaryClient = {
      uploader: {
        upload_stream(_options, callback) {
          return {
            end: () =>
              callback(undefined, { public_id: "attachments/other.pdf" }),
          };
        },
        destroy: vi.fn(),
      },
      utils: { private_download_url: vi.fn() },
    };
    const mismatchStorage = new CloudinaryFileStorage(
      cloudinaryConfig,
      mismatchClient,
    );
    await expect(
      mismatchStorage.putObject({
        key: "attachments/test-id.pdf",
        body: PDF_BUFFER,
        contentType: "application/pdf",
      }),
    ).rejects.toThrow(
      'Cloudinary uploaded unexpected public ID "attachments/other.pdf"',
    );
  });

  it("creates expiring signed download URLs without network access", async () => {
    const { client, private_download_url } = createFakeCloudinaryClient();
    const storage = new CloudinaryFileStorage(cloudinaryConfig, client);

    expect(storage.getObjectStream).toBeUndefined();

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
      const signedUrl = await storage.getSignedUrl(
        "attachments/test-id.pdf",
        300,
      );
      const expectedExpiresAt =
        Math.floor(Date.parse("2026-01-01T00:00:00.000Z") / 1000) + 300;

      expect(private_download_url).toHaveBeenCalledWith(
        "attachments/test-id.pdf",
        "pdf",
        {
          cloud_name: cloudinaryConfig.cloudName,
          api_key: cloudinaryConfig.apiKey,
          api_secret: cloudinaryConfig.apiSecret,
          resource_type: "raw",
          type: "authenticated",
          expires_at: expectedExpiresAt,
          attachment: true,
        },
      );
      const parsed = new URL(signedUrl);
      expect(parsed.searchParams.get("public_id")).toBe(
        "attachments/test-id.pdf",
      );
      expect(parsed.searchParams.get("format")).toBe("pdf");
      expect(parsed.searchParams.get("expires_at")).toBe(
        String(expectedExpiresAt),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects incomplete Cloudinary configuration and invalid storage keys", async () => {
    expect(
      () =>
        new CloudinaryFileStorage({
          ...cloudinaryConfig,
          cloudName: "",
          apiSecret: " ",
        }),
    ).toThrow(
      "Cloudinary storage requires cloudName, apiSecret to be configured",
    );

    const { client } = createFakeCloudinaryClient();
    const storage = new CloudinaryFileStorage(cloudinaryConfig, client);

    await expect(
      storage.putObject({
        key: " ",
        body: PDF_BUFFER,
        contentType: "application/pdf",
      }),
    ).rejects.toThrow("Invalid storage key");
    await expect(
      storage.putObject({
        key: "attachments/test-id",
        body: PDF_BUFFER,
        contentType: "application/pdf",
      }),
    ).rejects.toThrow(
      "Cloudinary storage keys must include a file extension",
    );
    await expect(storage.getSignedUrl("", 300)).rejects.toThrow(
      "Invalid storage key",
    );
    await expect(storage.deleteObject(" ")).rejects.toThrow(
      "Invalid storage key",
    );
  });
});
