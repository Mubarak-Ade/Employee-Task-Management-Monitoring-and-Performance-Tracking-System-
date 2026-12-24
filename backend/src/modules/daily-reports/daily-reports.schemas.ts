import { z } from "zod";
import { attachmentIdsSchema } from "../attachments/attachments.schemas.js";
import { isValidCalendarDate } from "./daily-report-dates.js";

export const dailyReportIdParamsSchema = z.object({
  id: z.uuid(),
});

const reportDateSchema = z
  .string()
  .refine(isValidCalendarDate, "reportDate must be a valid YYYY-MM-DD date");

const accomplishmentsSchema = z
  .string()
  .trim()
  .max(10000)
  .nullable()
  .optional();

const optionalContentSchema = z
  .string()
  .trim()
  .max(5000)
  .nullable()
  .optional();

export const dailyReportEntryInputSchema = z.object({
  assignmentId: z.uuid(),
  activitySummary: z.string().trim().min(1).max(5000),
});

const dailyReportEntriesSchema = z
  .array(dailyReportEntryInputSchema)
  .max(100)
  .refine(
    (entries) =>
      new Set(entries.map((entry) => entry.assignmentId)).size ===
      entries.length,
    { message: "Duplicate assignment entries are not allowed" },
  );

export const createDailyReportBodySchema = z.object({
  reportDate: reportDateSchema,
  accomplishments: accomplishmentsSchema,
  challenges: optionalContentSchema,
  outstandingActivities: optionalContentSchema,
  remarks: optionalContentSchema,
  entries: dailyReportEntriesSchema.optional(),
  attachmentIds: attachmentIdsSchema.optional(),
});

export const updateDailyReportBodySchema = z
  .object({
    accomplishments: accomplishmentsSchema,
    challenges: optionalContentSchema,
    outstandingActivities: optionalContentSchema,
    remarks: optionalContentSchema,
    entries: dailyReportEntriesSchema.optional(),
    attachmentIds: attachmentIdsSchema.optional(),
  })
  .refine(
    (data) =>
      data.accomplishments !== undefined ||
      data.challenges !== undefined ||
      data.outstandingActivities !== undefined ||
      data.remarks !== undefined ||
      data.entries !== undefined ||
      data.attachmentIds !== undefined,
    { message: "At least one field must be provided" },
  );

export const listDailyReportsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    reportDateFrom: reportDateSchema.optional(),
    reportDateTo: reportDateSchema.optional(),
    employeeId: z.uuid().optional(),
    status: z
      .enum([
        "draft",
        "submitted",
        "approved",
        "rejected",
        "changes_requested",
      ])
      .optional(),
  })
  .refine(
    (data) =>
      !(
        data.reportDateFrom &&
        data.reportDateTo &&
        data.reportDateFrom > data.reportDateTo
      ),
    {
      message: "reportDateFrom must be on or before reportDateTo",
      path: ["reportDateFrom"],
    },
  );

export const reviewDailyReportBodySchema = z.object({
  decision: z.enum(["approved", "rejected", "changes_requested"]),
  feedback: z.string().trim().max(4000).optional(),
});

export type DailyReportIdParams = z.infer<typeof dailyReportIdParamsSchema>;
export type DailyReportEntryInput = z.infer<
  typeof dailyReportEntryInputSchema
>;
export type CreateDailyReportBody = z.infer<
  typeof createDailyReportBodySchema
>;
export type UpdateDailyReportBody = z.infer<
  typeof updateDailyReportBodySchema
>;
export type ListDailyReportsQuery = z.infer<
  typeof listDailyReportsQuerySchema
>;
export type ReviewDailyReportBody = z.infer<
  typeof reviewDailyReportBodySchema
>;
