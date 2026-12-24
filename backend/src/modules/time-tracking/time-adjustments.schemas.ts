import { z } from "zod";

const isoDateTimeSchema = z
  .iso.datetime({ offset: true })
  .transform((value) => new Date(value));

const reasonSchema = z.string().trim().min(1).max(2000);
const decisionNoteSchema = z.string().trim().min(1).max(2000);

export const timeEntryAdjustmentParamsSchema = z.object({
  id: z.uuid(),
});

export const timeAdjustmentParamsSchema = z.object({
  id: z.uuid(),
});

export const createTimeAdjustmentBodySchema = z.object({
  newStartedAt: isoDateTimeSchema,
  newEndedAt: isoDateTimeSchema,
  reason: reasonSchema,
});

export const decideTimeAdjustmentBodySchema = z.object({
  status: z.enum(["approved", "rejected", "withdrawn"]),
  decisionNote: decisionNoteSchema.optional(),
});

export type TimeEntryAdjustmentParams = z.infer<
  typeof timeEntryAdjustmentParamsSchema
>;
export type TimeAdjustmentParams = z.infer<
  typeof timeAdjustmentParamsSchema
>;
export type CreateTimeAdjustmentBody = z.infer<
  typeof createTimeAdjustmentBodySchema
>;
export type DecideTimeAdjustmentBody = z.infer<
  typeof decideTimeAdjustmentBodySchema
>;
