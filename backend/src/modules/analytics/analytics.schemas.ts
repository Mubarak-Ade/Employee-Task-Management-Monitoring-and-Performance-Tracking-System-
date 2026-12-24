import { z } from "zod";
import { isValidCalendarDate } from "../daily-reports/daily-report-dates.js";

const analyticsDateSchema = z
  .string()
  .refine(isValidCalendarDate, "Must be a valid YYYY-MM-DD date");

const periodFields = {
  from: analyticsDateSchema.optional(),
  to: analyticsDateSchema.optional(),
};

function refinePeriodPair(
  data: { from?: string; to?: string },
  ctx: z.RefinementCtx,
): void {
  if ((data.from === undefined) !== (data.to === undefined)) {
    ctx.addIssue({
      code: "custom",
      message: "from and to must be provided together",
      path: [data.from === undefined ? "from" : "to"],
    });
    return;
  }

  if (data.from !== undefined && data.to !== undefined && data.from > data.to) {
    ctx.addIssue({
      code: "custom",
      message: "from must be on or before to",
      path: ["from"],
    });
  }
}

export const analyticsPeriodQuerySchema = z
  .object(periodFields)
  .superRefine(refinePeriodPair);

export const analyticsIdParamsSchema = z.object({
  id: z.uuid(),
});

export const departmentAnalyticsQuerySchema = z
  .object({
    ...periodFields,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .superRefine(refinePeriodPair);

export type AnalyticsPeriodQuery = z.infer<typeof analyticsPeriodQuerySchema>;
export type AnalyticsIdParams = z.infer<typeof analyticsIdParamsSchema>;
export type DepartmentAnalyticsQuery = z.infer<
  typeof departmentAnalyticsQuerySchema
>;
