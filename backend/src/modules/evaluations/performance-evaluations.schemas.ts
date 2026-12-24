import { z } from "zod";
import { isValidCalendarDate } from "../daily-reports/daily-report-dates.js";

const evaluationDateSchema = z
  .string()
  .refine(isValidCalendarDate, "Must be a valid YYYY-MM-DD date");

const ratingSchema = z.number().int().min(1).max(5);

const commentsSchema = z.string().trim().max(4000).nullable().optional();

export const evaluationIdParamsSchema = z.object({
  id: z.uuid(),
});

export const listEvaluationsQuerySchema = z.object({
  employeeId: z.uuid(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createEvaluationBodySchema = z
  .object({
    employeeId: z.uuid(),
    periodStart: evaluationDateSchema,
    periodEnd: evaluationDateSchema,
    workQuality: ratingSchema,
    reliability: ratingSchema,
    communication: ratingSchema,
    initiative: ratingSchema,
    comments: commentsSchema,
  })
  .refine((data) => data.periodStart <= data.periodEnd, {
    message: "periodStart must be on or before periodEnd",
    path: ["periodStart"],
  });

export const updateEvaluationBodySchema = z
  .object({
    periodStart: evaluationDateSchema.optional(),
    periodEnd: evaluationDateSchema.optional(),
    workQuality: ratingSchema.optional(),
    reliability: ratingSchema.optional(),
    communication: ratingSchema.optional(),
    initiative: ratingSchema.optional(),
    comments: commentsSchema,
  })
  .superRefine((data, ctx) => {
    if ((data.periodStart === undefined) !== (data.periodEnd === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "periodStart and periodEnd must be provided together",
        path: [
          data.periodStart === undefined ? "periodStart" : "periodEnd",
        ],
      });
    }

    if (
      data.periodStart !== undefined &&
      data.periodEnd !== undefined &&
      data.periodStart > data.periodEnd
    ) {
      ctx.addIssue({
        code: "custom",
        message: "periodStart must be on or before periodEnd",
        path: ["periodStart"],
      });
    }

    if (
      data.periodStart === undefined &&
      data.periodEnd === undefined &&
      data.workQuality === undefined &&
      data.reliability === undefined &&
      data.communication === undefined &&
      data.initiative === undefined &&
      data.comments === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "At least one field must be provided",
        path: [],
      });
    }
  });

export type EvaluationIdParams = z.infer<typeof evaluationIdParamsSchema>;
export type ListEvaluationsQuery = z.infer<
  typeof listEvaluationsQuerySchema
>;
export type CreateEvaluationBody = z.infer<typeof createEvaluationBodySchema>;
export type UpdateEvaluationBody = z.infer<typeof updateEvaluationBodySchema>;
