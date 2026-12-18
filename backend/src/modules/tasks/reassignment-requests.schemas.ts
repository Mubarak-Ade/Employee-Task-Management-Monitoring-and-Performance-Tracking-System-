import { z } from "zod";

export const reassignmentStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "withdrawn",
]);

export const reassignmentRequestIdParamsSchema = z.object({
  id: z.uuid(),
});

export const createReassignmentRequestBodySchema = z.object({
  assignmentId: z.uuid(),
  reason: z.string().trim().min(1).max(2000),
});

export const decideReassignmentRequestBodySchema = z.object({
  status: z.enum(["approved", "rejected", "withdrawn"]),
  decisionNote: z.string().trim().min(1).max(2000).optional(),
});

export const listReassignmentRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: reassignmentStatusSchema.optional(),
});

export type ReassignmentRequestIdParams = z.infer<
  typeof reassignmentRequestIdParamsSchema
>;
export type CreateReassignmentRequestBody = z.infer<
  typeof createReassignmentRequestBodySchema
>;
export type DecideReassignmentRequestBody = z.infer<
  typeof decideReassignmentRequestBodySchema
>;
export type ListReassignmentRequestsQuery = z.infer<
  typeof listReassignmentRequestsQuerySchema
>;
