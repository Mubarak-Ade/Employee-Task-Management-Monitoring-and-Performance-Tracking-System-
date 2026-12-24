import { z } from "zod";
import { attachmentIdsSchema } from "../attachments/attachments.schemas.js";

const optionalReportText = z
  .string()
  .trim()
  .max(5000)
  .nullable()
  .optional();

export const assignmentReportsParamsSchema = z.object({
  id: z.uuid(),
});

export const taskReportParamsSchema = z.object({
  id: z.uuid(),
});

export const submitTaskReportBodySchema = z.object({
  workPerformed: z.string().trim().min(1).max(10000),
  challenges: optionalReportText,
  accomplishments: optionalReportText,
  remarks: optionalReportText,
  attachmentIds: attachmentIdsSchema.optional(),
});

export const reviewTaskReportBodySchema = z.object({
  decision: z.enum(["approved", "rejected", "changes_requested"]),
  feedback: z.string().trim().max(4000).optional(),
});

export type AssignmentReportsParams = z.infer<
  typeof assignmentReportsParamsSchema
>;
export type TaskReportParams = z.infer<typeof taskReportParamsSchema>;
export type SubmitTaskReportBody = z.infer<typeof submitTaskReportBodySchema>;
export type ReviewTaskReportBody = z.infer<typeof reviewTaskReportBodySchema>;
