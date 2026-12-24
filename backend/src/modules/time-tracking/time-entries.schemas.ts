import { z } from "zod";

const isoDateTimeSchema = z
  .iso.datetime({ offset: true })
  .transform((value) => new Date(value));

export const assignmentTimeEntriesParamsSchema = z.object({
  id: z.uuid(),
});

export const listAssignmentTimeEntriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createManualTimeEntryBodySchema = z.object({
  startedAt: isoDateTimeSchema,
  endedAt: isoDateTimeSchema,
});

export type AssignmentTimeEntriesParams = z.infer<
  typeof assignmentTimeEntriesParamsSchema
>;
export type ListAssignmentTimeEntriesQuery = z.infer<
  typeof listAssignmentTimeEntriesQuerySchema
>;
export type CreateManualTimeEntryBody = z.infer<
  typeof createManualTimeEntryBodySchema
>;
